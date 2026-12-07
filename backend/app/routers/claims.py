"""Claims: the privacy gate before two users can see each other's contact details.

Flow: claimer answers the verification question -> poster approves or rejects
-> only on approval can either side call GET /claims/{id}/contact.
"""

import uuid
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile, status
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.auth import get_current_user
from app.db import get_db
from app.images import process_upload
from app.models import Claim, Item, Profile
from app.routers.common import get_item_or_404, real_uploads
from app.schemas import ClaimOut, ClaimReview, ClaimStatus, ContactOut, Paginated
from app.serializers import claim_out
from app.storage import get_storage

router = APIRouter(tags=["claims"])

MAX_REJECTED_CLAIMS = 3


def _get_claim_for_party(db: Session, claim_id: uuid.UUID, user: Profile) -> Claim:
    """Only the item's poster and the claimer may see a claim. Others get 404, not 403,
    so the claim's existence is not revealed."""
    claim = db.get(Claim, claim_id)
    if claim is None or user.id not in (claim.claimer_id, claim.item.owner_id):
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Claim not found")
    return claim


@router.post("/items/{item_id}/claims", response_model=ClaimOut, status_code=status.HTTP_201_CREATED)
def create_claim(
    item_id: uuid.UUID,
    answer_text: str = Form(..., min_length=1, max_length=1000),
    proof_image: UploadFile | None = File(None),
    db: Session = Depends(get_db),
    user: Profile = Depends(get_current_user),
):
    item = get_item_or_404(db, item_id)
    if item.owner_id == user.id:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "You cannot claim your own item")
    if item.status != "open":
        raise HTTPException(status.HTTP_409_CONFLICT, "This item is no longer open for claims")

    rejected = db.scalar(
        select(func.count()).where(Claim.item_id == item.id, Claim.claimer_id == user.id, Claim.status == "rejected")
    )
    if rejected >= MAX_REJECTED_CLAIMS:
        raise HTTPException(status.HTTP_429_TOO_MANY_REQUESTS, "Too many rejected claims on this item")

    pending = db.scalar(
        select(func.count()).where(Claim.item_id == item.id, Claim.claimer_id == user.id, Claim.status == "pending")
    )
    if pending:
        raise HTTPException(status.HTTP_409_CONFLICT, "You already have a pending claim on this item")

    claim = Claim(id=uuid.uuid4(), item_id=item.id, claimer_id=user.id, answer_text=answer_text.strip())
    storage = get_storage()
    uploads = real_uploads([proof_image] if proof_image else [])
    if uploads:
        processed = process_upload(uploads[0])
        path = f"claims/{claim.id}/{uuid.uuid4()}.jpg"
        claim.proof_image_url = storage.save(path, processed.data)
        claim.proof_storage_path = path

    db.add(claim)
    try:
        db.commit()
    except IntegrityError:  # two requests at the same time hit the one-pending-claim rule
        db.rollback()
        if claim.proof_storage_path:
            storage.delete([claim.proof_storage_path])
        raise HTTPException(status.HTTP_409_CONFLICT, "You already have a pending claim on this item")
    db.refresh(claim)
    return claim_out(claim, user.id)


def _list_claims(db: Session, stmt, page: int, page_size: int, me_id: uuid.UUID) -> Paginated[ClaimOut]:
    total = db.scalar(select(func.count()).select_from(stmt.order_by(None).subquery()))
    rows = db.scalars(stmt.offset((page - 1) * page_size).limit(page_size)).unique().all()
    return Paginated[ClaimOut](items=[claim_out(c, me_id) for c in rows], total=total or 0, page=page, page_size=page_size)


@router.get("/claims/incoming", response_model=Paginated[ClaimOut])
def incoming_claims(
    claim_status: ClaimStatus | None = Query(None, alias="status"),
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=50),
    db: Session = Depends(get_db),
    user: Profile = Depends(get_current_user),
):
    """Claims other people made on my posts."""
    stmt = select(Claim).join(Item, Item.id == Claim.item_id).where(Item.owner_id == user.id)
    if claim_status:
        stmt = stmt.where(Claim.status == claim_status)
    return _list_claims(db, stmt.order_by(Claim.created_at.desc(), Claim.id), page, page_size, user.id)


@router.get("/claims/outgoing", response_model=Paginated[ClaimOut])
def outgoing_claims(
    claim_status: ClaimStatus | None = Query(None, alias="status"),
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=50),
    db: Session = Depends(get_db),
    user: Profile = Depends(get_current_user),
):
    """Claims I made on other people's posts."""
    stmt = select(Claim).where(Claim.claimer_id == user.id)
    if claim_status:
        stmt = stmt.where(Claim.status == claim_status)
    return _list_claims(db, stmt.order_by(Claim.created_at.desc(), Claim.id), page, page_size, user.id)


@router.get("/claims/{claim_id}", response_model=ClaimOut)
def get_claim(claim_id: uuid.UUID, db: Session = Depends(get_db), user: Profile = Depends(get_current_user)):
    return claim_out(_get_claim_for_party(db, claim_id, user), user.id)


@router.patch("/claims/{claim_id}", response_model=ClaimOut)
def review_claim(
    claim_id: uuid.UUID,
    body: ClaimReview,
    db: Session = Depends(get_db),
    user: Profile = Depends(get_current_user),
):
    """The poster approves or rejects a claim. Approving marks the item as claimed
    and rejects any other pending claims on it."""
    claim = _get_claim_for_party(db, claim_id, user)
    if claim.item.owner_id != user.id:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Only the poster can review this claim")
    if claim.status != "pending":
        raise HTTPException(status.HTTP_409_CONFLICT, "This claim has already been reviewed")

    now = datetime.now(timezone.utc)
    claim.status = body.status
    claim.reviewed_at = now
    if body.status == "approved":
        if claim.item.status != "open":
            raise HTTPException(status.HTTP_409_CONFLICT, "This item is no longer open for claims")
        claim.item.status = "claimed"
        others = db.scalars(
            select(Claim).where(Claim.item_id == claim.item_id, Claim.id != claim.id, Claim.status == "pending")
        ).all()
        for other in others:
            other.status = "rejected"
            other.reviewed_at = now
    db.commit()
    db.refresh(claim)
    return claim_out(claim, user.id)


@router.get("/claims/{claim_id}/contact", response_model=ContactOut)
def claim_contact(claim_id: uuid.UUID, db: Session = Depends(get_db), user: Profile = Depends(get_current_user)):
    """The OTHER person's contact details, only after the claim is approved."""
    claim = _get_claim_for_party(db, claim_id, user)
    if claim.status != "approved":
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Contact details are shared only after the claim is approved")
    other = claim.item.owner if user.id == claim.claimer_id else claim.claimer
    return ContactOut(full_name=other.full_name, email=other.email, phone_whatsapp=other.phone_whatsapp)
