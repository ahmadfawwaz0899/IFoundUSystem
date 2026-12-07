import uuid
from datetime import date

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, Response, UploadFile, status
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.auth import get_current_user
from app.config import get_settings
from app.db import get_db
from app.ml.matcher import refresh_text_embeddings
from app.models import Claim, Item, ItemImage, Profile
from app.routers.common import (
    add_item_images,
    check_event_date,
    clean,
    get_item_or_404,
    get_own_item,
    real_uploads,
)
from app.schemas import Category, ItemOut, ItemStatus, ItemType, ItemUpdate, Paginated
from app.serializers import item_out
from app.storage import get_storage

router = APIRouter(prefix="/items", tags=["items"])

# Fields that affect the text embeddings; editing any of them recomputes the embeddings.
TEXT_FIELDS = {"title", "category", "brand", "model", "color", "description"}
REQUIRED_FIELDS = {"title", "category", "description", "location_name", "event_date"}


def _escape_like(term: str) -> str:
    return term.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")


def keyword_filter(q: str):
    """Every word must appear in at least one text field (case-insensitive)."""
    conditions = []
    for term in q.split()[:5]:
        like = f"%{_escape_like(term)}%"
        conditions.append(
            or_(
                *(
                    col.ilike(like, escape="\\")
                    for col in (Item.title, Item.brand, Item.model, Item.color, Item.description, Item.location_name)
                )
            )
        )
    return conditions


def paginate(db: Session, stmt, page: int, page_size: int, me_id: uuid.UUID) -> Paginated[ItemOut]:
    total = db.scalar(select(func.count()).select_from(stmt.order_by(None).subquery()))
    rows = db.scalars(stmt.offset((page - 1) * page_size).limit(page_size)).unique().all()
    return Paginated[ItemOut](items=[item_out(i, me_id) for i in rows], total=total or 0, page=page, page_size=page_size)


@router.get("", response_model=Paginated[ItemOut])
def list_items(
    item_type: ItemType | None = Query(None, alias="type"),
    category: Category | None = None,
    q: str | None = Query(None, max_length=100),
    item_status: ItemStatus = Query("open", alias="status"),
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=50),
    db: Session = Depends(get_db),
    user: Profile = Depends(get_current_user),
):
    stmt = select(Item).where(Item.status == item_status)
    if item_type:
        stmt = stmt.where(Item.type == item_type)
    if category:
        stmt = stmt.where(Item.category == category.value)
    if q and q.strip():
        stmt = stmt.where(*keyword_filter(q))
    stmt = stmt.order_by(Item.created_at.desc(), Item.id)
    return paginate(db, stmt, page, page_size, user.id)


@router.get("/{item_id}", response_model=ItemOut)
def get_item(item_id: uuid.UUID, db: Session = Depends(get_db), user: Profile = Depends(get_current_user)):
    return item_out(get_item_or_404(db, item_id), user.id)


@router.post("", response_model=ItemOut, status_code=status.HTTP_201_CREATED)
def create_item(
    item_type: ItemType = Form(..., alias="type"),
    title: str = Form(..., min_length=1, max_length=100),
    category: Category = Form(...),
    brand: str | None = Form(None, max_length=100),
    model: str | None = Form(None, max_length=100),
    color: str | None = Form(None, max_length=50),
    description: str = Form(..., min_length=1, max_length=1000),
    location_name: str = Form(..., min_length=1, max_length=200),
    latitude: float | None = Form(None, ge=-90, le=90),
    longitude: float | None = Form(None, ge=-180, le=180),
    event_date: date = Form(...),
    verification_question: str | None = Form(None, max_length=300),
    private_details: str | None = Form(None, max_length=1000),
    images: list[UploadFile] | None = File(None),
    db: Session = Depends(get_db),
    user: Profile = Depends(get_current_user),
):
    uploads = real_uploads(images)
    check_event_date(event_date)
    verification_question = clean(verification_question)
    if item_type == "found":
        if not uploads:
            raise HTTPException(422, "Found items need at least one photo")
        if not verification_question:
            raise HTTPException(422, "Found items need a verification question")
    if len(uploads) > get_settings().max_images_per_item:
        raise HTTPException(
            422, f"At most {get_settings().max_images_per_item} images"
        )

    item = Item(
        id=uuid.uuid4(),
        owner_id=user.id,
        type=item_type,
        title=title.strip(),
        category=category.value,
        brand=clean(brand),
        model=clean(model),
        color=clean(color),
        description=description.strip(),
        location_name=location_name.strip(),
        latitude=latitude,
        longitude=longitude,
        event_date=event_date,
        verification_question=verification_question,
        private_details=clean(private_details),
        status="open",
    )
    db.add(item)
    paths = add_item_images(item, uploads)
    refresh_text_embeddings(item)
    try:
        db.commit()
    except Exception:
        db.rollback()
        get_storage().delete(paths)
        raise
    db.refresh(item)
    return item_out(item, user.id)


@router.patch("/{item_id}", response_model=ItemOut)
def update_item(
    item_id: uuid.UUID,
    body: ItemUpdate,
    db: Session = Depends(get_db),
    user: Profile = Depends(get_current_user),
):
    item = get_own_item(db, item_id, user)
    data = body.model_dump(exclude_unset=True)

    for field in REQUIRED_FIELDS & data.keys():
        if data[field] is None:
            raise HTTPException(422, f"{field} cannot be empty")
    if "event_date" in data:
        check_event_date(data["event_date"])
    if data.get("status") == "open" and item.status == "claimed":
        raise HTTPException(status.HTTP_409_CONFLICT, "This item has an approved claim")

    for field, value in data.items():
        if isinstance(value, Category):
            value = value.value
        elif isinstance(value, str):
            value = value.strip() or None
        setattr(item, field, value)

    if TEXT_FIELDS & data.keys():
        refresh_text_embeddings(item)
    db.commit()
    db.refresh(item)
    return item_out(item, user.id)


@router.post("/{item_id}/images", response_model=ItemOut)
def upload_item_images(
    item_id: uuid.UUID,
    images: list[UploadFile] = File(...),
    db: Session = Depends(get_db),
    user: Profile = Depends(get_current_user),
):
    item = get_own_item(db, item_id, user)
    uploads = real_uploads(images)
    if not uploads:
        raise HTTPException(422, "No images uploaded")
    if len(item.images) + len(uploads) > get_settings().max_images_per_item:
        raise HTTPException(
            422, f"At most {get_settings().max_images_per_item} images per item"
        )
    paths = add_item_images(item, uploads)
    try:
        db.commit()
    except Exception:
        db.rollback()
        get_storage().delete(paths)
        raise
    db.refresh(item)
    return item_out(item, user.id)


@router.delete("/{item_id}/images/{image_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_item_image(
    item_id: uuid.UUID,
    image_id: uuid.UUID,
    db: Session = Depends(get_db),
    user: Profile = Depends(get_current_user),
):
    item = get_own_item(db, item_id, user)
    image = db.get(ItemImage, image_id)
    if image is None or image.item_id != item.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Image not found")
    if item.type == "found" and len(item.images) <= 1:
        raise HTTPException(status.HTTP_409_CONFLICT, "Found items need at least one photo")
    path = image.storage_path
    item.images.remove(image)
    db.commit()
    get_storage().delete([path])
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.delete("/{item_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_item(item_id: uuid.UUID, db: Session = Depends(get_db), user: Profile = Depends(get_current_user)):
    item = get_own_item(db, item_id, user)
    paths = [i.storage_path for i in item.images]
    paths += db.scalars(
        select(Claim.proof_storage_path).where(Claim.item_id == item.id, Claim.proof_storage_path.is_not(None))
    ).all()
    db.delete(item)
    db.commit()
    get_storage().delete(paths)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
