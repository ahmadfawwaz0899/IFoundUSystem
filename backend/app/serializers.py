"""Convert database rows into API responses, applying the privacy rules."""

import uuid

from app.models import Claim, Item, Profile
from app.schemas import ClaimOut, ItemImageOut, ItemOut, ProfileOut, UserSummary


def user_summary(p: Profile) -> UserSummary:
    # Never includes phone or email.
    return UserSummary(id=p.id, full_name=p.full_name, avatar_url=p.avatar_url)


def profile_out(p: Profile) -> ProfileOut:
    return ProfileOut(
        id=p.id,
        full_name=p.full_name,
        email=p.email,
        phone_whatsapp=p.phone_whatsapp,
        avatar_url=p.avatar_url,
        created_at=p.created_at,
    )


def item_out(item: Item, me_id: uuid.UUID) -> ItemOut:
    is_mine = item.owner_id == me_id
    return ItemOut(
        id=item.id,
        type=item.type,
        title=item.title,
        category=item.category,
        brand=item.brand,
        model=item.model,
        color=item.color,
        description=item.description,
        location_name=item.location_name,
        latitude=item.latitude,
        longitude=item.longitude,
        event_date=item.event_date,
        verification_question=item.verification_question,
        private_details=item.private_details if is_mine else None,
        status=item.status,
        images=[ItemImageOut(id=i.id, url=i.url) for i in item.images],
        owner=user_summary(item.owner),
        is_mine=is_mine,
        created_at=item.created_at,
        updated_at=item.updated_at,
    )


def claim_out(claim: Claim, me_id: uuid.UUID) -> ClaimOut:
    return ClaimOut(
        id=claim.id,
        item=item_out(claim.item, me_id),
        claimer=user_summary(claim.claimer),
        answer_text=claim.answer_text,
        proof_image_url=claim.proof_image_url,
        status=claim.status,
        is_incoming=claim.item.owner_id == me_id,
        created_at=claim.created_at,
        reviewed_at=claim.reviewed_at,
    )
