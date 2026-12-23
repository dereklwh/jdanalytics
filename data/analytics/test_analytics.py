import pytest

from analytics import metrics, xg
from analytics.shots import parse_shots


def play(sort, kind, clock, x, y, owner, side="left", situation="1551", **details):
    return {
        "eventId": sort, "sortOrder": sort, "typeDescKey": kind, "timeInPeriod": clock,
        "periodDescriptor": {"number": 1, "periodType": "REG"}, "homeTeamDefendingSide": side,
        "situationCode": situation,
        "details": {"xCoord": x, "yCoord": y, "eventOwnerTeamId": owner, **details},
    }


def test_shots_are_rotated_so_the_shooter_attacks_positive_x():
    pbp = {
        "id": 2026020001, "season": 20262027, "gameDate": "2026-10-07",
        "homeTeam": {"id": 1, "abbrev": "EDM"}, "awayTeam": {"id": 2, "abbrev": "CGY"},
        "rosterSpots": [{"playerId": 10, "teamId": 1}, {"playerId": 20, "teamId": 2}],
        "plays": [
            # The home team defends the left net, so the away team shoots toward negative x.
            play(1, "shot-on-goal", "01:00", -80, 6, 2, shootingPlayerId=20, goalieInNetId=30, shotType="wrist"),
            play(2, "goal", "01:02", -86, -2, 2, scoringPlayerId=20, goalieInNetId=30, shotType="snap"),
            play(3, "blocked-shot", "05:00", 60, 10, 1, shootingPlayerId=10),
            play(4, "goal", "19:00", -40, 0, 1, situation="0651", scoringPlayerId=10, shotType="wrist"),
        ],
    }

    first, rebound, blocked, empty = parse_shots(pbp)

    assert (first["x"], first["y"], first["team_abbrev"], first["distance"]) == (80, -6, "CGY", 10.82)
    assert (rebound["x"], rebound["y"], rebound["rebound"], rebound["result"]) == (86, 2, True, "goal")
    assert (blocked["x"], blocked["result"], blocked["strength"]) == (60, "block", "ev")
    # Away net empty (first digit 0): no goalie, and the extra attacker isn't a power play.
    assert (empty["empty_net"], empty["goalie_id"], empty["strength"], empty["x"]) == (True, None, "ev", -40)


def test_xg_scoring_matches_fixed_values():
    coefficients = {
        "intercept": -1.0, "weights": {"distance": -3.0, "rebound": 0.5, "pp_distance": 1.0},
        "empty_net": {"intercept": 1.0, "weights": {"distance": -1.0}},
    }
    shot = {
        "result": "save", "distance": 20.0, "angle": 30.0, "x": 70, "y": 6, "shot_type": "wrist",
        "strength": "pp", "rebound": True, "rush": False, "empty_net": False,
    }

    assert xg.score(shot, coefficients) == 0.2891
    assert xg.score({**shot, "empty_net": True}, coefficients) == 0.69
    assert xg.score({**shot, "result": "block"}, coefficients) is None


def test_committed_model_reads_snap_as_wrist_and_weighs_power_play_distance():
    model = xg.load_coefficients()
    wrist = {
        "result": "save", "distance": 14.0, "angle": 20.0, "x": 75.84, "y": 4.79, "shot_type": "wrist",
        "strength": "ev", "rebound": False, "rush": False, "empty_net": False,
    }

    assert xg.score(wrist, model) == 0.1782
    assert xg.score({**wrist, "shot_type": "snap"}, model) == 0.1782
    assert xg.score({**wrist, "strength": "pp"}, model) == 0.2038
    assert xg.score({**wrist, "empty_net": True}, model) == 0.7943

    for changes, expected in (
        ({"distance": 80.0, "x": 13.82, "y": -27.36, "shot_type": "slap", "strength": "sh"}, 0.011),
        ({"distance": 15.0, "angle": 30.0, "x": 76.01, "y": 7.5, "shot_type": "tip-in", "rush": True}, 0.0442),
        ({"distance": 25.0, "angle": 40.0, "x": 69.85, "y": 16.07, "rebound": True}, 0.093),
        ({"distance": 10.0, "angle": 120.0, "x": 94.0, "y": -8.66, "shot_type": "backhand"}, 0.0221),
    ):
        assert xg.score({**wrist, **changes}, model) == expected
    assert [xg.danger(v) for v in (0.15, 0.1499, 0.06, 0.0599)] == ["high", "medium", "medium", "low"]


def test_gate_rejects_a_model_that_misses_either_rule():
    train_xg = pytest.importorskip("analytics.train_xg", reason="needs requirements-train.txt")
    band = {"bucket": "25-40%", "predicted": 0.30, "actual": 0.26, "n": 100}
    passing = {"log_loss": 0.22, "baseline_log_loss": 0.23, "calibration": [band]}

    assert train_xg.gate_failures(passing) == []
    assert len(train_xg.gate_failures({**passing, "log_loss": 0.23})) == 1
    assert len(train_xg.gate_failures({**passing, "calibration": [{**band, "actual": 0.25}]})) == 1


def test_percentiles_need_a_qualified_sample_and_flip_when_lower_is_better():
    def row(qualified, value, group="F"):
        return {"position_group": group, "qualified": qualified, "values": {"goals_60": value, "dz_time": value}}

    rows = [row(True, 1.0), row(True, 2.0), row(True, 3.0), row(False, 9.0), row(True, 5.0, group="D")]
    metrics.add_percentiles(rows)

    assert rows[2]["percentiles"] == {"goals_60": 100, "dz_time": 0}
    assert rows[1]["percentiles"] == {"goals_60": 50, "dz_time": 50}
    assert rows[3]["percentiles"] == {"goals_60": None, "dz_time": None}
    assert rows[4]["percentiles"] == {"goals_60": None, "dz_time": None}  # nobody to compare with
