import uuid

from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.auth import get_current_user
from app.db import get_db
from app.images import process_upload
from app.models import Item, Profile
from app.routers.items import paginate
from app.schemas import ItemOut, ItemStatus, ItemType, Paginated, ProfileOut, ProfileUpdate
from app.serializers import profile_out
from app.storage import get_storage
from app.utils.phone import is_valid_phone, normalize_phone

router = APIRouter(prefix="/me", tags=["profile"])


@router.get("", response_model=ProfileOut)
def get_me(user: Profile = Depends(get_current_user)):
    return profile_out(user)


@router.patch("", response_model=ProfileOut)
def update_me(body: ProfileUpdate, db: Session = Depends(get_db), user: Profile = Depends(get_current_user)):
    data = body.model_dump(exclude_unset=True)
    if data.get("full_name") is not None:
        user.full_name = data["full_name"].strip()
    if "phone_whatsapp" in data:
        phone = normalize_phone(data["phone_whatsapp"] or "")
        if not is_valid_phone(phone):
            raise HTTPException(422, "Invalid WhatsApp number")
        user.phone_whatsapp = phone
    db.commit()
    db.refresh(user)
    return profile_out(user)


@router.post("/avatar", response_model=ProfileOut)
def upload_avatar(
    file: UploadFile = File(...), db: Session = Depends(get_db), user: Profile = Depends(get_current_user)
):
    processed = process_upload(file)
    storage = get_storage()
    old_path = user.avatar_path
    path = f"avatars/{user.id}/{uuid.uuid4()}.jpg"
    user.avatar_url = storage.save(path, processed.data)
    user.avatar_path = path
    db.commit()
    db.refresh(user)
    if old_path:
        storage.delete([old_path])
    return profile_out(user)


@router.get("/items", response_model=Paginated[ItemOut])
def my_items(
    item_type: ItemType | None = Query(None, alias="type"),
    item_status: ItemStatus | None = Query(None, alias="status"),
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=50),
    db: Session = Depends(get_db),
    user: Profile = Depends(get_current_user),
):
    stmt = select(Item).where(Item.owner_id == user.id)
    if item_type:
        stmt = stmt.where(Item.type == item_type)
    if item_status:
        stmt = stmt.where(Item.status == item_status)
    stmt = stmt.order_by(Item.created_at.desc(), Item.id)
    return paginate(db, stmt, page, page_size, user.id)
