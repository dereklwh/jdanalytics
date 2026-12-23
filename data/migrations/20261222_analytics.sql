-- Shot data, xG and season metrics, plus read-only public access.
-- Safe to run repeatedly: the daily workflow applies it before every run.

BEGIN;

CREATE TABLE IF NOT EXISTS public.games (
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

CREATE TABLE IF NOT EXISTS public.shots (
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

CREATE TABLE IF NOT EXISTS public.player_game_metrics (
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

CREATE TABLE IF NOT EXISTS public.player_edge (
    player_id BIGINT NOT NULL,
    season_id BIGINT NOT NULL,
    data JSONB NOT NULL,
    PRIMARY KEY (player_id, season_id)
);

CREATE TABLE IF NOT EXISTS public.player_metrics (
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

CREATE TABLE IF NOT EXISTS public.team_metrics (
    team_abbrev TEXT NOT NULL,
    season_id BIGINT NOT NULL,
    games_played INTEGER NOT NULL,
    "values" JSONB NOT NULL,
    ranks JSONB NOT NULL,
    PRIMARY KEY (team_abbrev, season_id)
);

CREATE TABLE IF NOT EXISTS public.model_meta (
    key TEXT PRIMARY KEY,
    data JSONB NOT NULL
);

ALTER TABLE public.players ADD COLUMN IF NOT EXISTS career JSONB;

CREATE INDEX IF NOT EXISTS games_season_date_idx ON public.games (season_id, game_date);
CREATE INDEX IF NOT EXISTS shots_season_idx ON public.shots (season_id, game_id, event_id);
CREATE INDEX IF NOT EXISTS shots_shooter_idx ON public.shots (shooter_id, season_id);
CREATE INDEX IF NOT EXISTS shots_goalie_idx ON public.shots (goalie_id, season_id);
CREATE INDEX IF NOT EXISTS shots_team_idx ON public.shots (team_abbrev, season_id);
CREATE INDEX IF NOT EXISTS shots_opponent_idx ON public.shots (opponent_abbrev, season_id);
CREATE INDEX IF NOT EXISTS player_game_metrics_season_idx
    ON public.player_game_metrics (season_id, player_id, game_id);
CREATE INDEX IF NOT EXISTS player_metrics_season_idx ON public.player_metrics (season_id, position_group);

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

COMMIT;

-- The older table keeps its public read policy; nothing but reading is left to the public roles.
DO $$
BEGIN
  IF to_regclass('public.test_database') IS NOT NULL THEN
    REVOKE ALL ON public.test_database FROM anon, authenticated;
    GRANT SELECT ON public.test_database TO anon, authenticated;
  END IF;
END $$;
