from .cache import current_team, points_pace_change


def test_current_team_keeps_most_recent_of_traded_players_teams():
    assert current_team("COL,CAR,DAL") == "DAL"
    assert current_team("MIN,VAN") == "VAN"
    assert current_team("VAN") == "VAN"
    assert current_team(None) is None


def test_points_pace_change_compares_per_game_rates_and_skips_small_samples():
    assert points_pace_change(29, 62, 82, 138) == 27.0
    assert points_pace_change(20, 10, 80, 60) == -33.3
    assert points_pace_change(28, 10, 30, 1) is None
    assert points_pace_change(28, 10, 15, 12) is None
    assert points_pace_change(9, 20, 82, 100) is None
    assert points_pace_change(20, 20, 5, 4) is None
    assert points_pace_change(20, 5, 40, 0) is None
