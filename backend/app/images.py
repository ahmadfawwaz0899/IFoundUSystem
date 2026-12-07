"""Validate and normalise uploaded photos before storing and matching them."""

import io
from dataclasses import dataclass

from fastapi import HTTPException, UploadFile, status
from PIL import Image, ImageOps, UnidentifiedImageError

from app.config import get_settings

ALLOWED_FORMATS = {"JPEG", "PNG", "WEBP", "MPO"}  # MPO = multi-picture JPEG from some phones
MAX_SIDE = 1280
JPEG_QUALITY = 85


@dataclass
class ProcessedImage:
    data: bytes  # JPEG bytes to store
    image: Image.Image  # RGB image for the AI model


def process_upload(upload: UploadFile) -> ProcessedImage:
    """Check size and type, fix phone rotation, shrink, and convert to JPEG.

    The file content is checked with Pillow; the browser's content-type is not trusted.
    """
    max_bytes = get_settings().max_upload_mb * 1024 * 1024
    data = upload.file.read(max_bytes + 1)
    if len(data) > max_bytes:
        raise HTTPException(
            status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            f"Each image must be {get_settings().max_upload_mb} MB or smaller",
        )
    return process_bytes(data)


def process_bytes(data: bytes) -> ProcessedImage:
    try:
        img = Image.open(io.BytesIO(data))
        img.load()
    except (UnidentifiedImageError, OSError, Image.DecompressionBombError):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "File is not a valid image")

    if img.format not in ALLOWED_FORMATS:
        raise HTTPException(
            status.HTTP_400_BAD_REQUEST, "Only JPG, PNG and WEBP images are supported"
        )

    img = ImageOps.exif_transpose(img).convert("RGB")
    img.thumbnail((MAX_SIDE, MAX_SIDE))

    buf = io.BytesIO()
    img.save(buf, format="JPEG", quality=JPEG_QUALITY)
    return ProcessedImage(data=buf.getvalue(), image=img)
