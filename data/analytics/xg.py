"""Expected goals: logistic regression scored in plain Python from committed coefficients."""
import json
import math
from pathlib import Path

from analytics.shots import NET_X

COEFFICIENTS_PATH = Path(__file__).with_name("xg_coefficients.json")
CARD_PATH = Path(__file__).with_name("xg_card.json")

HIGH_DANGER = 0.15
MEDIUM_DANGER = 0.06
DISTANCE_KNOTS = (5, 8, 12, 16, 22, 30, 40, 55, 70)  # feet
TYPE_KNOTS = (10, 20, 40)
POST_Y = 3  # the posts sit 3 ft either side of centre

# Wrist, snap and unlabelled are the baseline: scorers drift between calling a shot wrist or snap.
SHOT_TYPES = {
    "slap": "slap", "backhand": "backhand", "tip-in": "tip", "deflected": "tip",
    "wrap-around": "wrap_around", "bat": "other", "poke": "other", "between-legs": "other", "cradle": "other",
}


def features(shot: dict) -> dict:
    """Model inputs for one unblocked shot. The distance hinges let each curve bend where the data does."""
    feet, x, y = shot["distance"], shot["x"], shot["y"]
    distance, angle = feet / 100, shot["angle"] / 90
    ahead = NET_X - x  # feet in front of the goal line
    values = {
        "distance": distance,
        **{f"d{knot}": max(feet - knot, 0) / 100 for knot in DISTANCE_KNOTS},
        "angle": angle,
        "angle_squared": angle**2,
        "angle_distance": angle * distance,
        "net_angle": math.atan2(2 * POST_Y * ahead, ahead**2 + y**2 - POST_Y**2) if ahead > 0 else 0.0,
        "lateral": abs(y) / 42.5,
        "behind_net": float(x > NET_X),
        "power_play": float(shot["strength"] == "pp"),
        "short_handed": float(shot["strength"] == "sh"),
    }
    if shot["strength"] == "pp":
        values["pp_distance"] = distance
    if shot["rebound"]:
        values.update(rebound=1.0, rebound_distance=distance, rebound_angle=angle)
    if shot["rush"]:
        values.update(rush=1.0, rush_distance=distance)
    kind = SHOT_TYPES.get(shot["shot_type"])
    if kind:
        values[f"type_{kind}"] = 1.0
        values[f"{kind}_distance"] = distance
        for knot in TYPE_KNOTS:
            values[f"{kind}_d{knot}"] = max(feet - knot, 0) / 100
    return values


def probability(model: dict, values: dict) -> float:
    z = model["intercept"] + sum(weight * values.get(name, 0.0) for name, weight in model["weights"].items())
    return 1 / (1 + math.exp(-z))


def scoreable(shot: dict) -> bool:
    return shot["result"] != "block" and shot["distance"] is not None


def score(shot: dict, coefficients: dict) -> float | None:
    """Goal probability; empty nets use their own distance-only model so they don't skew the main one."""
    if not scoreable(shot):
        return None
    model = coefficients["empty_net"] if shot["empty_net"] else coefficients
    return round(probability(model, features(shot)), 4)


def danger(xg: float) -> str:
    if xg >= HIGH_DANGER:
        return "high"
    return "medium" if xg >= MEDIUM_DANGER else "low"


def load_coefficients(path=COEFFICIENTS_PATH) -> dict:
    return json.loads(Path(path).read_text())


def load_card(path=CARD_PATH) -> dict:
    return json.loads(Path(path).read_text())
