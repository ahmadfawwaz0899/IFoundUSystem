"""Match score: combine several similarity signals into one 0-100 percentage.

score = weighted average of the signals that are available:
    image 45%, text 25%, category 10%, location 10%, time 10%

A signal is skipped (None) when it cannot be computed, for example the scan
page has no date or location. The remaining weights are re-scaled to 100%.

The calibration ranges turn raw cosine similarities into 0-100. They are
starting values: tune them on your own test photos (scripts/evaluate.py).
"""

import math
import re
from collections.abc import Sequence
from datetime import date

import numpy as np

WEIGHTS = {"image": 0.45, "text": 0.25, "category": 0.10, "location": 0.10, "time": 0.10}

MIN_SCORE = 60.0  # matches below this are not returned
STRONG_SCORE = 80.0  # "strong" label at or above this

# (cosine value that maps to 0%, cosine value that maps to 100%)
IMAGE_IMAGE_RANGE = (0.50, 0.95)  # CLIP photo vs photo
TEXT_IMAGE_RANGE = (0.15, 0.35)  # CLIP description vs photo (cross-modal scores are lower)
TEXT_TEXT_RANGE = (0.20, 0.90)  # MiniLM description vs description

LOCATION_FULL_KM = 0.1  # within 100 m = 100%
LOCATION_ZERO_KM = 2.0  # 2 km or more = 0% (IIUM Gombak is about 1.7 km across)
TIME_ZERO_DAYS = 60  # found 60+ days after it was lost = 0%


def calibrate(cosine: float, value_range: tuple[float, float]) -> float:
    lo, hi = value_range
    return float(np.clip((cosine - lo) / (hi - lo), 0.0, 1.0) * 100.0)


def best_cosine(queries: Sequence[np.ndarray], candidates: Sequence[np.ndarray]) -> float | None:
    """Highest cosine similarity between any query vector and any candidate vector."""
    if len(queries) == 0 or len(candidates) == 0:
        return None
    q = np.vstack([np.asarray(v, dtype=np.float32) for v in queries])
    c = np.vstack([np.asarray(v, dtype=np.float32) for v in candidates])
    return float((q @ c.T).max())


def category_score(query_category: str | None, candidate_category: str | None) -> float | None:
    if not query_category or not candidate_category:
        return None
    return 100.0 if query_category == candidate_category else 0.0


def haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    r = 6371.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp, dl = math.radians(lat2 - lat1), math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * r * math.asin(math.sqrt(a))


def _words(text: str) -> set[str]:
    return {w for w in re.findall(r"[a-z0-9]+", text.lower()) if len(w) >= 3}


def location_score(
    lat1: float | None,
    lon1: float | None,
    name1: str | None,
    lat2: float | None,
    lon2: float | None,
    name2: str | None,
) -> float | None:
    """Distance-based if both have GPS coordinates, otherwise shared words in the place names."""
    if None not in (lat1, lon1, lat2, lon2):
        km = haversine_km(lat1, lon1, lat2, lon2)
        if km <= LOCATION_FULL_KM:
            return 100.0
        if km >= LOCATION_ZERO_KM:
            return 0.0
        return 100.0 * (LOCATION_ZERO_KM - km) / (LOCATION_ZERO_KM - LOCATION_FULL_KM)
    if name1 and name2:
        a, b = _words(name1), _words(name2)
        if not a or not b:
            return None
        return 100.0 * len(a & b) / len(a | b)
    return None


def time_score(lost_date: date | None, found_date: date | None) -> float | None:
    """An item cannot be found before it was lost (1 day of slack for time zones).
    The sooner it was found after being lost, the higher the score."""
    if lost_date is None or found_date is None:
        return None
    days = (found_date - lost_date).days
    if days < -1:
        return 0.0
    days = max(days, 0)
    return max(0.0, 100.0 * (1 - days / TIME_ZERO_DAYS))


def combine(components: dict[str, float | None]) -> float | None:
    """Weighted average of available signals. Returns None if neither image nor
    text similarity is available (category/location/time alone are not enough)."""
    if components.get("image") is None and components.get("text") is None:
        return None
    available = {k: v for k, v in components.items() if v is not None}
    total_weight = sum(WEIGHTS[k] for k in available)
    score = sum(WEIGHTS[k] * v for k, v in available.items()) / total_weight
    return round(score, 1)


def label_for(score: float) -> str:
    if score >= STRONG_SCORE:
        return "strong"
    return "possible" if score >= MIN_SCORE else "none"  # "none" only appears in show_all mode
