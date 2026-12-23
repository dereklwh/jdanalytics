"""Fit the xG model and write xg_coefficients.json and xg_card.json.

pip install -r requirements-train.txt, then from data/:
    python -m analytics.train_xg                        train 2023-26, test 2022-23
    python -m analytics.train_xg --interim 20262027     quick stand-in, no held-out test
"""
import argparse
import json
import sys

import numpy as np
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import log_loss, roc_auc_score

from analytics import xg
from analytics.shots import parse_shots
from scrapers.scrape_games import is_finished, scrape_play_by_play, scrape_schedule

TRAIN_SEASONS = (20232024, 20242025, 20252026)
TEST_SEASON = 20222023
BUCKETS = (0, 0.03, 0.06, 0.10, 0.15, 0.25, 0.40, 1.0)
CALIBRATION_TOLERANCE = (0.015, 0.15)  # allowed gap: absolute, or this share of the predicted rate
FEATURES = [
    ("distance", "How far the shot was from the net."),
    ("angle", "How far off to the side the shooter was, including shots from behind the goal line."),
    ("open net view", "How much of the goal mouth the shooter could see from that spot."),
    ("shot type", "Wrist or snap (counted as one), slap, backhand, tip or deflection, wrap-around, or something unusual."),
    ("strength", "Power play, short-handed or even strength. On the power play, distance is weighed separately."),
    ("rebound", "A shot within 3 seconds of the same team's previous unblocked shot."),
    ("rush", "A shot within 4 seconds of play in the neutral or defensive zone."),
    ("empty net", "Shots at an empty net use their own distance-only estimate and never count for a goalie."),
]


def season_shots(season_id) -> list[dict]:
    games = [g["id"] for g in scrape_schedule(season_id) if is_finished(g)]
    pbps = scrape_play_by_play(games)
    return [shot for pbp in pbps.values() for shot in parse_shots(pbp) if xg.scoreable(shot)]


def fit(rows: list[dict], names: list[str], goals: list[int]) -> dict:
    matrix = np.array([[row.get(name, 0.0) for name in names] for row in rows])
    model = LogisticRegression(C=10, solver="newton-cholesky", max_iter=1000, tol=1e-8).fit(matrix, goals)
    return {
        "intercept": round(float(model.intercept_[0]), 6),
        "weights": {name: round(float(w), 6) for name, w in zip(names, model.coef_[0])},
    }


def fit_models(shots: list[dict]) -> tuple[dict, dict]:
    """(coefficients, distance-only baseline). Empty-net shots get their own model."""
    guarded = [s for s in shots if not s["empty_net"]]
    empty = [s for s in shots if s["empty_net"]]
    rows = [xg.features(s) for s in guarded]
    goals = [s["result"] == "goal" for s in guarded]
    coefficients = fit(rows, sorted({name for row in rows for name in row}), goals)
    distance_only = ["distance"]
    coefficients["empty_net"] = fit(
        [xg.features(s) for s in empty], distance_only, [s["result"] == "goal" for s in empty]
    )
    return coefficients, fit(rows, ["distance"], goals)


def evaluate(coefficients: dict, baseline: dict, shots: list[dict]) -> dict:
    guarded = [s for s in shots if not s["empty_net"]]
    goals = np.array([s["result"] == "goal" for s in guarded])
    rows = [xg.features(s) for s in guarded]
    predicted = np.array([xg.probability(coefficients, row) for row in rows])
    calibration = []
    for low, high in zip(BUCKETS, BUCKETS[1:]):
        inside = (predicted >= low) & (predicted < high)
        if inside.any():
            calibration.append({
                "bucket": f"{low * 100:.0f}-{high * 100:.0f}%",
                "predicted": round(float(predicted[inside].mean()), 4),
                "actual": round(float(goals[inside].mean()), 4),
                "n": int(inside.sum()),
            })
    return {
        "n_test": len(guarded),
        "log_loss": round(float(log_loss(goals, predicted)), 5),
        "baseline_log_loss": round(float(log_loss(goals, [xg.probability(baseline, row) for row in rows])), 5),
        "auc": round(float(roc_auc_score(goals, predicted)), 4),
        "goals_actual": int(goals.sum()),
        "goals_expected": round(float(predicted.sum()), 1),
        "calibration": calibration,
    }


def gate_failures(result: dict) -> list[str]:
    failures = []
    if result["log_loss"] >= result["baseline_log_loss"]:
        failures.append("does not beat the distance-only baseline on log loss")
    absolute, relative = CALIBRATION_TOLERANCE
    for bucket in result["calibration"]:
        if abs(bucket["actual"] - bucket["predicted"]) > max(absolute, relative * bucket["predicted"]):
            failures.append(f"calibration off in {bucket['bucket']}: {bucket}")
    return failures


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--interim", type=int, help="fit on this season only and skip the gate")
    parser.add_argument("--write-anyway", action="store_true", help="write the files even if the gate fails")
    args = parser.parse_args()

    seasons = (args.interim,) if args.interim else TRAIN_SEASONS
    train = [shot for season in seasons for shot in season_shots(season)]
    coefficients, baseline = fit_models(train)
    test = train if args.interim else season_shots(TEST_SEASON)
    result = evaluate(coefficients, baseline, test)

    version = "interim" if args.interim else "xg-2"
    card = {
        "version": version,
        "trained_on": list(seasons),
        "tested_on": args.interim or TEST_SEASON,
        "features": [{"name": name, "plain": plain} for name, plain in FEATURES],
        "n_train": sum(not s["empty_net"] for s in train),
        **result,
        "danger": {"high": xg.HIGH_DANGER, "medium": xg.MEDIUM_DANGER},
        "calibration_tolerance": dict(zip(("points", "share"), CALIBRATION_TOLERANCE)),
    }
    print(json.dumps({k: v for k, v in card.items() if k != "features"}, indent=1))
    failures = [] if args.interim else gate_failures(result)
    if failures:
        print("GATE FAILED:", *failures, sep="\n  ")
        if not args.write_anyway:
            sys.exit(1)
    xg.COEFFICIENTS_PATH.write_text(json.dumps({"version": version, **coefficients}, indent=1) + "\n")
    xg.CARD_PATH.write_text(json.dumps(card, indent=1) + "\n")
    print("Wrote", xg.COEFFICIENTS_PATH.name, "and", xg.CARD_PATH.name)


if __name__ == "__main__":
    main()
