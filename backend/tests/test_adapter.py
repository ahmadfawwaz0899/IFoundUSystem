import uuid
from datetime import date

import numpy as np

from app.ml import adapter as adapter_mod
from app.ml import matcher
from app.ml.adapter import Adapter, load_adapter, save_adapter
from app.models import Item, ItemImage


def unit(v):
    v = np.asarray(v, dtype=np.float32)
    return v / np.linalg.norm(v)


def test_zero_adapter_is_identity():
    x = np.stack([unit(np.random.default_rng(i).normal(size=512)) for i in range(3)])
    a = Adapter(W=np.zeros((512, 512), np.float32), b=np.zeros(512, np.float32), image_range=(0.5, 0.9))
    assert np.allclose(a.apply(x), x, atol=1e-6)
    assert np.allclose(np.linalg.norm(a.apply(x * 3), axis=1), 1.0)


def test_save_and_load_roundtrip(tmp_path):
    path = tmp_path / "a.npz"
    W = np.eye(512, dtype=np.float32) * 0.1
    save_adapter(path, W, np.ones(512), (0.3, 0.8), meta="{}")
    a = load_adapter(path)
    assert a.image_range == (0.3, 0.8) and np.allclose(a.W, W)
    assert load_adapter(tmp_path / "missing.npz") is None


def test_matcher_uses_adapter_range(monkeypatch):
    v = unit(np.random.default_rng(0).normal(size=512))
    item = Item(id=uuid.uuid4(), owner_id=uuid.uuid4(), type="found", category="phone", event_date=date(2026, 12, 3),
                location_name="x")
    item.images = [ItemImage(image_embedding=v.tolist())]
    q = matcher.MatchQuery(target_type="found", exclude_owner_id=uuid.uuid4(), image_vecs=[v])

    # Identical photos: cosine 1.0. With a range whose top is above 1.0 the score must drop below 100.
    a = Adapter(W=np.zeros((512, 512), np.float32), b=np.zeros(512, np.float32), image_range=(0.0, 2.0))
    monkeypatch.setattr(matcher, "get_adapter", lambda: a)
    assert matcher.score_candidate(q, item).breakdown["image"] == 50.0

    monkeypatch.setattr(matcher, "get_adapter", lambda: None)
    assert matcher.score_candidate(q, item).breakdown["image"] == 100.0
    assert adapter_mod  # module importable
