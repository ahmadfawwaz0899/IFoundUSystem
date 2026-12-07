"""Item matchmaking.

Step 1 (retrieval): pgvector finds the nearest candidates by embedding distance
         (k-nearest neighbours with cosine distance), so we never score every item.
Step 2 (ranking):   each candidate gets a 0-100 score from app.ml.scoring, and
         only scores of at least 60 are returned, highest first.
"""

import logging
import uuid
from dataclasses import dataclass, field
from datetime import date

import numpy as np
from PIL import Image
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.ml import embeddings, scoring
from app.ml.adapter import get_adapter
from app.models import Item, ItemImage

log = logging.getLogger(__name__)

CANDIDATES_PER_QUERY = 100
FALLBACK_RECENT = 200


@dataclass
class MatchQuery:
    target_type: str  # the type of items to search ("found" when the user lost something)
    exclude_owner_id: uuid.UUID  # never match the user's own posts
    image_vecs: list[np.ndarray] = field(default_factory=list)
    text_vec: np.ndarray | None = None  # MiniLM
    clip_text_vec: np.ndarray | None = None  # CLIP text
    category: str | None = None
    latitude: float | None = None
    longitude: float | None = None
    location_name: str | None = None
    event_date: date | None = None


@dataclass
class MatchResult:
    item: Item
    score: float
    label: str
    breakdown: dict[str, float | None]


# ---------- Embedding helpers used when items are created or edited ----------


def item_description_text(item: Item) -> str:
    parts = [item.title, item.brand, item.model, item.color, item.category, item.description]
    return ". ".join(p for p in parts if p)


def item_clip_text(item: Item) -> str:
    """Short caption in the style CLIP was trained on, e.g. 'a photo of a black Apple iPhone 13'."""
    words = [item.color, item.brand, item.model or item.title]
    return "a photo of a " + " ".join(w for w in words if w)


def refresh_text_embeddings(item: Item) -> None:
    """Recompute the item's text embeddings. Leaves them empty if models are not installed."""
    if not embeddings.is_available():
        return
    try:
        item.text_embedding = embeddings.embed_text(item_description_text(item))
        item.clip_text_embedding = embeddings.embed_clip_text(item_clip_text(item))
    except Exception:
        log.exception("Text embedding failed for item %s", item.id)


def set_image_embeddings(images: list[ItemImage], pil_images: list[Image.Image]) -> None:
    if not images or not embeddings.is_available():
        return
    try:
        for row, vec in zip(images, embeddings.embed_images(pil_images)):
            row.image_embedding = vec
    except Exception:
        log.exception("Image embedding failed")


def query_from_item(item: Item) -> MatchQuery:
    """Build a match query from a saved item, using its stored embeddings."""
    return MatchQuery(
        target_type="found" if item.type == "lost" else "lost",
        exclude_owner_id=item.owner_id,
        image_vecs=[np.asarray(i.image_embedding) for i in item.images if i.image_embedding is not None],
        text_vec=None if item.text_embedding is None else np.asarray(item.text_embedding),
        clip_text_vec=None if item.clip_text_embedding is None else np.asarray(item.clip_text_embedding),
        category=item.category,
        latitude=item.latitude,
        longitude=item.longitude,
        location_name=item.location_name,
        event_date=item.event_date,
    )


# ---------- Step 1: candidate retrieval with pgvector ----------


def _candidate_ids(db: Session, q: MatchQuery) -> set[uuid.UUID]:
    filters = (
        Item.type == q.target_type,
        Item.status == "open",
        Item.owner_id != q.exclude_owner_id,
    )
    k = CANDIDATES_PER_QUERY
    ids: set[uuid.UUID] = set()

    def nearest_images(vec: np.ndarray) -> None:
        stmt = (
            select(ItemImage.item_id)
            .join(Item, Item.id == ItemImage.item_id)
            .where(*filters, ItemImage.image_embedding.is_not(None))
            .order_by(ItemImage.image_embedding.cosine_distance(vec))
            .limit(k)
        )
        ids.update(db.scalars(stmt))

    def nearest_items(column, vec: np.ndarray) -> None:
        stmt = (
            select(Item.id)
            .where(*filters, column.is_not(None))
            .order_by(column.cosine_distance(vec))
            .limit(k)
        )
        ids.update(db.scalars(stmt))

    for vec in q.image_vecs:
        nearest_images(vec)  # photo vs photo
        nearest_items(Item.clip_text_embedding, vec)  # photo vs candidate description
    if q.clip_text_vec is not None:
        nearest_images(q.clip_text_vec)  # description vs candidate photos
    if q.text_vec is not None:
        nearest_items(Item.text_embedding, q.text_vec)  # description vs description

    if not ids:
        stmt = select(Item.id).where(*filters).order_by(Item.created_at.desc()).limit(FALLBACK_RECENT)
        ids.update(db.scalars(stmt))
    return ids


# ---------- Step 2: scoring ----------


def score_candidate(q: MatchQuery, item: Item) -> MatchResult | None:
    cand_imgs = [np.asarray(i.image_embedding) for i in item.images if i.image_embedding is not None]
    cand_clip_text = None if item.clip_text_embedding is None else np.asarray(item.clip_text_embedding)
    cand_text = None if item.text_embedding is None else np.asarray(item.text_embedding)

    # Image signal: photo vs photo if both have photos, otherwise photo vs description (CLIP).
    image = None
    if q.image_vecs and cand_imgs:
        adapter = get_adapter()
        if adapter:  # trained on IFoundU photos (scripts/train_adapter.py)
            cos = scoring.best_cosine(adapter.apply(q.image_vecs), adapter.apply(cand_imgs))
            image = scoring.calibrate(cos, adapter.image_range)
        else:
            image = scoring.calibrate(scoring.best_cosine(q.image_vecs, cand_imgs), scoring.IMAGE_IMAGE_RANGE)
    elif q.clip_text_vec is not None and cand_imgs:
        image = scoring.calibrate(scoring.best_cosine([q.clip_text_vec], cand_imgs), scoring.TEXT_IMAGE_RANGE)
    elif q.image_vecs and cand_clip_text is not None:
        image = scoring.calibrate(scoring.best_cosine(q.image_vecs, [cand_clip_text]), scoring.TEXT_IMAGE_RANGE)

    text = None
    if q.text_vec is not None and cand_text is not None:
        text = scoring.calibrate(scoring.best_cosine([q.text_vec], [cand_text]), scoring.TEXT_TEXT_RANGE)

    if q.target_type == "found":  # the query is the lost item
        lost_date, found_date = q.event_date, item.event_date
    else:
        lost_date, found_date = item.event_date, q.event_date

    breakdown = {
        "image": image,
        "text": text,
        "category": scoring.category_score(q.category, item.category),
        "location": scoring.location_score(
            q.latitude, q.longitude, q.location_name, item.latitude, item.longitude, item.location_name
        ),
        "time": scoring.time_score(lost_date, found_date),
    }
    score = scoring.combine(breakdown)
    if score is None:
        return None
    breakdown = {k: None if v is None else round(v, 1) for k, v in breakdown.items()}
    return MatchResult(item=item, score=score, label=scoring.label_for(score), breakdown=breakdown)


def find_matches(db: Session, q: MatchQuery, limit: int = 20, show_all: bool = False) -> list[MatchResult]:
    """Matches scoring at least MIN_SCORE, best first. show_all=True (demo mode) also
    returns the best results below the threshold, labelled "none"."""
    ids = _candidate_ids(db, q)
    if not ids:
        return []
    items = db.scalars(select(Item).where(Item.id.in_(ids))).unique().all()
    results = [
        r for item in items if (r := score_candidate(q, item)) and (show_all or r.score >= scoring.MIN_SCORE)
    ]
    results.sort(key=lambda r: r.score, reverse=True)
    return results[:limit]
