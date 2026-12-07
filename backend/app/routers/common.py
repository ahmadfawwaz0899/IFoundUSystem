"""Helpers shared by several routers."""

import uuid
from datetime import date, timedelta

from fastapi import HTTPException, UploadFile, status
from sqlalchemy.orm import Session

from app.images import ProcessedImage, process_upload
from app.models import Item, ItemImage, Profile
from app.ml.matcher import set_image_embeddings
from app.storage import get_storage


def clean(value: str | None) -> str | None:
    """Treat empty or whitespace-only form fields as missing."""
    if value is None:
        return None
    value = value.strip()
    return value or None


def check_event_date(event_date: date) -> None:
    # One day of slack for time zones.
    if event_date > date.today() + timedelta(days=1):
        raise HTTPException(422, "event_date cannot be in the future")


def get_item_or_404(db: Session, item_id: uuid.UUID) -> Item:
    item = db.get(Item, item_id)
    if item is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Item not found")
    return item


def get_own_item(db: Session, item_id: uuid.UUID, user: Profile) -> Item:
    item = get_item_or_404(db, item_id)
    if item.owner_id != user.id:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Only the poster can do this")
    return item


def real_uploads(uploads: list[UploadFile] | None) -> list[UploadFile]:
    """Browsers may send an empty file field when no file was chosen."""
    return [u for u in (uploads or []) if u is not None and u.filename]


def add_item_images(item: Item, uploads: list[UploadFile]) -> list[str]:
    """Validate, store and embed photos for an item. Returns the stored paths
    so the caller can delete them if the database commit fails."""
    # Validate every file first, so nothing is stored if one is bad.
    return store_item_images(item, [process_upload(u) for u in uploads])


def store_item_images(item: Item, processed: list[ProcessedImage]) -> list[str]:
    """Store already-validated photos, compute their CLIP embeddings and attach them to the item."""
    storage = get_storage()
    start = max((i.position for i in item.images), default=-1) + 1
    paths: list[str] = []
    rows: list[ItemImage] = []
    try:
        for offset, p in enumerate(processed):
            image_id = uuid.uuid4()
            path = f"items/{item.id}/{image_id}.jpg"
            url = storage.save(path, p.data)
            paths.append(path)
            rows.append(
                ItemImage(id=image_id, item_id=item.id, url=url, storage_path=path, position=start + offset)
            )
    except Exception:
        storage.delete(paths)
        raise

    set_image_embeddings(rows, [p.image for p in processed])
    item.images.extend(rows)
    return paths
