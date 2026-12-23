-- Canonical schema for NHL analytics data.
-- External NHL identifiers are treated as the stable business keys.

CREATE TABLE seasons (
    season_id BIGINT PRIMARY KEY,
    season_label VARCHAR(9) NOT NULL UNIQUE,
    is_current BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE teams (
    team_id BIGINT PRIMARY KEY,
    team_name VARCHAR(50) NOT NULL,
    team_full_name VARCHAR(100) NOT NULL,
    abbreviation VARCHAR(10) NOT NULL UNIQUE,
    city VARCHAR(50),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE players (
    player_id BIGINT PRIMARY KEY,
    first_name VARCHAR(50) NOT NULL,
    last_name VARCHAR(50) NOT NULL,
    position VARCHAR(10),
    current_team_id BIGINT,
    birth_date DATE,
    birth_city VARCHAR(100),
    birth_country VARCHAR(100),
    height_cm INTEGER,
    weight_kg INTEGER,
    shoots_catches VARCHAR(5),
    headshot TEXT,
    hero_image TEXT,
    player_slug TEXT,
    draft_year INTEGER,
    draft_team_abbrev VARCHAR(10),
    draft_round INTEGER,
    draft_overall_pick INTEGER,
    career JSONB,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    FOREIGN KEY (current_team_id) REFERENCES teams(team_id)
);

CREATE TABLE team_stats (
    team_id BIGINT NOT NULL,
    season_id BIGINT NOT NULL,
    team_full_name VARCHAR(100) NOT NULL,
    games_played INTEGER,
    wins INTEGER,
    losses INTEGER,
    ot_losses INTEGER,
    points INTEGER,
    goals_for INTEGER,
    goals_against INTEGER,
    goals_for_per_game DOUBLE PRECISION,
    goals_against_per_game DOUBLE PRECISION,
    shots_for_per_game DOUBLE PRECISION,
    shots_against_per_game DOUBLE PRECISION,
    power_play_pct DOUBLE PRECISION,
    penalty_kill_pct DOUBLE PRECISION,
    faceoff_win_pct DOUBLE PRECISION,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (team_id, season_id),
    FOREIGN KEY (season_id) REFERENCES seasons(season_id)
);

CREATE TABLE player_season_stats (
    player_id BIGINT NOT NULL,
    season_id BIGINT NOT NULL,
    team_abbrev VARCHAR(10),
    full_name VARCHAR(100),
    position_code VARCHAR(5),
    games_played INTEGER,
    goals INTEGER,
    assists INTEGER,
    points INTEGER,
    plus_minus INTEGER,
    penalty_minutes INTEGER,
    power_play_goals INTEGER,
    pp_points INTEGER,
    sh_goals INTEGER,
    sh_points INTEGER,
    ev_goals INTEGER,
    ev_points INTEGER,
    game_winning_goals INTEGER,
    ot_goals INTEGER,
    shots INTEGER,
    shooting_pct DOUBLE PRECISION,
    toi_per_game DOUBLE PRECISION,
    faceoff_win_pct DOUBLE PRECISION,
    points_per_game DOUBLE PRECISION,
    shoots_catches VARCHAR(5),
    PRIMARY KEY (player_id, season_id),
    FOREIGN KEY (season_id) REFERENCES seasons(season_id)
);

CREATE TABLE goalie_season_stats (
    player_id BIGINT NOT NULL,
    season_id BIGINT NOT NULL,
    team_abbrev VARCHAR(10),
    full_name VARCHAR(100),
    games_played INTEGER,
    games_started INTEGER,
    wins INTEGER,
    losses INTEGER,
    ot_losses INTEGER,
    goals_against INTEGER,
    goals_against_average DOUBLE PRECISION,
    shots_against INTEGER,
    saves INTEGER,
    save_pct DOUBLE PRECISION,
    shutouts INTEGER,
    goals INTEGER,
    assists INTEGER,
    points INTEGER,
    penalty_minutes INTEGER,
    toi INTEGER,
    shoots_catches VARCHAR(5),
    PRIMARY KEY (player_id, season_id),
    FOREIGN KEY (season_id) REFERENCES seasons(season_id)
);

CREATE TABLE player_game_stats (
    player_id BIGINT NOT NULL,
    game_id BIGINT NOT NULL,
    team_abbrev VARCHAR(10),
    home_road VARCHAR(5),
    game_date DATE,
    opponent_abbrev VARCHAR(10),
    goals INTEGER,
    assists INTEGER,
    points INTEGER,
    plus_minus INTEGER,
    penalty_minutes INTEGER,
    power_play_goals INTEGER,
    pp_points INTEGER,
    sh_goals INTEGER,
    sh_points INTEGER,
    game_winning_goals INTEGER,
    ot_goals INTEGER,
    shots INTEGER,
    shifts INTEGER,
    toi VARCHAR(10),
    PRIMARY KEY (player_id, game_id)
);

CREATE TABLE goalie_game_stats (
    player_id BIGINT NOT NULL,
    game_id BIGINT NOT NULL,
    team_abbrev VARCHAR(10),
    home_road VARCHAR(5),
    game_date DATE,
    opponent_abbrev VARCHAR(10),
    goals_against INTEGER,
    saves INTEGER,
    save_pct DOUBLE PRECISION,
    shots_against INTEGER,
    decision VARCHAR(5),
    shutouts INTEGER,
    games_started INTEGER,
    penalty_minutes INTEGER,
    toi VARCHAR(10),
    PRIMARY KEY (player_id, game_id)
);

CREATE INDEX idx_player_game_stats_player_date
    ON player_game_stats (player_id, game_date DESC);

CREATE INDEX idx_goalie_game_stats_player_date
    ON goalie_game_stats (player_id, game_date DESC);

CREATE INDEX idx_player_season_stats_season
    ON player_season_stats (season_id DESC);

CREATE INDEX idx_goalie_season_stats_season
    ON goalie_season_stats (season_id DESC);

CREATE INDEX idx_team_stats_season_points
    ON team_stats (season_id, points DESC, goals_for DESC);

-- Shot data, xG and season metrics (migrations/20261222_analytics.sql).
CREATE TABLE games (
    game_id BIGINT PRIMARY KEY,
    season_id BIGINT NOT NULL,
    game_date DATE NOT NULL,
    start_time_utc TIMESTAMPTZ,
    state TEXT NOT NULL,
    home_abbrev TEXT NOT NULL,
    away_abbrev TEXT NOT NULL,
    home_score INTEGER,
    away_score INTEGER,
    last_period_type TEXT,
    home_stats JSONB,
    away_stats JSONB
);

CREATE TABLE shots (
    game_id BIGINT NOT NULL,
    event_id INTEGER NOT NULL,
    season_id BIGINT NOT NULL,
    game_date DATE NOT NULL,
    team_abbrev TEXT NOT NULL,
    opponent_abbrev TEXT NOT NULL,
    shooter_id BIGINT,
    goalie_id BIGINT,
    assist1_id BIGINT,
    assist2_id BIGINT,
    period INTEGER NOT NULL,
    time_seconds INTEGER NOT NULL,
    x DOUBLE PRECISION,
    y DOUBLE PRECISION,
    distance DOUBLE PRECISION,
    angle DOUBLE PRECISION,
    shot_type TEXT,
    result TEXT NOT NULL,
    strength TEXT NOT NULL,
    empty_net BOOLEAN NOT NULL,
    rebound BOOLEAN NOT NULL,
    rush BOOLEAN NOT NULL,
    xg DOUBLE PRECISION,
    PRIMARY KEY (game_id, event_id)
);

CREATE TABLE player_game_metrics (
    player_id BIGINT NOT NULL,
    game_id BIGINT NOT NULL,
    season_id BIGINT NOT NULL,
    game_date DATE NOT NULL,
    team_abbrev TEXT NOT NULL,
    opponent_abbrev TEXT NOT NULL,
    home BOOLEAN NOT NULL,
    role TEXT NOT NULL,
    toi_seconds INTEGER NOT NULL,
    goals INTEGER,
    assists INTEGER,
    primary_assists INTEGER,
    points INTEGER,
    shots INTEGER,
    attempts INTEGER,
    xg DOUBLE PRECISION,
    hd_chances INTEGER,
    faceoff_wins INTEGER,
    faceoffs INTEGER,
    shots_faced INTEGER,
    goals_against INTEGER,
    xga DOUBLE PRECISION,
    gsax DOUBLE PRECISION,
    decision TEXT,
    PRIMARY KEY (player_id, game_id)
);

CREATE TABLE player_edge (
    player_id BIGINT NOT NULL,
    season_id BIGINT NOT NULL,
    data JSONB NOT NULL,
    PRIMARY KEY (player_id, season_id)
);

CREATE TABLE player_metrics (
    player_id BIGINT NOT NULL,
    season_id BIGINT NOT NULL,
    team_abbrev TEXT,
    position_group TEXT NOT NULL,
    games_played INTEGER NOT NULL,
    toi_seconds INTEGER NOT NULL,
    qualified BOOLEAN NOT NULL,
    "values" JSONB NOT NULL,
    percentiles JSONB NOT NULL,
    PRIMARY KEY (player_id, season_id)
);

CREATE TABLE team_metrics (
    team_abbrev TEXT NOT NULL,
    season_id BIGINT NOT NULL,
    games_played INTEGER NOT NULL,
    "values" JSONB NOT NULL,
    ranks JSONB NOT NULL,
    PRIMARY KEY (team_abbrev, season_id)
);

CREATE TABLE model_meta (
    key TEXT PRIMARY KEY,
    data JSONB NOT NULL
);

CREATE INDEX games_season_date_idx ON games (season_id, game_date);
CREATE INDEX shots_season_idx ON shots (season_id, game_id, event_id);
CREATE INDEX shots_shooter_idx ON shots (shooter_id, season_id);
CREATE INDEX shots_goalie_idx ON shots (goalie_id, season_id);
CREATE INDEX shots_team_idx ON shots (team_abbrev, season_id);
CREATE INDEX shots_opponent_idx ON shots (opponent_abbrev, season_id);
CREATE INDEX player_game_metrics_season_idx
    ON player_game_metrics (season_id, player_id, game_id);
CREATE INDEX player_metrics_season_idx ON player_metrics (season_id, position_group);

-- Everything exposed through the API is public NHL data: anyone may read, only the service role writes.
-- Grants are explicit: RLS doesn't cover TRUNCATE, and new public tables may get no grants at all.
DO $$
DECLARE
    name TEXT;
    id_sequence TEXT;
BEGIN
    FOREACH name IN ARRAY ARRAY[
        'seasons', 'team_stats', 'players', 'player_season_stats', 'goalie_season_stats',
        'player_game_stats', 'goalie_game_stats',
        'games', 'shots', 'player_game_metrics', 'player_edge', 'player_metrics', 'team_metrics', 'model_meta'
    ] LOOP
        EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', name);
        EXECUTE format('DROP POLICY IF EXISTS public_read ON public.%I', name);
        EXECUTE format('CREATE POLICY public_read ON public.%I FOR SELECT USING (true)', name);
        EXECUTE format('REVOKE ALL ON public.%I FROM anon, authenticated', name);
        EXECUTE format('GRANT SELECT ON public.%I TO anon, authenticated', name);
        EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON public.%I TO service_role', name);

        -- The older tables have a surrogate id whose sequence inserts need.
        IF EXISTS (
            SELECT 1 FROM information_schema.columns
            WHERE table_schema = 'public' AND table_name = name AND column_name = 'id'
        ) THEN
            id_sequence := pg_get_serial_sequence(format('public.%I', name), 'id');
            IF id_sequence IS NOT NULL THEN
                EXECUTE format('GRANT USAGE, SELECT ON SEQUENCE %s TO service_role', id_sequence);
            END IF;
        END IF;
    END LOOP;
END $$;
