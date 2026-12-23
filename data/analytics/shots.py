"""Play-by-play -> shot rows. Coordinates are rotated so the shooter always attacks +x, net at (89, 0)."""
import math

RESULTS = {"goal": "goal", "shot-on-goal": "save", "missed-shot": "miss", "blocked-shot": "block"}
NET_X = 89
REBOUND_SECONDS = 3
RUSH_SECONDS = 4
BLUE_LINE_X = 25


def seconds(clock: str) -> int:
    minutes, secs = clock.split(":")
    return int(minutes) * 60 + int(secs)


def orient(x, y, shooter_is_home: bool, home_defends: str):
    """Rotate rink coordinates so this shooter attacks +x."""
    attacks_positive = shooter_is_home == (home_defends == "left")
    return (x, y) if attacks_positive else (-x, -y)


def geometry(x, y):
    """(feet to the net, degrees off the centre line; over 90 is behind the net)."""
    return math.hypot(NET_X - x, y), math.degrees(math.atan2(abs(y), NET_X - x))


def situation(code: str, shooter_is_home: bool):
    """(strength for the shooter, defending net empty) from the NHL's away-G, away-S, home-S, home-G digits."""
    away_goalie, away_skaters, home_skaters, home_goalie = (int(c) for c in code)
    # A pulled goalie's extra attacker doesn't make a power play.
    away = away_skaters - (away_goalie == 0)
    home = home_skaters - (home_goalie == 0)
    own, other = (home, away) if shooter_is_home else (away, home)
    defending_goalie = away_goalie if shooter_is_home else home_goalie
    if own == other or 0 in (away_skaters, home_skaters):  # the latter is a penalty shot
        strength = "ev"
    else:
        strength = "pp" if own > other else "sh"
    return strength, defending_goalie == 0


def parse_shots(pbp: dict) -> list[dict]:
    """Every attempt outside the shootout, without xg."""
    home, away = pbp["homeTeam"], pbp["awayTeam"]
    abbrevs = {home["id"]: home["abbrev"], away["id"]: away["abbrev"]}
    team_of = {spot["playerId"]: spot["teamId"] for spot in pbp["rosterSpots"]}
    rows = []
    previous = None  # last located play of the period, cleared by stoppages

    for play in sorted(pbp["plays"], key=lambda p: p["sortOrder"]):
        kind = play["typeDescKey"]
        period = play["periodDescriptor"]
        if period["periodType"] == "SO":
            continue
        details = play.get("details", {})
        now = seconds(play["timeInPeriod"])
        if kind in ("stoppage", "period-start", "period-end"):
            previous = None
            continue

        owner = details.get("eventOwnerTeamId")
        result = RESULTS.get(kind)
        if result:
            shooter = details.get("scoringPlayerId") or details.get("shootingPlayerId")
            team = team_of.get(shooter, owner)
            is_home = team == home["id"]
            strength, empty_net = situation(play["situationCode"], is_home)
            x = y = distance = angle = None
            if "xCoord" in details and "yCoord" in details:
                x, y = orient(details["xCoord"], details["yCoord"], is_home, play["homeTeamDefendingSide"])
                distance, angle = geometry(x, y)
            recent = previous if previous and previous["period"] == period["number"] else None
            rows.append({
                "game_id": pbp["id"],
                "event_id": play["eventId"],
                "season_id": pbp["season"],
                "game_date": pbp["gameDate"],
                "team_abbrev": abbrevs[team],
                "opponent_abbrev": abbrevs[away["id"] if is_home else home["id"]],
                "shooter_id": shooter,
                "goalie_id": None if empty_net else details.get("goalieInNetId"),
                "assist1_id": details.get("assist1PlayerId"),
                "assist2_id": details.get("assist2PlayerId"),
                "period": period["number"],
                "time_seconds": now,
                "x": x,
                "y": y,
                "distance": None if distance is None else round(distance, 2),
                "angle": None if angle is None else round(angle, 2),
                "shot_type": details.get("shotType"),
                "result": result,
                "strength": strength,
                "empty_net": empty_net,
                "rebound": bool(
                    recent
                    and recent["result"] in ("save", "miss")
                    and recent["team"] == team
                    and now - recent["time"] <= REBOUND_SECONDS
                ),
                "rush": bool(
                    recent
                    and now - recent["time"] <= RUSH_SECONDS
                    and recent["x"] is not None
                    and (recent["x"] if recent["team_side"] == is_home else -recent["x"]) < BLUE_LINE_X
                ),
                "xg": None,
            })

        if "xCoord" in details and owner is not None:
            # A blocked shot's spot is where it was blocked, so it keeps the shooter's frame.
            side = team_of.get(details.get("shootingPlayerId"), owner) == home["id"] if result else owner == home["id"]
            px, _ = orient(details["xCoord"], details.get("yCoord", 0), side, play["homeTeamDefendingSide"])
            previous = {
                "period": period["number"], "time": now, "x": px, "team_side": side,
                "team": home["id"] if side else away["id"], "result": result,
            }
    return rows


def face_offs(pbp: dict) -> dict:
    """{player_id: (wins, taken)}."""
    counts = {}
    for play in pbp["plays"]:
        if play["typeDescKey"] != "faceoff":
            continue
        details = play["details"]
        for player, won in ((details["winningPlayerId"], 1), (details["losingPlayerId"], 0)):
            wins, taken = counts.get(player, (0, 0))
            counts[player] = (wins + won, taken + 1)
    return counts
