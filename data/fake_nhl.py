"""A two-game NHL for the pipeline tests: what api-web.nhle.com would serve, keyed by path."""
import requests

SEASON = 20262027
TEAMS = [f"T{n:02d}" for n in range(32)]
TEAM_ID = {team: n + 1 for n, team in enumerate(TEAMS)}
GAMES = {  # game_id: (date, home, away); home wins 2-1
    2026020001: ("2026-10-07", "T00", "T01"),
    2026020002: ("2026-10-09", "T01", "T00"),
}
# Everyone else plays later, so the schedule names all 32 teams.
LATER = {2026020100 + n: ("2026-10-12", TEAMS[n], TEAMS[n + 1]) for n in range(2, 32, 2)}
SQUAD = 16  # 15 skaters and a goalie per team


def players_of(team):
    return [TEAM_ID[team] * 100 + n for n in range(SQUAD)]


def is_goalie(player_id):
    return player_id % 100 == SQUAD - 1


def team_of(player_id):
    return TEAMS[player_id // 100 - 1]


def not_found():
    response = requests.Response()
    response.status_code = 404
    return requests.HTTPError("404", response=response)


def appearance(game_id, player_id):
    """One game-log entry. The home side's first skater scores twice (one on the power play, one short-handed,
    then one more power-play point as a helper); the away side's first skater scores once."""
    day, home, away = GAMES[game_id]
    team = team_of(player_id)
    at_home, slot = team == home, player_id % 100
    entry = {
        "gameId": game_id, "gameDate": day, "teamAbbrev": team, "opponentAbbrev": away if at_home else home,
        "homeRoadFlag": "H" if at_home else "R", "toi": "60:00" if is_goalie(player_id) else "15:00", "pim": 0,
    }
    if is_goalie(player_id):
        against = 1 if at_home else 2
        return {**entry, "goalsAgainst": against, "shotsAgainst": against + 1, "savePctg": 0.5,
                "decision": "W" if at_home else "L", "shutouts": 0, "gamesStarted": 1}
    goals = {(True, 0): 2, (False, 0): 1}.get((at_home, slot), 0)
    assists = 1 if at_home and slot == 1 else 0
    pp, sh = {(True, 0): (1, 0), (True, 1): (1, 0), (False, 0): (0, 1)}.get((at_home, slot), (0, 0))
    return {**entry, "goals": goals, "assists": assists, "points": goals + assists, "plusMinus": 0,
            "powerPlayGoals": pp if goals else 0, "powerPlayPoints": pp, "shorthandedGoals": sh,
            "shorthandedPoints": sh, "gameWinningGoals": 0, "otGoals": 0, "shots": goals + 1, "shifts": 20}


class FakeNHL:
    def __init__(self, finished):
        self.finished = set(finished)
        self.overrides = {}  # path: function(payload) -> payload, or raising
        self.scratched = set()  # (player_id, game_id): the NHL took the player out of the game
        self.requests = []

    def __call__(self, path):
        self.requests.append(path)
        payload = self.payload(path.split("/"))
        return self.overrides[path](payload) if path in self.overrides else payload

    def played(self, player_id):
        return [
            g for g in sorted(self.finished)
            if team_of(player_id) in GAMES[g][1:] and (player_id, g) not in self.scratched
        ]

    def totals(self, player_id):
        log = [appearance(game_id, player_id) for game_id in self.played(player_id)]
        total = lambda key: sum(entry.get(key, 0) for entry in log)  # noqa: E731
        return len(log), total

    def schedule_game(self, game_id):
        day, home, away = {**GAMES, **LATER}[game_id]
        done = game_id in self.finished
        side = lambda team, score: {"id": TEAM_ID[team], "abbrev": team, **({"score": score} if done else {})}  # noqa: E731
        return {
            "id": game_id, "season": SEASON, "gameType": 2, "gameState": "OFF" if done else "FUT",
            "startTimeUTC": f"{day}T23:00:00Z", "homeTeam": side(home, 2), "awayTeam": side(away, 1),
            **({"gameOutcome": {"lastPeriodType": "REG"}} if done else {}),
        }

    def payload(self, parts):
        kind = parts[0]
        if kind == "schedule":
            return {
                "regularSeasonStartDate": "2026-10-07", "regularSeasonEndDate": "2026-10-13",
                "gameWeek": [
                    {"date": day, "games": [self.schedule_game(g)]} for g, (day, _, _) in {**GAMES, **LATER}.items()
                ],
            }
        if kind == "standings":
            return {"standings": [self.standing(team) for team in TEAMS]}
        if kind == "club-stats":
            return self.club(parts[1])
        if kind == "roster":
            ids = players_of(parts[1])
            return {"forwards": [{"id": i} for i in ids[:-1]], "defensemen": [], "goalies": [{"id": ids[-1]}]}
        if kind == "player" and parts[2] == "landing":
            return self.landing(int(parts[1]))
        if kind == "player":
            return {"gameLog": [appearance(g, int(parts[1])) for g in self.played(int(parts[1]))]}
        if kind == "gamecenter":
            game_id = int(parts[1])
            return self.play_by_play(game_id) if parts[2] == "play-by-play" else self.right_rail()
        if kind == "edge":
            if parts[1] == "skater-detail":
                return {"skatingSpeed": {"speedMax": {"imperial": 22.5}, "burstsOver20": {"value": 10}},
                        "topShotSpeed": {"imperial": 80.0}, "totalDistanceSkated": {"imperial": 5.0}}
            return {"zoneTimeDetails": [{"strengthCode": "all", "offensiveZonePctg": 0.4,
                                         "defensiveZonePctg": 0.35}],
                    "zoneStarts": {"offensiveZoneStartsPctg": 0.3}}
        raise not_found()

    def standing(self, team):
        games = [g for g in self.finished if team in GAMES[g][1:]]
        wins = sum(GAMES[g][1] == team for g in games)
        return {
            "teamAbbrev": {"default": team}, "teamName": {"default": team}, "seasonId": SEASON,
            "gamesPlayed": len(games), "wins": wins,
            "losses": len(games) - wins, "otLosses": 0, "points": 2 * wins,
            "goalFor": sum(2 if GAMES[g][1] == team else 1 for g in games),
            "goalAgainst": sum(1 if GAMES[g][1] == team else 2 for g in games),
            "shootoutWins": 0, "shootoutLosses": 0,
        }

    def club(self, team):
        skaters, goalies = [], []
        for player_id in players_of(team):
            games, total = self.totals(player_id)
            if not games:
                continue
            row = {"playerId": player_id, "firstName": {"default": "P"}, "lastName": {"default": str(player_id)},
                   "gamesPlayed": games, "goals": total("goals"), "assists": total("assists"),
                   "points": total("points"), "headshot": f"{player_id}.png"}
            if is_goalie(player_id):
                against, shots = total("goalsAgainst"), total("shotsAgainst")
                goalies.append({**row, "gamesStarted": games, "wins": 0, "losses": 0, "overtimeLosses": 0,
                                "goalsAgainst": against, "shotsAgainst": shots, "saves": shots - against,
                                "timeOnIce": 3600 * games, "shutouts": 0, "penaltyMinutes": 0})
            else:
                skaters.append({**row, "positionCode": "C", "plusMinus": 0, "penaltyMinutes": 0,
                                "powerPlayGoals": total("powerPlayGoals"), "gameWinningGoals": 0,
                                "shorthandedGoals": total("shorthandedGoals"), "overtimeGoals": 0,
                                "shots": total("shots"), "avgTimeOnIcePerGame": 900.0, "faceoffWinPctg": 0.5})
        if not skaters:
            raise not_found()
        return {"skaters": skaters, "goalies": goalies}

    def landing(self, player_id):
        games, total = self.totals(player_id)
        position = "G" if is_goalie(player_id) else "C"
        line = {"gamesPlayed": games, "goals": total("goals"), "assists": total("assists"), "points": total("points")}
        return {
            "playerId": player_id, "firstName": {"default": "P"}, "lastName": {"default": str(player_id)},
            "position": position, "shootsCatches": "L", "birthDate": "2000-01-01",
            "seasonTotals": [{"season": SEASON, "leagueAbbrev": "NHL", "gameTypeId": 2,
                              "teamName": {"default": team_of(player_id)}, **line}] if games else [],
            **({"careerTotals": {"regularSeason": line}} if games else {}),
        }

    def play_by_play(self, game_id):
        day, home, away = GAMES[game_id]
        a, b = players_of(home), players_of(away)

        def play(number, kind, team, **details):
            return {
                "eventId": number, "sortOrder": number, "typeDescKey": kind, "timeInPeriod": f"{number:02d}:00",
                "periodDescriptor": {"number": 1, "periodType": "REG"}, "situationCode": "1551",
                "homeTeamDefendingSide": "left",
                "details": {"eventOwnerTeamId": TEAM_ID[team], "xCoord": 70 if team == home else -70,
                            "yCoord": 5, "shotType": "wrist", **details},
            }

        return {
            "id": game_id, "season": SEASON, "gameDate": day, "gameState": "OFF",
            "homeTeam": {"id": TEAM_ID[home], "abbrev": home}, "awayTeam": {"id": TEAM_ID[away], "abbrev": away},
            "rosterSpots": [
                {"playerId": i, "teamId": TEAM_ID[team_of(i)], "positionCode": "G" if is_goalie(i) else "C"}
                for i in a + b if (i, game_id) not in self.scratched
            ],
            "plays": [
                play(1, "faceoff", home, winningPlayerId=a[0], losingPlayerId=b[0]),
                play(2, "goal", home, scoringPlayerId=a[0], assist1PlayerId=a[1], goalieInNetId=b[-1]),
                play(3, "goal", home, scoringPlayerId=a[0], goalieInNetId=b[-1]),
                play(4, "shot-on-goal", home, shootingPlayerId=a[2], goalieInNetId=b[-1]),
                play(5, "goal", away, scoringPlayerId=b[0], goalieInNetId=a[-1]),
                play(6, "shot-on-goal", away, shootingPlayerId=b[2], goalieInNetId=a[-1]),
            ],
        }

    def right_rail(self):
        rows = {"sog": (2, 3), "hits": (0, 0), "blockedShots": (0, 0), "giveaways": (0, 0), "takeaways": (0, 0),
                "pim": (0, 0), "faceoffWins": ("0/1", "1/1"), "powerPlay": ("0/1", "1/2")}
        return {"teamGameStats": [{"category": k, "awayValue": v[0], "homeValue": v[1]} for k, v in rows.items()]}
