import uuid

import numpy as np
from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile, status
from sqlalchemy.orm import Session

from app.auth import get_current_user
from app.db import get_db
from app.images import process_upload
from app.ml import embeddings
from app.ml.matcher import MatchQuery, MatchResult, find_matches, query_from_item
from app.models import Profile
from app.routers.common import clean, get_own_item
from app.schemas import Category, ItemType, MatchBreakdown, MatchOut
from app.serializers import item_out

router = APIRouter(tags=["matching"])


def _to_out(results: list[MatchResult], me_id: uuid.UUID) -> list[MatchOut]:
    return [
        MatchOut(item=item_out(r.item, me_id), score=r.score, label=r.label, breakdown=MatchBreakdown(**r.breakdown))
        for r in results
    ]


@router.post("/match/image", response_model=list[MatchOut])
def match_image(
    image: UploadFile = File(...),
    target_type: ItemType = Form(..., alias="type"),
    category: Category | None = Form(None),
    q: str | None = Form(None, max_length=200),
    show_all: bool = Form(False),
    db: Session = Depends(get_db),
    user: Profile = Depends(get_current_user),
):
    """Scan page: find items that look like the uploaded photo.

    `type` is the kind of post to search: "found" when the user lost something,
    "lost" when the user found something.

    `show_all=true` is a demo mode: it returns the top 10 results even when they
    score below 60%, labelled "none", so a non-matching item visibly scores low.
    """
    if not embeddings.is_available():
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, "Matching is not available on this server")
    processed = process_upload(image)
    q = clean(q)
    query = MatchQuery(
        target_type=target_type,
        exclude_owner_id=user.id,
        image_vecs=[np.asarray(embeddings.embed_images([processed.image])[0])],
        text_vec=np.asarray(embeddings.embed_text(q)) if q else None,
        category=category.value if category else None,
    )
    results = find_matches(db, query, limit=10, show_all=True) if show_all else find_matches(db, query)
    return _to_out(results, user.id)


@router.get("/items/{item_id}/matches", response_model=list[MatchOut])
def item_matches(item_id: uuid.UUID, db: Session = Depends(get_db), user: Profile = Depends(get_current_user)):
    """Matches for one of my posts: a lost item against found items, or the reverse."""
    item = get_own_item(db, item_id, user)
    return _to_out(find_matches(db, query_from_item(item)), user.id)
