"""Optional trained layer on top of CLIP photo embeddings (fine-tuned on IFoundU photos).

CLIP itself stays frozen. scripts/train_adapter.py learns a small residual layer

    adapted = normalize(x + x @ W + b)

with contrastive learning on owner/finder photo pairs, so photos of the same
physical item move closer together and look-alikes move apart.

The database keeps the original CLIP vectors; the layer is applied only when
two photos are compared (photo vs photo). Description vs photo matching uses
the original CLIP space. If no trained file exists, matching uses plain CLIP.
"""

import logging
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path

import numpy as np

from app.config import get_settings

log = logging.getLogger(__name__)


@dataclass
class Adapter:
    W: np.ndarray  # (512, 512)
    b: np.ndarray  # (512,)
    image_range: tuple[float, float]  # calibration for adapted photo-vs-photo cosine

    def apply(self, vectors) -> np.ndarray:
        x = np.atleast_2d(np.asarray(vectors, dtype=np.float32))
        y = x + x @ self.W + self.b
        return y / np.linalg.norm(y, axis=1, keepdims=True)


def save_adapter(path: Path, W: np.ndarray, b: np.ndarray, image_range: tuple[float, float], meta: str) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    np.savez(path, W=W.astype(np.float32), b=b.astype(np.float32), image_range=np.asarray(image_range), meta=meta)


def load_adapter(path: Path) -> Adapter | None:
    if not path.exists():
        return None
    with np.load(path) as z:
        lo, hi = (float(v) for v in z["image_range"])
        return Adapter(W=z["W"], b=z["b"], image_range=(lo, hi))


@lru_cache
def get_adapter() -> Adapter | None:
    s = get_settings()
    if not s.use_clip_adapter:
        return None
    adapter = load_adapter(Path(s.clip_adapter_path))
    if adapter:
        log.info("Using trained CLIP adapter from %s", s.clip_adapter_path)
    return adapter
