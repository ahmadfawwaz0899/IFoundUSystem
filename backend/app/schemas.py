"""API request and response shapes. These follow docs/FRONTEND_AGENT_BRIEF.md Section 9 exactly."""

import uuid
from datetime import date, datetime
from enum import Enum
from typing import Generic, Literal, TypeVar

from pydantic import BaseModel, Field

T = TypeVar("T")

ItemType = Literal["lost", "found"]
ItemStatus = Literal["open", "claimed", "resolved"]
ClaimStatus = Literal["pending", "approved", "rejected"]


class Category(str, Enum):
    phone = "phone"
    wallet = "wallet"
    keys = "keys"
    bag = "bag"
    id_card = "id_card"
    electronics = "electronics"
    bottle = "bottle"
    clothing = "clothing"
    jewelry = "jewelry"
    documents = "documents"
    other = "other"


# ---------- Users ----------


class UserSummary(BaseModel):
    id: uuid.UUID
    full_name: str
    avatar_url: str | None


class ProfileOut(BaseModel):
    id: uuid.UUID
    full_name: str
    email: str
    phone_whatsapp: str
    avatar_url: str | None
    created_at: datetime


class ProfileUpdate(BaseModel):
    full_name: str | None = Field(None, min_length=1, max_length=100)
    phone_whatsapp: str | None = Field(None, max_length=30)


# ---------- Items ----------


class ItemImageOut(BaseModel):
    id: uuid.UUID
    url: str


class ItemOut(BaseModel):
    id: uuid.UUID
    type: ItemType
    title: str
    category: str
    brand: str | None
    model: str | None
    color: str | None
    description: str
    location_name: str
    latitude: float | None
    longitude: float | None
    event_date: date
    verification_question: str | None
    private_details: str | None = None  # only filled in when is_mine is true
    status: ItemStatus
    images: list[ItemImageOut]
    owner: UserSummary
    is_mine: bool
    created_at: datetime
    updated_at: datetime


class ItemUpdate(BaseModel):
    title: str | None = Field(None, min_length=1, max_length=100)
    category: Category | None = None
    brand: str | None = Field(None, max_length=100)
    model: str | None = Field(None, max_length=100)
    color: str | None = Field(None, max_length=50)
    description: str | None = Field(None, min_length=1, max_length=1000)
    location_name: str | None = Field(None, min_length=1, max_length=200)
    latitude: float | None = Field(None, ge=-90, le=90)
    longitude: float | None = Field(None, ge=-180, le=180)
    event_date: date | None = None
    verification_question: str | None = Field(None, max_length=300)
    private_details: str | None = Field(None, max_length=1000)
    status: Literal["open", "resolved"] | None = None


class Paginated(BaseModel, Generic[T]):
    items: list[T]
    total: int
    page: int
    page_size: int


# ---------- Matching ----------


class MatchBreakdown(BaseModel):
    # null when that signal could not be computed (e.g. the scan page has no date or location)
    image: float | None
    text: float | None
    category: float | None
    location: float | None
    time: float | None


class MatchOut(BaseModel):
    item: ItemOut
    score: float
    label: Literal["strong", "possible", "none"]  # "none" = below 60%, only returned with show_all
    breakdown: MatchBreakdown


# ---------- Claims ----------


class ClaimOut(BaseModel):
    id: uuid.UUID
    item: ItemOut
    claimer: UserSummary
    answer_text: str
    proof_image_url: str | None
    status: ClaimStatus
    is_incoming: bool
    created_at: datetime
    reviewed_at: datetime | None


class ClaimReview(BaseModel):
    status: Literal["approved", "rejected"]


class ContactOut(BaseModel):
    full_name: str
    email: str
    phone_whatsapp: str
