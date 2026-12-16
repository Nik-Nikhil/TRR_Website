-- Cached public match history and full match details from OpenDota.
-- Run this once in the Supabase SQL Editor before deploying the match-data function.

CREATE TABLE IF NOT EXISTS public.player_match_history (
    account_id BIGINT NOT NULL,
    match_id BIGINT NOT NULL,
    player_slot INTEGER NOT NULL,
    radiant_win BOOLEAN NOT NULL,
    duration INTEGER NOT NULL,
    hero_id INTEGER NOT NULL,
    kills INTEGER NOT NULL DEFAULT 0,
    deaths INTEGER NOT NULL DEFAULT 0,
    assists INTEGER NOT NULL DEFAULT 0,
    start_time BIGINT NOT NULL,
    game_mode INTEGER,
    lobby_type INTEGER,
    synced_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (account_id, match_id)
);

CREATE INDEX IF NOT EXISTS idx_player_match_history_recent
    ON public.player_match_history (account_id, start_time DESC);

CREATE TABLE IF NOT EXISTS public.dota_match_details (
    match_id BIGINT PRIMARY KEY,
    match_data JSONB NOT NULL,
    synced_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.player_match_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.dota_match_details ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public can read cached player match history"
    ON public.player_match_history;
CREATE POLICY "Public can read cached player match history"
    ON public.player_match_history FOR SELECT USING (true);

DROP POLICY IF EXISTS "Public can read cached match details"
    ON public.dota_match_details;
CREATE POLICY "Public can read cached match details"
    ON public.dota_match_details FOR SELECT USING (true);

GRANT SELECT ON public.player_match_history TO anon, authenticated;
GRANT SELECT ON public.dota_match_details TO anon, authenticated;

CREATE TABLE IF NOT EXISTS public.match_sync_rate_limits (
    client_hash TEXT PRIMARY KEY,
    window_started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    request_count INTEGER NOT NULL DEFAULT 0
);

ALTER TABLE public.match_sync_rate_limits ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.match_sync_rate_limits FROM anon, authenticated;
GRANT ALL ON public.match_sync_rate_limits TO service_role;

CREATE OR REPLACE FUNCTION public.consume_match_sync_quota(
    p_client_hash TEXT,
    p_limit INTEGER,
    p_window_seconds INTEGER
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
    current_count INTEGER;
BEGIN
    INSERT INTO public.match_sync_rate_limits AS limits (
        client_hash,
        window_started_at,
        request_count
    )
    VALUES (p_client_hash, NOW(), 1)
    ON CONFLICT (client_hash) DO UPDATE
    SET
        window_started_at = CASE
            WHEN limits.window_started_at < NOW() - make_interval(secs => p_window_seconds) THEN NOW()
            ELSE limits.window_started_at
        END,
        request_count = CASE
            WHEN limits.window_started_at < NOW() - make_interval(secs => p_window_seconds) THEN 1
            ELSE limits.request_count + 1
        END
    RETURNING request_count INTO current_count;

    RETURN current_count <= p_limit;
END;
$$;

REVOKE ALL ON FUNCTION public.consume_match_sync_quota(TEXT, INTEGER, INTEGER) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.consume_match_sync_quota(TEXT, INTEGER, INTEGER) TO service_role;
