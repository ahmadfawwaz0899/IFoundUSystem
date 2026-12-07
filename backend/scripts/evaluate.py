"""Measure IFoundU matching accuracy on your own photos.

Dataset layout (see backend/README.md):

    dataset/
      items.csv                     folder,category,owner_description,finder_description
      black_iphone13_ali/
        owner_1.jpg                 photos the owner would upload
        finder_1.jpg, finder_2.jpg  photos the finder would upload

How it works
------------
- Every owner photo is a query. The gallery is every item's finder photos.
- A query is correct at rank 1 if its own item scores highest, and so on.
- Items are split into a TUNE set (default 30%) and a TEST set (70%) by folder.
  Calibration ranges and weights are fitted on TUNE only; accuracy is reported
  on TEST only, so the reported numbers are not inflated by tuning.
- The gallery always contains ALL items (tune + test), so test queries face
  every look-alike in the dataset.

Location and date are not in the dataset, so they are not evaluated here.
In the real app they add more signal.

Usage (from the backend folder, with the virtual environment active):

    python scripts/evaluate.py --dataset ..\\..\\IFoundU-dataset
    python scripts/evaluate.py --dataset ..\\..\\IFoundU-dataset --models clip,dinov2 --crop

Outputs (in --out, default <dataset>/eval_results):
    results.md      comparison table and suggested settings for app/ml/scoring.py
    results.json    the same, machine-readable
    failures.csv    test queries where the correct item was not ranked first
"""

import argparse
import csv
import itertools
import json
import random
import sys
import time
from dataclasses import dataclass
from pathlib import Path

import numpy as np
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from app.images import process_bytes  # noqa: E402
from app.ml import embeddings, scoring  # noqa: E402

IMG_EXT = {".jpg", ".jpeg", ".png", ".webp"}
DINO_MODEL = "facebook/dinov2-small"
TOP_K = 5


# ----------------------------------------------------------------------------- dataset


@dataclass
class EvalItem:
    folder: str
    category: str
    owner_desc: str
    finder_desc: str
    owner_imgs: list[Path]
    finder_imgs: list[Path]


def load_dataset(root: Path) -> list[EvalItem]:
    csv_path = root / "items.csv"
    rows: dict[str, dict] = {}
    if csv_path.exists():
        with open(csv_path, newline="", encoding="utf-8-sig") as f:
            for row in csv.DictReader(f):
                folder = (row.get("folder") or "").strip()
                if folder:
                    rows[folder] = row
    if not rows:
        # No items.csv (or it is empty): every subfolder is one item, with no category or descriptions.
        rows = {
            d.name: {"folder": d.name}
            for d in sorted(root.iterdir())
            if d.is_dir() and d.name != "eval_results"
        }
        print("  no items.csv entries: using every subfolder as one item (photos only)")

    items: list[EvalItem] = []
    same_desc = 0
    unlabeled = 0
    for folder, row in rows.items():
        d = root / folder
        if not d.is_dir():
            print(f"  [skip] {folder}: folder not found")
            continue
        files = sorted(p for p in d.iterdir() if p.suffix.lower() in IMG_EXT)
        owner = [p for p in files if p.stem.lower().startswith("owner")]
        finder = [p for p in files if p.stem.lower().startswith("finder")]
        if not owner and not finder and len(files) >= 2:
            # Unlabeled folder: first photo (by name) plays the owner, the rest play the finder.
            owner, finder = files[:1], files[1:]
            unlabeled += 1
        if not owner or not finder:
            print(f"  [skip] {folder}: needs at least 2 photos (or one owner_* and one finder_* photo)")
            continue
        owner_desc = (row.get("owner_description") or row.get("description") or "").strip()
        finder_desc = (row.get("finder_description") or row.get("description") or "").strip()
        same_desc += owner_desc == finder_desc and bool(owner_desc)
        items.append(
            EvalItem(folder, (row.get("category") or "").strip(), owner_desc, finder_desc, owner, finder)
        )

    for d in sorted(p for p in root.iterdir() if p.is_dir() and p.name not in rows and p.name != "eval_results"):
        print(f"  [skip] {d.name}: not listed in items.csv")
    if unlabeled:
        print(f"  {unlabeled} unlabeled folder(s): first photo used as the owner's, the rest as the finder's")
    if same_desc:
        print(
            f"  [warning] {same_desc} item(s) use the same owner and finder description. "
            "The text signal will look unrealistically perfect for those."
        )
    return items


def split_items(items: list[EvalItem], tune_frac: float, seed: int) -> tuple[set[int], set[int]]:
    idx = list(range(len(items)))
    random.Random(seed).shuffle(idx)
    n_tune = max(1, round(len(items) * tune_frac))
    return set(idx[:n_tune]), set(idx[n_tune:])


# ----------------------------------------------------------------------------- embeddings


class EmbeddingCache:
    """Caches vectors on disk so re-running the script is fast."""

    def __init__(self, path: Path):
        self.path = path
        self.data: dict[str, np.ndarray] = {}
        if path.exists():
            with np.load(path) as z:
                self.data = {k: z[k] for k in z.files}

    @staticmethod
    def key(p: Path) -> str:
        return f"{p.resolve()}|{p.stat().st_mtime_ns}"

    def save(self) -> None:
        self.path.parent.mkdir(parents=True, exist_ok=True)
        np.savez(self.path, **self.data)


_rembg_session = None
_dino = None


def crop_object(img: Image.Image, margin: float = 0.08) -> Image.Image:
    """Remove the background with rembg and crop to the item's bounding box."""
    global _rembg_session
    from rembg import new_session, remove

    if _rembg_session is None:
        _rembg_session = new_session("u2net")
    alpha = np.asarray(remove(img, session=_rembg_session).split()[-1])
    ys, xs = np.where(alpha > 128)
    if len(xs) < 0.01 * alpha.size:  # nothing found: keep the whole photo
        return img
    x0, x1, y0, y1 = xs.min(), xs.max(), ys.min(), ys.max()
    mx, my = int((x1 - x0) * margin), int((y1 - y0) * margin)
    return img.crop((max(0, x0 - mx), max(0, y0 - my), min(img.width, x1 + mx + 1), min(img.height, y1 + my + 1)))


def load_image(path: Path, crop: bool) -> Image.Image:
    try:
        img = process_bytes(path.read_bytes()).image  # same preprocessing as the API
    except Exception as e:
        sys.exit(f"Cannot read image {path}: {getattr(e, 'detail', e)}")
    return crop_object(img) if crop else img


def embed_dino(images: list[Image.Image]) -> np.ndarray:
    global _dino
    import torch
    from transformers import AutoImageProcessor, AutoModel

    if _dino is None:
        _dino = (AutoImageProcessor.from_pretrained(DINO_MODEL), AutoModel.from_pretrained(DINO_MODEL).eval())
    proc, model = _dino
    with torch.no_grad():
        feats = model(**proc(images=images, return_tensors="pt")).pooler_output
    feats = feats / feats.norm(dim=-1, keepdim=True)
    return feats.cpu().numpy().astype(np.float32)


def embed_image_paths(paths: list[Path], model: str, crop: bool, out_dir: Path) -> np.ndarray:
    cache = EmbeddingCache(out_dir / f"cache_{model}{'_crop' if crop else ''}.npz")
    todo = [p for p in paths if cache.key(p) not in cache.data]
    if todo:
        print(f"  embedding {len(todo)} photo(s) with {model}{' + crop' if crop else ''}...")
    for start in range(0, len(todo), 16):
        chunk = todo[start : start + 16]
        imgs = [load_image(p, crop) for p in chunk]
        vecs = np.asarray(embeddings.embed_images(imgs), dtype=np.float32) if model == "clip" else embed_dino(imgs)
        for p, v in zip(chunk, vecs):
            cache.data[cache.key(p)] = v
    if todo:
        cache.save()
    return np.vstack([cache.data[cache.key(p)] for p in paths])


def group_max(cos: np.ndarray, groups: np.ndarray, n_groups: int) -> np.ndarray:
    """cos: (n_queries, n_photos); groups: item index of each photo -> (n_queries, n_items) best photo per item."""
    out = np.full((cos.shape[0], n_groups), -1.0, dtype=np.float32)
    for g in range(n_groups):
        out[:, g] = cos[:, groups == g].max(axis=1)
    return out


# ----------------------------------------------------------------------------- scoring


def fit_range(cos: np.ndarray, true_idx: np.ndarray, rows: np.ndarray) -> tuple[float, float]:
    """Calibration from the TUNE set: median wrong-item cosine -> 0%, 95th percentile correct-item cosine -> 100%."""
    sub, t = cos[rows], true_idx[rows]
    pos = sub[np.arange(len(t)), t]
    neg_mask = np.ones_like(sub, dtype=bool)
    neg_mask[np.arange(len(t)), t] = False
    lo = float(np.median(sub[neg_mask]))
    hi = float(np.percentile(pos, 95))
    return lo, max(hi, lo + 0.05)


def to_percent(cos: np.ndarray, value_range: tuple[float, float], clip: bool) -> np.ndarray:
    lo, hi = value_range
    x = (cos - lo) / (hi - lo) * 100.0
    return np.clip(x, 0.0, 100.0) if clip else x


def combine(signals: dict[str, np.ndarray], weights: dict[str, float]) -> np.ndarray:
    total = sum(weights[k] for k in signals)
    return sum(weights[k] * v for k, v in signals.items()) / total


def fair_rank(scores: np.ndarray, true_s: np.ndarray) -> np.ndarray:
    """Rank of the correct item. Ties count as the average position (as if broken at random),
    so a signal that gives every item the same score is not credited as correct."""
    greater = (scores > true_s[:, None]).sum(axis=1)
    equal = (scores == true_s[:, None]).sum(axis=1)  # includes the correct item itself
    return greater + (equal + 1) / 2


def metrics(rank_scores: np.ndarray, shown_scores: np.ndarray, true_idx: np.ndarray, rows: np.ndarray) -> dict:
    s, t = rank_scores[rows], true_idx[rows]
    true_s = s[np.arange(len(t)), t]
    rank = fair_rank(s, true_s)
    shown = shown_scores[rows][np.arange(len(t)), t] >= scoring.MIN_SCORE
    return {
        "top1": float(np.mean(rank == 1)),
        "top5": float(np.mean(rank <= TOP_K)),
        "top5_shown": float(np.mean((rank <= TOP_K) & shown)),
        "mrr": float(np.mean(1.0 / rank)),
        "queries": int(len(t)),
        "ranks": rank,
    }


def objective(m: dict) -> float:
    return m["top5"] + m["top1"] + m["mrr"]


def tune_weights(cal: dict[str, np.ndarray], true_idx: np.ndarray, rows: np.ndarray) -> dict[str, float]:
    """Grid search on the TUNE set for the weights of the signals in this setup."""
    names = list(cal)
    if len(names) == 1:
        return {names[0]: 1.0}
    grid = {
        "image": np.arange(0.20, 0.85, 0.05),
        "cross": np.arange(0.00, 0.55, 0.05),
        "text": np.arange(0.00, 0.55, 0.05),
        "category": np.array([0.0, 0.05, 0.10, 0.15, 0.20]),
    }
    best, best_w = -1.0, None
    for combo in itertools.product(*(grid[n] for n in names)):
        if sum(combo) <= 0:
            continue
        w = dict(zip(names, (float(x) for x in combo)))
        score = combine(cal, w)
        val = objective(metrics(score, score, true_idx, rows))
        if val > best + 1e-9:
            best, best_w = val, w
    total = sum(best_w.values())
    return {k: round(v / total, 3) for k, v in best_w.items()}


# ----------------------------------------------------------------------------- main


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--dataset", required=True, type=Path)
    ap.add_argument("--out", type=Path, help="output folder (default: <dataset>/eval_results)")
    ap.add_argument("--models", default="clip", help="comma list: clip,dinov2")
    ap.add_argument("--crop", action="store_true", help="also test background-removal cropping (needs rembg)")
    ap.add_argument("--tune-frac", type=float, default=0.3)
    ap.add_argument("--seed", type=int, default=42)
    args = ap.parse_args()

    if not embeddings.is_available():
        sys.exit("AI models not installed. Run: pip install -r requirements-ml.txt")
    models = [m.strip() for m in args.models.split(",") if m.strip()]
    for m in models:
        if m not in ("clip", "dinov2"):
            sys.exit(f"Unknown model {m}; use clip and/or dinov2")
    if args.crop:
        try:
            import rembg  # noqa: F401
        except ImportError:
            sys.exit('--crop needs rembg. Run: pip install "rembg[cpu]"')

    root = args.dataset.resolve()
    out = (args.out or root / "eval_results").resolve()
    out.mkdir(parents=True, exist_ok=True)
    t0 = time.time()

    print(f"Loading dataset from {root}")
    items = load_dataset(root)
    n = len(items)
    if n < 2:
        sys.exit("Need at least 2 usable items.")
    if n < 20:
        print(f"  [warning] only {n} items; results will not be reliable. Aim for 50+.")
    tune_set, test_set = split_items(items, args.tune_frac, args.seed)

    owner_paths = [p for it in items for p in it.owner_imgs]
    query_item = np.array([i for i, it in enumerate(items) for _ in it.owner_imgs])
    finder_paths = [p for it in items for p in it.finder_imgs]
    finder_item = np.array([i for i, it in enumerate(items) for _ in it.finder_imgs])
    tune_rows = np.array([q in tune_set for q in query_item])
    test_rows = ~tune_rows
    item_tune = np.array([i in tune_set for i in range(n)])
    item_test = ~item_tune
    print(f"  {n} items, {len(owner_paths)} owner photos (queries), {len(finder_paths)} finder photos")
    print(f"  split: {len(tune_set)} tune items, {len(test_set)} test items (seed {args.seed})")

    # Raw cosine matrices, shape (queries, items)
    raw: dict[str, np.ndarray] = {}
    crops = [False, True] if args.crop else [False]
    clip_finder = None
    for model in models:
        for crop in crops:
            q = embed_image_paths(owner_paths, model, crop, out)
            f = embed_image_paths(finder_paths, model, crop, out)
            raw[f"{model}{'_crop' if crop else ''}"] = group_max(q @ f.T, finder_item, n)
            if model == "clip" and not crop:
                clip_finder = f
    if clip_finder is None:
        clip_finder = embed_image_paths(finder_paths, "clip", False, out)

    print("  embedding descriptions...")
    owner_txt = np.array([embeddings.embed_text(it.owner_desc or "") for it in items])
    finder_txt = np.array([embeddings.embed_text(it.finder_desc or "") for it in items])
    owner_clip_txt = np.array(
        [embeddings.embed_clip_text("a photo of " + (it.owner_desc or "")) for it in items]
    )
    text_items = owner_txt @ finder_txt.T  # (items, items)
    cross_items = group_max(owner_clip_txt @ clip_finder.T, finder_item, n)  # description vs finder photos
    cats = np.array([it.category for it in items])
    cat_items = (cats[:, None] == cats[None, :]).astype(np.float32)  # 1 = same category

    # Per-photo query rows and per-item query rows (description-only setups have one query per item)
    true_q = query_item
    true_i = np.arange(n)

    default_ranges = {"clip": scoring.IMAGE_IMAGE_RANGE, "text": scoring.TEXT_TEXT_RANGE, "cross": scoring.TEXT_IMAGE_RANGE}

    has_desc = any(it.owner_desc and it.finder_desc for it in items)
    setups = []
    for model in models:
        for crop in crops:
            key = f"{model}{'_crop' if crop else ''}"
            label = f"{'CLIP' if model == 'clip' else 'DINOv2'} photo{' (cropped)' if crop else ''}"
            setups.append((f"{label} only", key, False, False))
            if has_desc:
                setups.append((f"{label} + description + category", key, True, True))
            else:
                setups.append((f"{label} + category", key, False, True))
    if has_desc:
        setups.insert(1, ("Description only, no photo (CLIP text vs photo)", "cross", False, False))
        setups.insert(2, ("Description only, no photo (MiniLM text vs text)", "text", False, False))
    else:
        print("  no descriptions in items.csv: description tests skipped")

    results = []
    best_setup = None
    for name, img_key, use_text, use_cat in setups:
        per_item = img_key in ("cross", "text")
        true_idx = true_i if per_item else true_q
        tune_r = item_tune if per_item else tune_rows
        test_r = item_test if per_item else test_rows

        cos: dict[str, np.ndarray] = {}
        if img_key == "cross":
            cos["cross"] = cross_items
        elif img_key == "text":
            cos["text"] = text_items
        else:
            cos["image"] = raw[img_key]
        if use_text:
            cos["text"] = text_items[query_item]
        cats_matrix = None
        if use_cat:
            cats_matrix = cat_items[query_item] * 100.0

        # Default settings from app/ml/scoring.py (DINOv2 has no default range, so it uses the fitted one).
        def range_for(sig: str, fitted: bool) -> tuple[float, float]:
            if not fitted:
                if sig == "image" and img_key.startswith("clip"):
                    return default_ranges["clip"]
                if sig in ("text", "cross"):
                    return default_ranges[sig]
            return fit_range(cos[sig], true_idx, tune_r)

        rows_out = {}
        for mode in ("default", "tuned"):
            fitted = mode == "tuned"
            ranges = {sig: range_for(sig, fitted) for sig in cos}
            cal_rank = {sig: to_percent(c, ranges[sig], clip=False) for sig, c in cos.items()}
            cal_show = {sig: to_percent(c, ranges[sig], clip=True) for sig, c in cos.items()}
            if cats_matrix is not None:
                cal_rank["category"] = cal_show["category"] = cats_matrix
            if fitted:
                weights = tune_weights(cal_rank, true_idx, tune_r)
            else:
                weights = {k: scoring.WEIGHTS["image" if k == "cross" else k] for k in cal_rank}
            rank_s, show_s = combine(cal_rank, weights), combine(cal_show, weights)
            m = metrics(rank_s, show_s, true_idx, test_r)
            rows_out[mode] = {"metrics": m, "weights": weights, "ranges": ranges, "rank_s": rank_s, "show_s": show_s}

        tuned = rows_out["tuned"]
        results.append({"setup": name, **{mode: rows_out[mode] for mode in rows_out}, "per_item": per_item})
        is_photo_setup = not per_item
        if is_photo_setup and (best_setup is None or objective(tuned["metrics"]) > objective(best_setup["tuned"]["metrics"])):
            best_setup = results[-1]

    # ----------------------------------------------------------------- report
    def pct(x: float) -> str:
        return f"{x * 100:.1f}%"

    lines = [
        "# IFoundU matching evaluation",
        "",
        f"- Dataset: {n} items, {len(owner_paths)} owner photos, {len(finder_paths)} finder photos",
        f"- Split: {len(tune_set)} tune items / {len(test_set)} test items (seed {args.seed}). "
        "Accuracy below is on the TEST items only; every item is in the gallery.",
        f"- Top-5 shown = correct item in the top 5 AND its score >= {scoring.MIN_SCORE:.0f}% (so the app would display it).",
        "- Location and date are not evaluated (not in the dataset).",
        "",
        "| Setup | Settings | Top-1 | Top-5 | Top-5 shown | MRR | Queries |",
        "|---|---|---|---|---|---|---|",
    ]
    for r in results:
        for mode in ("default", "tuned"):
            m = r[mode]["metrics"]
            lines.append(
                f"| {r['setup']} | {mode} | {pct(m['top1'])} | {pct(m['top5'])} | {pct(m['top5_shown'])} | {m['mrr']:.3f} | {m['queries']} |"
            )

    b = best_setup["tuned"]
    pos_scores = b["show_s"][tune_rows][np.arange(int(tune_rows.sum())), true_q[tune_rows]]
    suggested_min = float(np.clip(np.percentile(pos_scores, 10), 30, 80)) if len(pos_scores) else scoring.MIN_SCORE
    w = b["weights"]
    scale = 0.80  # keep location 0.10 and time 0.10
    lines += [
        "",
        f"## Best photo setup: {best_setup['setup']} (tuned)",
        "",
        f"- Test Top-1 {pct(b['metrics']['top1'])}, Top-5 {pct(b['metrics']['top5'])}, Top-5 shown {pct(b['metrics']['top5_shown'])}",
        f"- Tuned weights (image/text/category only): {w}",
        f"- Fitted calibration ranges (cosine -> 0%, cosine -> 100%): "
        + ", ".join(f"{k}: ({v[0]:.3f}, {v[1]:.3f})" for k, v in b["ranges"].items()),
        f"- Correct-match scores on the tune set: 10th percentile {np.percentile(pos_scores, 10):.1f}%, "
        f"median {np.median(pos_scores):.1f}%",
        "",
        "### Suggested values for backend/app/ml/scoring.py",
        "",
        "```python",
        "WEIGHTS = {"
        + ", ".join(f'"{k}": {round(v * scale, 3)}' for k, v in w.items())
        + ', "location": 0.10, "time": 0.10}',
    ]
    if "image" in b["ranges"] and "clip" in best_setup["setup"].lower():
        lines.append(f"IMAGE_IMAGE_RANGE = ({b['ranges']['image'][0]:.3f}, {b['ranges']['image'][1]:.3f})")
    if "text" in b["ranges"]:
        lines.append(f"TEXT_TEXT_RANGE = ({b['ranges']['text'][0]:.3f}, {b['ranges']['text'][1]:.3f})")
    lines += [f"MIN_SCORE = {suggested_min:.0f}  # about 90% of correct matches score at least this", "```", ""]
    if "DINOv2" in best_setup["setup"] or "cropped" in best_setup["setup"]:
        lines.append(
            "Note: the best setup uses DINOv2 and/or cropping, which the API does not use yet. "
            "These need a code change in the backend before the app benefits."
        )
    lines.append(f"\nRun time: {time.time() - t0:.0f}s")
    report = "\n".join(lines)
    (out / "results.md").write_text(report, encoding="utf-8")
    print("\n" + report)

    # failures for the best setup
    with open(out / "failures.csv", "w", newline="", encoding="utf-8") as f:
        wtr = csv.writer(f)
        wtr.writerow(["query_photo", "correct_item", "correct_rank", "top1", "top2", "top3"])
        scores = b["rank_s"]
        for qi in np.where(test_rows)[0]:
            order = np.argsort(-scores[qi])
            rank = int(np.where(order == true_q[qi])[0][0]) + 1
            if rank > 1:
                wtr.writerow(
                    [str(owner_paths[qi].relative_to(root)), items[true_q[qi]].folder, rank]
                    + [items[j].folder for j in order[:3]]
                )

    json_out = [
        {
            "setup": r["setup"],
            **{
                mode: {
                    **{k: v for k, v in r[mode]["metrics"].items() if k != "ranks"},
                    "weights": r[mode]["weights"],
                    "ranges": r[mode]["ranges"],
                }
                for mode in ("default", "tuned")
            },
        }
        for r in results
    ]
    (out / "results.json").write_text(json.dumps(json_out, indent=2), encoding="utf-8")
    print(f"\nSaved results.md, results.json and failures.csv to {out}")


if __name__ == "__main__":
    main()
