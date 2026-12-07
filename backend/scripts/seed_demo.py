"""Post every item in your photo dataset as a FOUND item, ready for a live demo.

Each dataset folder becomes one found post (up to 5 photos), owned by an account
you choose. The photos get CLIP embeddings exactly as if they were uploaded in the app.

For the demo, log in with a DIFFERENT account and scan: the app never matches
your own posts.

Usage (from the backend folder, virtual environment active, .env filled in):

    python scripts/seed_demo.py --dataset ..\\..\\IFoundU-dataset --owner-email demo.finder@example.com
    python scripts/seed_demo.py --dataset ..\\..\\IFoundU-dataset --owner-email demo.finder@example.com --reset
    python scripts/seed_demo.py --owner-email demo.finder@example.com --remove

--owner-email must belong to an account that has already signed up in the app.
--reset   removes this script's earlier demo posts first, then posts again.
--remove  only removes this script's demo posts.
"""

import argparse
import sys
import uuid
from datetime import date
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
sys.path.insert(0, str(Path(__file__).resolve().parent))

from sqlalchemy import func, select  # noqa: E402

from app.config import get_settings  # noqa: E402
from app.db import SessionLocal  # noqa: E402
from app.images import process_bytes  # noqa: E402
from app.ml import embeddings  # noqa: E402
from app.ml.matcher import refresh_text_embeddings  # noqa: E402
from app.models import Item, Profile  # noqa: E402
from app.routers.common import store_item_images  # noqa: E402
from app.schemas import Category  # noqa: E402
from app.storage import get_storage  # noqa: E402
from evaluate import load_dataset  # noqa: E402

DEMO_MARK = "[demo] posted by scripts/seed_demo.py"
CATEGORIES = {c.value for c in Category}


def title_from_folder(folder: str) -> str:
    return folder.replace("_", " ").replace("-", " ").strip().capitalize()[:100]


def remove_demo_items(db, owner: Profile) -> int:
    items = db.scalars(select(Item).where(Item.owner_id == owner.id, Item.private_details == DEMO_MARK)).all()
    paths = [i.storage_path for it in items for i in it.images]
    for it in items:
        db.delete(it)
    db.commit()
    get_storage().delete(paths)
    return len(items)


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--dataset", type=Path)
    ap.add_argument("--owner-email", required=True)
    ap.add_argument("--location", default="Faculty building, level 1")
    ap.add_argument("--reset", action="store_true")
    ap.add_argument("--remove", action="store_true")
    args = ap.parse_args()

    if not args.remove and not args.dataset:
        sys.exit("--dataset is required (unless --remove)")
    if not args.remove and not embeddings.is_available():
        sys.exit("AI models not installed, so photos would get no embeddings. Run: pip install -r requirements-ml.txt")

    db = SessionLocal()
    owner = db.scalar(select(Profile).where(func.lower(Profile.email) == args.owner_email.lower()))
    if owner is None:
        sys.exit(f"No account with email {args.owner_email}. Sign up with it in the app first, then run this again.")

    if args.reset or args.remove:
        print(f"Removed {remove_demo_items(db, owner)} earlier demo post(s).")
        if args.remove:
            return

    root = args.dataset.resolve()
    print(f"Loading dataset from {root}")
    items = load_dataset(root)
    if not items:
        sys.exit("No usable items found (each folder needs at least 2 photos).")

    existing = set(
        db.scalars(select(Item.title).where(Item.owner_id == owner.id, Item.private_details == DEMO_MARK)).all()
    )
    max_images = get_settings().max_images_per_item
    posted = 0
    for it in items:
        title = title_from_folder(it.folder)
        if title in existing:
            print(f"  [skip] {title}: already posted (use --reset to post again)")
            continue
        category = it.category if it.category in CATEGORIES else "other"
        photos = (it.owner_imgs + it.finder_imgs)[:max_images]
        item = Item(
            id=uuid.uuid4(),
            owner_id=owner.id,
            type="found",
            title=title,
            category=category,
            description=it.finder_desc or it.owner_desc or f"Found {title.lower()}",
            location_name=args.location,
            event_date=date.today(),
            verification_question="Describe a unique mark on this item.",
            private_details=DEMO_MARK,
            status="open",
        )
        db.add(item)
        paths = store_item_images(item, [process_bytes(p.read_bytes()) for p in photos])
        refresh_text_embeddings(item)
        try:
            db.commit()
        except Exception:
            db.rollback()
            get_storage().delete(paths)
            raise
        posted += 1
        print(f"  posted: {title} ({category}, {len(photos)} photos)")

    print(f"\nDone: {posted} found item(s) posted as {owner.full_name or owner.email}.")
    print("For the demo, log in with a different account and scan.")


if __name__ == "__main__":
    main()
