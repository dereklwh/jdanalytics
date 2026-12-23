"""Fixed values for the parsing and metric rules. None of them depend on the xG model."""
from analytics import metrics
from analytics.shots import parse_shots


def play(sort, kind, clock, x, y, owner, side="left", situation="1551", **details):
    return {
        "eventId": sort, "sortOrder": sort, "typeDescKey": kind, "timeInPeriod": clock,
        "periodDescriptor": {"number": 1, "periodType": "REG"}, "homeTeamDefendingSide": side,
        "situationCode": situation,
        "details": {"xCoord": x, "yCoord": y, "eventOwnerTeamId": owner, **details},
    }


def test_strength_rebound_rush_empty_net_and_shootout():
    def shot(sort, clock, owner, x, kind="shot-on-goal", situation="1551", **details):
        who = {"goal": "scoringPlayerId"}.get(kind, "shootingPlayerId")
        shooter, goalie = (10, 30) if owner == 1 else (20, 31)
        return play(sort, kind, clock, x, 0, owner, situation=situation,
                    **{who: shooter, "goalieInNetId": goalie, **details})

    hit = {"typeDescKey": "hit"}
    shootout = {"periodDescriptor": {"number": 5, "periodType": "SO"}}
    pbp = {
        "id": 2026020001, "season": 20262027, "gameDate": "2026-10-07",
        "homeTeam": {"id": 1, "abbrev": "EDM"}, "awayTeam": {"id": 2, "abbrev": "CGY"},
        "rosterSpots": [{"playerId": 10, "teamId": 1}, {"playerId": 20, "teamId": 2}],
        "plays": [  # home attacks +x; "1451" is four away skaters against five
            shot(1, "01:00", 2, -80, situation="1451"),
            shot(2, "01:02", 1, 80, situation="1451"),
            shot(3, "01:04", 1, 85, "goal", situation="1451"),
            {**shot(4, "05:00", 1, -70), **hit},
            shot(5, "05:09", 1, 80),
            {**shot(6, "08:00", 1, -70), **hit},
            shot(7, "08:03", 1, 60, "missed-shot"),
            shot(8, "19:00", 1, -40, "goal", situation="0651"),
            {**shot(9, "00:00", 2, -80, "goal"), **shootout},
        ],
    }

    rows = [(r["event_id"], r["strength"], r["rebound"], r["rush"], r["goalie_id"]) for r in parse_shots(pbp)]

    assert rows == [
        (1, "sh", False, False, 31),
        (2, "pp", False, True, 30),  # two seconds after the other side's shot: a rush, not a rebound
        (3, "pp", True, False, 30),
        (5, "ev", False, False, 30),  # nine seconds after the hit: too late to be a rush
        (7, "ev", False, True, 30),
        (8, "ev", False, False, None),  # empty net: nobody is credited, whatever the feed says
    ]


def test_skaters_need_games_and_ice_time_to_qualify():
    def games(player_id, count, seconds, goals=0, xg=0.0):
        return [{
            "player_id": player_id, "game_id": n, "game_date": "2026-10-07", "role": "skater",
            "team_abbrev": "EDM", "toi_seconds": seconds, "goals": goals, "assists": 0, "points": goals,
            "primary_assists": 0, "xg": xg, "shots": 0, "attempts": 0, "hd_chances": 0,
            "shots_faced": None, "goals_against": None,
        } for n in range(count)]

    rows = games(1, 10, 600, goals=1, xg=0.25) + games(2, 10, 599) + games(3, 9, 1200)

    ranked = metrics.player_metrics(20262027, rows, [], {}, {}, {})

    assert [r["qualified"] for r in ranked] == [True, False, False]
    assert ranked[0]["values"]["gax"] == 7.5  # ten goals on 2.5 expected: finishing above the chances


def test_team_goals_saved_ignores_the_empty_net():
    def shot(xg, result, empty_net=False):
        return {"team_abbrev": "CGY", "opponent_abbrev": "EDM", "xg": xg, "result": result,
                "empty_net": empty_net}

    shots = [shot(0.2, "save"), shot(0.3, "goal"), shot(0.9, "goal", empty_net=True)]
    standings = [{"team_abbrev": "EDM", "games_played": 1, "points": 0, "goals_for": 0, "goals_against": 2}]

    edm, = metrics.team_metrics(20262027, [], shots, standings)

    assert edm["values"]["gsax"] == -0.5  # one goal on 0.5 expected with a goalie in
