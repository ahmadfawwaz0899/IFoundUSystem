"""Fine-tune IFoundU's photo matching on your own photos.

What is trained
---------------
CLIP stays frozen (it already learned from ~400 million images). On top of it we
train a small residual layer (adapter):

    adapted = normalize(x + x @ W + b)        x = CLIP photo embedding (512 numbers)

with contrastive learning (InfoNCE loss): in each training batch, two photos of
the SAME item (e.g. owner photo + finder photo) are pulled together, and photos
of DIFFERENT items are pushed apart. W starts at zero, so training starts from
plain CLIP and only moves away from it if that helps.

To get more training examples from few photos, each photo is also shown to the
model in several randomly changed versions (data augmentation): cropped,
flipped, rotated, brighter/darker, blurred.

How it is judged (honestly)
---------------------------
k-fold cross-validation by item (default 5 folds): the layer is trained on 4/5
of the items and tested on the other 1/5 it has never seen, five times over.
Plain CLIP and the trained layer are compared on the same held-out items
(photo-only matching, every item in the gallery).

The final layer is trained on all items and saved to backend/models/clip_adapter.npz
ONLY if cross-validation shows it beats plain CLIP (or with --force). The API
loads it automatically on the next start.

Usage (from the backend folder, virtual environment active):

    python scripts/train_adapter.py --dataset ..\\..\\IFoundU-dataset
"""

import argparse
import json
import math
import random
import sys
import time
from datetime import datetime
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
sys.path.insert(0, str(Path(__file__).resolve().parent))

import torch  # noqa: E402
import torch.nn.functional as F  # noqa: E402
from torchvision import transforms  # noqa: E402

from app.config import get_settings  # noqa: E402
from app.ml import embeddings  # noqa: E402
from app.ml.adapter import save_adapter  # noqa: E402
from evaluate import EmbeddingCache, fair_rank, group_max, load_dataset, load_image  # noqa: E402

AUGMENT = transforms.Compose(
    [
        transforms.RandomResizedCrop(320, scale=(0.5, 1.0), ratio=(0.75, 1.33)),
        transforms.RandomHorizontalFlip(),
        transforms.RandomRotation(15, fill=(255, 255, 255)),
        transforms.ColorJitter(brightness=0.3, contrast=0.3, saturation=0.3, hue=0.03),
        transforms.RandomApply([transforms.GaussianBlur(5, sigma=(0.1, 2.0))], p=0.3),
    ]
)


class ResidualAdapter(torch.nn.Module):
    def __init__(self, dim: int = 512):
        super().__init__()
        self.W = torch.nn.Parameter(torch.zeros(dim, dim))
        self.b = torch.nn.Parameter(torch.zeros(dim))

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        return F.normalize(x + x @ self.W + self.b, dim=-1)


# ----------------------------------------------------------------------------- embeddings


def embed_all_views(paths: list[Path], n_views: int, cache_path: Path, seed: int) -> np.ndarray:
    """(n_photos, 1 + n_views, 512): view 0 is the original photo, the rest are augmented."""
    cache = EmbeddingCache(cache_path)
    suffix = f"|v{n_views}|s{seed}"
    todo = [p for p in paths if cache.key(p) + suffix not in cache.data]
    if todo:
        print(f"  embedding {len(todo)} photo(s) x {n_views + 1} versions (original + augmented)...")
    torch.manual_seed(seed)
    random.seed(seed)
    for i, p in enumerate(todo, 1):
        img = load_image(p, crop=False)
        views = [img] + [AUGMENT(img) for _ in range(n_views)]
        cache.data[cache.key(p) + suffix] = np.asarray(embeddings.embed_images(views), dtype=np.float32)
        if i % 20 == 0:
            print(f"    {i}/{len(todo)}")
    if todo:
        cache.save()
    return np.stack([cache.data[cache.key(p) + suffix] for p in paths])


# ----------------------------------------------------------------------------- training


def train(
    E: np.ndarray,
    photo_item: np.ndarray,
    photo_is_owner: np.ndarray,
    train_items: list[int],
    epochs: int,
    lr: float,
    weight_decay: float,
    temperature: float,
    batch_items: int,
    seed: int,
) -> ResidualAdapter:
    rng = random.Random(seed)
    torch.manual_seed(seed)
    model = ResidualAdapter(E.shape[-1])
    opt = torch.optim.AdamW(model.parameters(), lr=lr, weight_decay=weight_decay)
    X = torch.from_numpy(E)
    owners = {i: list(np.where((photo_item == i) & photo_is_owner)[0]) for i in train_items}
    finders = {i: list(np.where((photo_item == i) & ~photo_is_owner)[0]) for i in train_items}
    n_views = E.shape[1]
    bs = max(2, min(batch_items, len(train_items)))

    for _ in range(epochs):
        order = train_items[:]
        rng.shuffle(order)
        for start in range(0, len(order), bs):
            batch = order[start : start + bs]
            if len(batch) < 2:
                continue
            # one owner photo and one finder photo of each item, each in a random version
            a = [(rng.choice(owners[i]), rng.randrange(n_views)) for i in batch]
            b = [(rng.choice(finders[i]), rng.randrange(n_views)) for i in batch]
            za = model(X[[p for p, _ in a], [v for _, v in a]])
            zb = model(X[[p for p, _ in b], [v for _, v in b]])
            logits = za @ zb.T / temperature
            labels = torch.arange(len(batch))
            loss = (F.cross_entropy(logits, labels) + F.cross_entropy(logits.T, labels)) / 2
            opt.zero_grad()
            loss.backward()
            opt.step()
    model.eval()
    return model


def apply(model: ResidualAdapter | None, vecs: np.ndarray) -> np.ndarray:
    if model is None:
        return vecs
    with torch.no_grad():
        return model(torch.from_numpy(vecs)).numpy()


def evaluate_fold(
    model: ResidualAdapter | None,
    E0: np.ndarray,
    photo_item: np.ndarray,
    photo_is_owner: np.ndarray,
    test_items: set[int],
    n_items: int,
) -> tuple[dict, np.ndarray, np.ndarray]:
    """Owner photos of the held-out items search the finder photos of ALL items."""
    V = apply(model, E0)
    q_idx = np.where(photo_is_owner & np.isin(photo_item, list(test_items)))[0]
    g_idx = np.where(~photo_is_owner)[0]
    scores = group_max(V[q_idx] @ V[g_idx].T, photo_item[g_idx], n_items)
    t = photo_item[q_idx]
    true_s = scores[np.arange(len(t)), t]
    rank = fair_rank(scores, true_s)
    neg = scores.copy()
    neg[np.arange(len(t)), t] = np.nan
    m = {"top1": float(np.mean(rank == 1)), "top5": float(np.mean(rank <= 5)), "mrr": float(np.mean(1 / rank)), "queries": len(t)}
    return m, true_s, neg[~np.isnan(neg)]


# ----------------------------------------------------------------------------- main


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--dataset", required=True, type=Path)
    ap.add_argument("--output", type=Path, default=get_settings().clip_adapter_path, help="where to save the trained layer")
    ap.add_argument("--folds", type=int, default=5)
    ap.add_argument("--views", type=int, default=8, help="augmented versions per photo")
    ap.add_argument("--epochs", type=int, default=60)
    ap.add_argument("--lr", type=float, default=1e-3)
    ap.add_argument("--weight-decay", type=float, default=1e-2)
    ap.add_argument("--temperature", type=float, default=0.07)
    ap.add_argument("--batch-items", type=int, default=32)
    ap.add_argument("--seed", type=int, default=42)
    ap.add_argument("--force", action="store_true", help="save the layer even if it does not beat plain CLIP")
    args = ap.parse_args()

    if not embeddings.is_available():
        sys.exit("AI models not installed. Run: pip install -r requirements-ml.txt")
    t0 = time.time()
    root = args.dataset.resolve()
    out_dir = root / "eval_results"
    out_dir.mkdir(parents=True, exist_ok=True)

    print(f"Loading dataset from {root}")
    items = load_dataset(root)
    n = len(items)
    if n < args.folds or n < 5:
        sys.exit(f"Need at least {max(5, args.folds)} usable items for {args.folds}-fold cross-validation; found {n}.")
    if n < 30:
        print(f"  [warning] only {n} items. Training on this few is unlikely to beat plain CLIP; aim for 50+.")

    paths = [p for it in items for p in it.owner_imgs + it.finder_imgs]
    photo_item = np.array([i for i, it in enumerate(items) for _ in it.owner_imgs + it.finder_imgs])
    photo_is_owner = np.array([o for it in items for o in [True] * len(it.owner_imgs) + [False] * len(it.finder_imgs)])
    print(f"  {n} items, {len(paths)} photos")

    E = embed_all_views(paths, args.views, out_dir / "cache_clip_views.npz", args.seed)
    E0 = np.ascontiguousarray(E[:, 0, :])

    # ---------------- cross-validation
    order = list(range(n))
    random.Random(args.seed).shuffle(order)
    folds = [set(order[k :: args.folds]) for k in range(args.folds)]
    base_all, tuned_all = [], []
    oof_pos, oof_neg = [], []
    print(f"\n{args.folds}-fold cross-validation (photo-only matching, held-out items):")
    print("| Fold | Test items | Plain CLIP Top-1 | Trained Top-1 | Plain CLIP Top-5 | Trained Top-5 |")
    print("|---|---|---|---|---|---|")
    for k, test_items in enumerate(folds, 1):
        train_items = [i for i in range(n) if i not in test_items]
        model = train(E, photo_item, photo_is_owner, train_items, args.epochs, args.lr,
                      args.weight_decay, args.temperature, args.batch_items, args.seed + k)
        base, _, _ = evaluate_fold(None, E0, photo_item, photo_is_owner, test_items, n)
        tuned, pos, neg = evaluate_fold(model, E0, photo_item, photo_is_owner, test_items, n)
        base_all.append(base)
        tuned_all.append(tuned)
        oof_pos.append(pos)
        oof_neg.append(neg)
        print(f"| {k} | {len(test_items)} | {base['top1']:.1%} | {tuned['top1']:.1%} | {base['top5']:.1%} | {tuned['top5']:.1%} |")

    def avg(rows: list[dict], key: str) -> float:
        total = sum(r["queries"] for r in rows)
        return sum(r[key] * r["queries"] for r in rows) / total

    summary = {
        k: {"plain_clip": avg(base_all, k), "trained": avg(tuned_all, k)} for k in ("top1", "top5", "mrr")
    }
    print(
        f"| **All** | {n} | {summary['top1']['plain_clip']:.1%} | {summary['top1']['trained']:.1%} | "
        f"{summary['top5']['plain_clip']:.1%} | {summary['top5']['trained']:.1%} |"
    )
    better = (summary["top1"]["trained"] + summary["top5"]["trained"] + summary["mrr"]["trained"]) > (
        summary["top1"]["plain_clip"] + summary["top5"]["plain_clip"] + summary["mrr"]["plain_clip"]
    )

    # Calibration for the trained layer, from held-out (never trained on) pairs.
    pos, neg = np.concatenate(oof_pos), np.concatenate(oof_neg)
    image_range = (float(np.median(neg)), float(max(np.percentile(pos, 95), np.median(neg) + 0.05)))

    report = {
        "date": datetime.now().isoformat(timespec="seconds"),
        "items": n,
        "photos": len(paths),
        "settings": {k: v for k, v in vars(args).items() if k not in ("dataset", "output")},
        "cross_validation": summary,
        "folds": [{"plain_clip": b, "trained": t} for b, t in zip(base_all, tuned_all)],
        "image_range": image_range,
        "trained_beats_plain_clip": better,
    }
    (out_dir / "training_results.json").write_text(json.dumps(report, indent=2), encoding="utf-8")

    if not (better or args.force):
        print(
            "\nThe trained layer did NOT beat plain CLIP on held-out items, so it was not saved.\n"
            "The app keeps using plain CLIP. More items (especially look-alikes) usually help.\n"
            "Use --force to save it anyway."
        )
    else:
        print("\nTraining the final layer on all items...")
        final = train(E, photo_item, photo_is_owner, list(range(n)), args.epochs, args.lr,
                      args.weight_decay, args.temperature, args.batch_items, args.seed)
        meta = json.dumps({k: report[k] for k in ("date", "items", "photos", "cross_validation")})
        save_adapter(args.output, final.W.detach().numpy(), final.b.detach().numpy(), image_range, meta)
        print(f"Saved to {args.output}. Restart the API to use it (GET /health shows trained_adapter: true).")
        print("Note: scripts/evaluate.py does not use this layer; the cross-validation above is its accuracy result.")

    print(f"\nSaved training_results.json to {out_dir}  ({time.time() - t0:.0f}s)")


if __name__ == "__main__":
    main()
