from .cache import current_team


def test_current_team_keeps_most_recent_of_traded_players_teams():
    assert current_team("COL,CAR,DAL") == "DAL"
    assert current_team("MIN,VAN") == "VAN"
    assert current_team("VAN") == "VAN"
    assert current_team(None) is None
