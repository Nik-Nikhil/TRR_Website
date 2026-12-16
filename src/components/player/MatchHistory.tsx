import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { motion } from 'framer-motion';
import { ExternalLink, Clock, TrendingUp, X } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { getTournamentMatchIds } from '../../utils/tournamentMatchIds';

interface Match {
  match_id: number;
  player_slot: number;
  radiant_win: boolean;
  duration: number;
  hero_id: number;
  kills: number;
  deaths: number;
  assists: number;
  start_time: number;
}

interface HeroInfo {
  name: string;
  img: string;
}

interface MatchPlayer extends Match {
  account_id: number | null;
  personaname?: string | null;
  gold_per_min?: number;
  xp_per_min?: number;
  last_hits?: number;
  denies?: number;
  net_worth?: number;
  hero_damage?: number;
  tower_damage?: number;
  level?: number;
}

interface MatchDetails extends Partial<Match> {
  match_id: number;
  radiant_score?: number;
  dire_score?: number;
  game_mode?: number;
  players?: MatchPlayer[];
}

interface Props {
  steamId: string;
  limit?: number;
  season?: number | null;
}

interface MatchIdSearchProps {
  value: string;
  loading: boolean;
  onChange: (value: string) => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
}

function MatchIdSearch({ value, loading, onChange, onSubmit }: MatchIdSearchProps) {
  return (
    <form onSubmit={onSubmit} className="flex items-center gap-2">
      <input
        value={value}
        onChange={event => onChange(event.target.value)}
        inputMode="numeric"
        pattern="[0-9]{6,15}"
        maxLength={15}
        placeholder="Search by match ID"
        aria-label="Dota match ID"
        className="min-w-0 flex-1 rounded-lg border border-white/10 bg-black/20 px-3 py-2 text-xs text-white placeholder:text-white/25 outline-none focus:border-amber-300/50"
      />
      <button
        type="submit"
        disabled={loading}
        className="shrink-0 rounded-lg border border-white/10 px-3 py-2 text-xs text-amber-100/80 hover:bg-white/5 disabled:opacity-50"
      >
        {loading ? 'Loading…' : 'Find match'}
      </button>
    </form>
  );
}

function toAccountId(steamId64: string): string {
  if (!/^\d{17}$/.test(steamId64)) return '';
  const accountId = BigInt(steamId64) - BigInt('76561197960265728');
  return accountId > 0 ? accountId.toString() : '';
}

function formatDuration(seconds: number) {
  const minutes = Math.floor(seconds / 60);
  const remainingSeconds = seconds % 60;
  return `${minutes}:${remainingSeconds.toString().padStart(2, '0')}`;
}

function timeAgo(unixTs: number) {
  const diff = Date.now() / 1000 - unixTs;
  if (diff < 3600) return `${Math.max(1, Math.floor(diff / 60))}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  return `${Math.floor(diff / 86400)}d ago`;
}

function isWin(match: Match) {
  return match.player_slot < 128 ? match.radiant_win : !match.radiant_win;
}

function getPlayerMatch(details: MatchDetails, accountId: string): Match | null {
  const player = details.players?.find(
    entry => entry.account_id != null && String(entry.account_id) === accountId,
  );
  if (!player || details.duration == null || details.start_time == null || details.radiant_win == null) {
    return null;
  }
  return {
    match_id: details.match_id,
    player_slot: player.player_slot,
    radiant_win: details.radiant_win,
    duration: details.duration,
    hero_id: player.hero_id,
    kills: player.kills,
    deaths: player.deaths,
    assists: player.assists,
    start_time: details.start_time,
  };
}

export default function MatchHistory({ steamId, limit = 20, season = null }: Props) {
  const [matches, setMatches] = useState<Match[]>([]);
  const [heroes, setHeroes] = useState<Record<number, HeroInfo>>({});
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState('');
  const [selectedMatch, setSelectedMatch] = useState<MatchDetails | null>(null);
  const [loadingDetails, setLoadingDetails] = useState(false);
  const [seasonProgress, setSeasonProgress] = useState('');
  const [hasMore, setHasMore] = useState(false);
  const [matchIdInput, setMatchIdInput] = useState('');

  const accountId = steamId ? toAccountId(steamId) : '';
  const pageSize = Math.min(Math.max(limit, 1), 100);

  const loadHistoryPage = useCallback(async (offset: number, append: boolean) => {
    if (!accountId) return;
    if (append) setLoadingMore(true);
    else setLoading(true);
    setError('');

    try {
      const readPage = async () => {
        const { data, error: queryError } = await supabase
          .from('player_match_history')
          .select('match_id,player_slot,radiant_win,duration,hero_id,kills,deaths,assists,start_time')
          .eq('account_id', accountId)
          .order('start_time', { ascending: false })
          .range(offset, offset + pageSize - 1);
        if (queryError) throw queryError;
        return (data ?? []) as Match[];
      };

      let page = await readPage();
      if (page.length < pageSize) {
        const { error: syncError } = await supabase.functions.invoke('match-data', {
          body: { action: 'history', steamId, offset, limit: pageSize },
        });
        if (syncError) throw syncError;
        page = await readPage();
      }

      setMatches(current => append ? [...current, ...page] : page);
      setHasMore(page.length === pageSize);
    } catch (loadError) {
      const message = loadError instanceof Error ? loadError.message : 'Could not load match history.';
      setError(message);
      if (!append) setMatches([]);
    } finally {
      setLoading(false);
      setLoadingMore(false);
    }
  }, [accountId, pageSize, steamId]);

  const loadTournamentSeason = useCallback(async (seasonNumber: number) => {
    const matchIds = getTournamentMatchIds(seasonNumber);
    if (!matchIds.length) {
      setMatches([]);
      setError(`No tournament match IDs are recorded for Season ${seasonNumber}.`);
      setLoading(false);
      return;
    }

    setLoading(true);
    setError('');
    setSeasonProgress(`Checking ${matchIds.length} Season ${seasonNumber} matches…`);
    let failedMatches = 0;
    try {
      for (let offset = 0; offset < matchIds.length; offset += 20) {
        const batch = matchIds.slice(offset, offset + 20);
        const { data: cached, error: cacheError } = await supabase
          .from('dota_match_details')
          .select('match_id')
          .in('match_id', batch);
        if (cacheError) throw cacheError;

        const cachedIds = new Set((cached ?? []).map(row => Number(row.match_id)));
        const missingIds = batch.filter(id => !cachedIds.has(id));
        for (let index = 0; index < missingIds.length; index += 3) {
          const requests = missingIds.slice(index, index + 3).map(matchId =>
            supabase.functions.invoke('match-data', {
              body: { action: 'match', matchId },
            }),
          );
          const responses = await Promise.all(requests);
          failedMatches += responses.filter(response => response.error).length;
        }
        setSeasonProgress(`Checked ${Math.min(offset + batch.length, matchIds.length)} of ${matchIds.length} matches…`);
      }

      const { data, error: detailsError } = await supabase
        .from('dota_match_details')
        .select('match_id,match_data')
        .in('match_id', matchIds);
      if (detailsError) throw detailsError;

      const playerMatches = (data ?? []).flatMap(row => {
        const details = row.match_data as MatchDetails;
        const match = getPlayerMatch(details, accountId);
        return match ? [match] : [];
      }).sort((a, b) => b.start_time - a.start_time);
      setMatches(playerMatches);
      setHasMore(false);
      if (failedMatches > 0) {
        setError(`${failedMatches} match${failedMatches === 1 ? '' : 'es'} could not be fetched from OpenDota.`);
      }
    } catch (loadError) {
      const message = loadError instanceof Error ? loadError.message : 'Could not load tournament matches.';
      setError(message);
    } finally {
      setLoading(false);
      setSeasonProgress('');
    }
  }, [accountId]);

  useEffect(() => {
    if (!steamId) return;
    if (season == null) {
      void loadHistoryPage(0, false);
    } else {
      void loadTournamentSeason(season);
    }
  }, [steamId, season, loadHistoryPage, loadTournamentSeason]);

  useEffect(() => {
    let active = true;
    fetch('https://api.opendota.com/api/heroes')
      .then(response => {
        if (!response.ok) throw new Error(`Hero list request failed (${response.status})`);
        return response.json();
      })
      .then((data: unknown) => {
        if (!active || !Array.isArray(data)) return;
        const heroMap: Record<number, HeroInfo> = {};
        data.forEach((hero: { id: number; name: string; localized_name: string }) => {
          const shortName = hero.name.replace('npc_dota_hero_', '');
          heroMap[hero.id] = {
            name: hero.localized_name,
            img: `https://cdn.stratz.com/images/dota2/heroes/${shortName}_horz.png`,
          };
        });
        setHeroes(heroMap);
      })
      .catch(() => {
        // Match rows remain usable without hero artwork.
      });
    return () => { active = false; };
  }, []);

  const openMatchDetails = async (matchId: number) => {
    setLoadingDetails(true);
    setError('');
    try {
      const { data, error: queryError } = await supabase
        .from('dota_match_details')
        .select('match_data')
        .eq('match_id', matchId)
        .maybeSingle();
      if (queryError) throw queryError;

      let details = data?.match_data as MatchDetails | undefined;
      if (!details) {
        const { error: syncError } = await supabase.functions.invoke('match-data', {
          body: { action: 'match', matchId },
        });
        if (syncError) throw syncError;
        const { data: refreshed, error: refreshError } = await supabase
          .from('dota_match_details')
          .select('match_data')
          .eq('match_id', matchId)
          .single();
        if (refreshError) throw refreshError;
        details = refreshed.match_data as MatchDetails;
      }
      setSelectedMatch(details);
    } catch (detailError) {
      const message = detailError instanceof Error ? detailError.message : 'Could not load match details.';
      setError(message);
    } finally {
      setLoadingDetails(false);
    }
  };

  const searchMatchById = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const matchId = matchIdInput.trim();
    if (!/^\d{6,15}$/.test(matchId)) {
      setError('Enter a numeric match ID between 6 and 15 digits.');
      return;
    }
    setError('');
    void openMatchDetails(Number(matchId));
  };

  if (!steamId) return null;
  if (!accountId) {
    return (
      <div className="space-y-3">
        <MatchIdSearch value={matchIdInput} loading={loadingDetails} onChange={setMatchIdInput} onSubmit={searchMatchById} />
        <p className="py-2 text-center text-white/25 text-xs">This player does not have a valid public Steam ID.</p>
        {error && <p role="status" className="text-center text-amber-200/80 text-xs">{error}</p>}
      </div>
    );
  }

  if (loading) {
    return (
      <div className="space-y-2 p-1">
        <p className="text-center text-white/30 text-xs">{seasonProgress || 'Loading match history…'}</p>
        {Array.from({ length: Math.min(pageSize, 5) }).map((_, index) => (
          <div key={index} className="h-12 rounded-lg animate-pulse" style={{ background: 'rgba(255,255,255,0.04)' }} />
        ))}
      </div>
    );
  }

  if (!matches.length) {
    return (
      <div className="space-y-3">
        <MatchIdSearch value={matchIdInput} loading={loadingDetails} onChange={setMatchIdInput} onSubmit={searchMatchById} />
        <p className="py-2 text-center text-white/25 text-xs">{error || (season == null ? 'No public matches found.' : `No Season ${season} matches found for this player.`)}</p>
        {selectedMatch && <MatchDetailsDialog details={selectedMatch} heroes={heroes} onClose={() => setSelectedMatch(null)} />}
      </div>
    );
  }

  const wins = matches.filter(isWin).length;
  const winPct = Math.round((wins / matches.length) * 100);

  return (
    <div className="space-y-2">
      <MatchIdSearch value={matchIdInput} loading={loadingDetails} onChange={setMatchIdInput} onSubmit={searchMatchById} />
      {error && <p role="status" className="text-center text-amber-200/80 text-xs">{error}</p>}
      <div className="flex items-center gap-3 px-1 pb-1">
        <div className="flex items-center gap-1.5 text-xs flex-shrink-0">
          <TrendingUp className="w-3 h-3 text-white/30" />
          <span className="text-green-400 font-bold">{wins}W</span>
          <span className="text-white/20">/</span>
          <span className="text-red-400 font-bold">{matches.length - wins}L</span>
        </div>
        <div className="flex-1 h-1 rounded-full overflow-hidden" style={{ background: 'rgba(255,255,255,0.06)' }}>
          <div className="h-full rounded-full" style={{ width: `${winPct}%`, background: 'linear-gradient(90deg, #22c55e, #16a34a)' }} />
        </div>
        <span className="text-white/35 text-xs font-semibold flex-shrink-0">{winPct}%</span>
      </div>

      {matches.map((match, index) => {
        const won = isWin(match);
        const hero = heroes[match.hero_id];
        const kda = match.deaths === 0 ? '∞' : ((match.kills + match.assists) / match.deaths).toFixed(1);

        return (
          <motion.div
            key={match.match_id}
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: index * 0.02 }}
            className="flex items-center gap-2.5 px-3 py-2 rounded-lg group transition-all hover:brightness-110"
            style={{
              background: won ? 'rgba(34,197,94,0.07)' : 'rgba(239,68,68,0.07)',
              border: `1px solid ${won ? 'rgba(34,197,94,0.15)' : 'rgba(239,68,68,0.15)'}`,
            }}
          >
            <div className="w-0.5 h-7 rounded-full flex-shrink-0" style={{ background: won ? '#22c55e' : '#ef4444' }} />
            <div className="w-9 h-6 rounded overflow-hidden flex-shrink-0" style={{ background: 'rgba(255,255,255,0.05)' }}>
              {hero?.img ? (
                <img
                  src={hero.img}
                  alt={hero.name}
                  className="w-full h-full object-cover object-top"
                  onError={event => {
                    const image = event.currentTarget;
                    const shortName = image.src.split('/').pop()?.replace('_horz.png', '') || '';
                    if (image.src.includes('stratz.com')) {
                      image.src = `https://cdn.cloudflare.steamstatic.com/apps/dota2/images/dota_react/heroes/${shortName}.png`;
                    } else {
                      image.style.display = 'none';
                    }
                  }}
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-[8px] text-white/20">?</div>
              )}
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-white text-xs font-semibold truncate leading-tight">{hero?.name || `Hero #${match.hero_id}`}</div>
              <div className="text-white/25 text-[10px] leading-tight">{timeAgo(match.start_time)}</div>
            </div>
            <div className="text-center flex-shrink-0">
              <div className="text-xs font-bold leading-tight">
                <span className="text-green-400">{match.kills}</span>
                <span className="text-white/20 mx-0.5">/</span>
                <span className="text-red-400">{match.deaths}</span>
                <span className="text-white/20 mx-0.5">/</span>
                <span className="text-blue-400">{match.assists}</span>
              </div>
              <div className="text-white/25 text-[10px] leading-tight">{kda} KDA</div>
            </div>
            <div className="flex items-center gap-1 text-white/25 text-[10px] flex-shrink-0 hidden sm:flex">
              <Clock className="w-2.5 h-2.5" />
              {formatDuration(match.duration)}
            </div>
            <button
              type="button"
              onClick={() => void openMatchDetails(match.match_id)}
              className="text-[10px] text-amber-200/70 hover:text-amber-100 px-1.5 py-1 rounded hover:bg-white/10"
              aria-label={`View details for match ${match.match_id}`}
            >
              Details
            </button>
            <a
              href={`https://www.dotabuff.com/matches/${match.match_id}`}
              target="_blank"
              rel="noopener noreferrer"
              className="text-white/20 hover:text-white/60"
              aria-label={`Open match ${match.match_id} on Dotabuff`}
            >
              <ExternalLink className="w-3 h-3" />
            </a>
          </motion.div>
        );
      })}

      {season == null && hasMore && (
        <button
          type="button"
          disabled={loadingMore}
          onClick={() => void loadHistoryPage(matches.length, true)}
          className="w-full py-2 rounded-lg border border-white/10 text-xs text-white/55 hover:text-white hover:bg-white/5 disabled:opacity-50"
        >
          {loadingMore ? 'Loading older matches…' : 'Load older matches'}
        </button>
      )}

      <p className="text-center text-white/15 text-[10px] pt-1">
        OpenDota match data · match IDs link to Dotabuff
      </p>

      {loadingDetails && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/70 p-4">
          <div className="rounded-xl border border-white/10 bg-[#0b1118] px-6 py-5 text-sm text-white/70">Loading match details…</div>
        </div>
      )}

      {selectedMatch && <MatchDetailsDialog details={selectedMatch} heroes={heroes} onClose={() => setSelectedMatch(null)} />}
    </div>
  );
}

function MatchDetailsDialog({
  details,
  heroes,
  onClose,
}: {
  details: MatchDetails;
  heroes: Record<number, HeroInfo>;
  onClose: () => void;
}) {
  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/75 p-4" onClick={onClose}>
      <section
        role="dialog"
        aria-modal="true"
        aria-label={`Match ${details.match_id} details`}
        className="w-full max-w-3xl max-h-[85vh] overflow-auto rounded-2xl border border-white/10 bg-[#0b1118] p-4 sm:p-6 shadow-2xl"
        onClick={event => event.stopPropagation()}
      >
        <header className="flex items-start justify-between gap-4 mb-4">
          <div>
            <h3 className="text-white font-bold">Match {details.match_id}</h3>
            <p className="text-white/40 text-xs mt-1">
              {details.start_time ? new Date(details.start_time * 1000).toLocaleString() : 'Match details'}
              {details.duration ? ` · ${formatDuration(details.duration)}` : ''}
            </p>
          </div>
          <button type="button" onClick={onClose} className="p-1 text-white/50 hover:text-white" aria-label="Close match details">
            <X className="w-5 h-5" />
          </button>
        </header>
        <div className="flex items-center justify-between text-xs font-bold mb-3">
          <span className="text-rose-300">Radiant {details.radiant_score ?? ''}</span>
          <span className="text-sky-300">Dire {details.dire_score ?? ''}</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="text-white/35 border-b border-white/10">
              <tr>{['Player', 'Hero', 'K / D / A', 'GPM / XPM', 'LH / DN', 'Net worth', 'Hero dmg'].map(label => <th key={label} className="py-2 px-2 font-medium whitespace-nowrap">{label}</th>)}</tr>
            </thead>
            <tbody>
              {(details.players ?? []).map(player => (
                <tr key={player.player_slot} className={`border-b border-white/5 ${player.player_slot < 128 ? 'bg-rose-400/[0.03]' : 'bg-sky-400/[0.03]'}`}>
                  <td className="py-2 px-2 text-white/75 whitespace-nowrap">{player.personaname || 'Private player'}</td>
                  <td className="py-2 px-2 text-white/60 whitespace-nowrap">{heroes[player.hero_id]?.name || `Hero #${player.hero_id}`}</td>
                  <td className="py-2 px-2 text-white/70 whitespace-nowrap">{player.kills} / {player.deaths} / {player.assists}</td>
                  <td className="py-2 px-2 text-white/50 whitespace-nowrap">{player.gold_per_min ?? '—'} / {player.xp_per_min ?? '—'}</td>
                  <td className="py-2 px-2 text-white/50 whitespace-nowrap">{player.last_hits ?? '—'} / {player.denies ?? '—'}</td>
                  <td className="py-2 px-2 text-white/50 whitespace-nowrap">{player.net_worth ?? '—'}</td>
                  <td className="py-2 px-2 text-white/50 whitespace-nowrap">{player.hero_damage ?? '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <footer className="flex justify-end gap-3 mt-4">
          <a href={`https://www.dotabuff.com/matches/${details.match_id}`} target="_blank" rel="noopener noreferrer" className="text-xs text-white/50 hover:text-white">Dotabuff</a>
          <a href={`https://www.opendota.com/matches/${details.match_id}`} target="_blank" rel="noopener noreferrer" className="text-xs text-amber-200/70 hover:text-amber-100">OpenDota</a>
        </footer>
      </section>
    </div>
  );
}
