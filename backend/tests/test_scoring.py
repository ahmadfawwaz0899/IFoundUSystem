from datetime import date

import numpy as np

from app.ml import scoring


def unit(v):
    v = np.asarray(v, dtype=np.float32)
    return v / np.linalg.norm(v)


def test_calibrate_clips_to_0_100():
    assert scoring.calibrate(0.0, (0.5, 0.95)) == 0.0
    assert scoring.calibrate(1.0, (0.5, 0.95)) == 100.0
    assert abs(scoring.calibrate(0.725, (0.5, 0.95)) - 50.0) < 1e-6


def test_best_cosine_takes_highest_pair():
    q = [unit([1, 0, 0])]
    c = [unit([0, 1, 0]), unit([1, 0.1, 0])]
    assert scoring.best_cosine(q, c) > 0.99
    assert scoring.best_cosine([], c) is None


def test_time_score():
    lost = date(2026, 12, 1)
    assert scoring.time_score(lost, date(2026, 12, 1)) == 100.0
    assert scoring.time_score(lost, date(2026, 11, 20)) == 0.0  # found before it was lost
    assert scoring.time_score(lost, date(2026, 11, 30)) == 100.0  # 1 day slack
    assert scoring.time_score(lost, date(2027, 3, 1)) == 0.0
    assert scoring.time_score(None, lost) is None


def test_location_score_by_distance_and_name():
    assert scoring.location_score(3.12, 101.65, None, 3.12, 101.65, None) == 100.0
    assert scoring.location_score(3.12, 101.65, None, 5.0, 100.0, None) == 0.0
    assert scoring.location_score(None, None, "Library level 2", None, None, "library printers") > 0
    assert scoring.location_score(None, None, None, None, None, "x") is None


def test_location_score_separates_places_on_campus():
    kict, kict_cafe, library = (3.254, 101.72958), (3.25384, 101.72899), (3.25129, 101.73642)
    assert scoring.location_score(*kict, None, *kict_cafe, None) == 100.0  # about 70 m
    assert 55 < scoring.location_score(*kict, None, *library, None) < 70  # about 820 m


def test_combine_reweights_missing_signals():
    # Only image available: score equals the image score.
    assert scoring.combine({"image": 90.0, "text": None, "category": None, "location": None, "time": None}) == 90.0
    # Image 100 and category 0: (0.45*100 + 0.10*0) / 0.55
    assert scoring.combine({"image": 100.0, "category": 0.0}) == round(45 / 0.55, 1)
    # Category alone is not enough to call it a match.
    assert scoring.combine({"image": None, "text": None, "category": 100.0}) is None


def test_label():
    assert scoring.label_for(80.0) == "strong"
    assert scoring.label_for(79.9) == "possible"
    assert scoring.label_for(59.9) == "none"
