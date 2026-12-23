"""Display metadata for every metric id, in display order."""


def _meta(id, label, group, description, format, lower_is_better=False, neutral=False):
    return {
        "id": id, "label": label, "group": group, "description": description,
        "format": format, "lower_is_better": lower_is_better, "neutral": neutral,
    }


SKATER = [
    _meta("points_60", "Points per 60", "Scoring", "Goals plus assists for every 60 minutes on the ice.", "dec2"),
    _meta("goals_60", "Goals per 60", "Scoring", "Goals for every 60 minutes on the ice.", "dec2"),
    _meta("primary_points_60", "Primary points per 60", "Scoring", "Goals and first assists for every 60 minutes, the points most directly tied to a goal.", "dec2"),
    _meta("assists_60", "Assists per 60", "Scoring", "Assists for every 60 minutes on the ice.", "dec2"),
    _meta("pp_points_gp", "Power-play points per game", "Scoring", "Points scored while the other team is short a player, per game.", "dec2"),
    _meta("xg_60", "Expected goals per 60", "Shooting", "How many goals a typical player would score from the same chances, per 60 minutes.", "dec2"),
    _meta("gax", "Goals above expected", "Shooting", "Goals scored beyond what a typical player would score from the same chances.", "signed1"),
    _meta("shots_60", "Shots on goal per 60", "Shooting", "Shots that reach the net for every 60 minutes.", "dec1"),
    _meta("attempts_60", "Shot attempts per 60", "Shooting", "Every shot tried, including misses and blocks, per 60 minutes.", "dec1"),
    _meta("hd_60", "High-danger attempts per 60", "Shooting", "Attempts from the spots most likely to score, per 60 minutes.", "dec2"),
    _meta("xg_per_shot", "Chance quality per shot", "Shooting", "The average chance of scoring on each unblocked attempt. Higher means better looks.", "dec2"),
    _meta("max_speed", "Top skating speed", "Skating", "Fastest speed reached in a game this season.", "mph"),
    _meta("bursts_60", "Speed bursts per 60", "Skating", "Times skating 20 mph or faster, per 60 minutes.", "dec1"),
    _meta("top_shot_speed", "Hardest shot", "Skating", "Fastest shot recorded this season.", "mph"),
    _meta("distance_60", "Miles skated per 60", "Skating", "Distance covered for every 60 minutes on the ice.", "dec1"),
    _meta("oz_time", "Offensive zone time", "Zone play", "Share of ice time spent in the other team's end.", "pct1"),
    _meta("dz_time", "Defensive zone time", "Zone play", "Share of ice time spent in the team's own end. Lower is better.", "pct1", lower_is_better=True),
    _meta("oz_starts", "Offensive zone starts", "Zone play", "Share of shifts that begin in the other team's end. This shows usage, not skill.", "pct1", neutral=True),
]

GOALIE = [
    _meta("gsax", "Goals saved above expected", "Goaltending", "Goals prevented compared with a typical goalie facing the same shots.", "signed1"),
    _meta("gsax_60", "Goals saved above expected per 60", "Goaltending", "Goals prevented compared with a typical goalie, per 60 minutes.", "dec2"),
    _meta("save_pct", "Save percentage", "Goaltending", "Share of shots on goal that were stopped.", "sv3"),
    _meta("hd_save_pct", "High-danger save percentage", "Goaltending", "Share of the most dangerous shots that were stopped.", "sv3"),
    _meta("md_save_pct", "Medium-danger save percentage", "Goaltending", "Share of medium-danger shots that were stopped.", "sv3"),
    _meta("ld_save_pct", "Low-danger save percentage", "Goaltending", "Share of low-danger shots that were stopped.", "sv3"),
    _meta("quality_start_pct", "Quality starts", "Goaltending", "Share of starts where the goalie gave the team a good chance to win.", "pct1"),
    _meta("shots_faced_60", "Shots faced per 60", "Workload", "Shots on goal faced for every 60 minutes.", "dec1", neutral=True),
    _meta("xga_60", "Expected goals against per 60", "Workload", "How many goals a typical goalie would allow on the same shots, per 60 minutes.", "dec2", neutral=True),
]

TEAM = [
    _meta("points_pct", "Points percentage", "Results", "Share of available standings points earned.", "pct1"),
    _meta("xgf_pct", "Expected goal share", "Chances", "Share of all scoring chances, weighted by quality, that belong to this team.", "pct1"),
    _meta("xgf_gp", "Expected goals for per game", "Chances", "How many goals a typical team would score from the chances this team creates.", "dec2"),
    _meta("xga_gp", "Expected goals against per game", "Chances", "How many goals a typical team would score from the chances this team allows.", "dec2", lower_is_better=True),
    _meta("gf_gp", "Goals for per game", "Results", "Goals scored per game.", "dec2"),
    _meta("ga_gp", "Goals against per game", "Results", "Goals allowed per game.", "dec2", lower_is_better=True),
    _meta("hd_share", "High-danger share", "Chances", "Share of the most dangerous attempts that belong to this team.", "pct1"),
    _meta("gax", "Goals above expected", "Finishing and goaltending", "Goals scored beyond what the chances suggest.", "signed1"),
    _meta("gsax", "Goals saved above expected", "Finishing and goaltending", "Goals the goalies prevented compared with typical goaltending.", "signed1"),
    _meta("pp_pct", "Power play", "Special teams", "Share of power plays that end in a goal.", "pct1"),
    _meta("pk_pct", "Penalty kill", "Special teams", "Share of penalties killed without allowing a goal.", "pct1"),
    _meta("faceoff_pct", "Faceoffs won", "Special teams", "Share of faceoffs won.", "pct1"),
]
