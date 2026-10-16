import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { supabase } from '../lib/supabase';

interface BannedPlayer {
  id: string;
  nickname: string;
  avatarUrl?: string;
  banReason?: string;
  bannedAt?: string;
  bannedBy?: string;
  currentMmr?: number;
}

interface SeasonEntry {
  nickname: string;
  note?: string;       // extra label e.g. "aka Pushkar" or "Smurf Account"
  reason: string;
}

interface SeasonSection {
  season: number;
  label: string;       // e.g. "Her Ofs Fan Boys DQ"
  context: string;     // one-line context shown under label
  entries: SeasonEntry[];
}

const SEASON_BANS: SeasonSection[] = [
  {
    season: 1,
    label: 'Her Ofs Fan Boys — Smurfing',
    context: 'Entire team disqualified during the Season 1 Upper Bracket Final for using smurf accounts.',
    entries: [
      { nickname: '420-smurf', note: 'aka Pushkar', reason: 'Primary smurf account. Player identified as Pushkar.' },
      { nickname: 'Kolly', reason: 'Team captain. Team disqualified under his leadership.' },
      { nickname: 'CLASH', reason: 'Member of the banned team.' },
      { nickname: 'Maliketh', reason: 'Member of the banned team.' },
      { nickname: 'Akash', reason: 'Member of the banned team.' },
    ],
  },
  {
    season: 5,
    label: 'Team Sasuke — Smurfing',
    context: 'Team disqualified during the Season 5 Upper Bracket Final. Irene is cleared and not included.',
    entries: [
      { nickname: 'Sasuke', reason: 'Team captain. Team disqualified for smurfing in UB Final.' },
      { nickname: 'YuRi-smurf', note: 'Smurf Account', reason: 'Identified smurf account used in competitive play.' },
      { nickname: 'Yoko', reason: 'Member of the banned team.' },
      { nickname: 'Lily', reason: 'Member of the banned team.' },
    ],
  },
  {
    season: 5,
    label: 'SMURFPANDAS — Smurfing',
    context: 'Team disqualified during Season 5 Upper Bracket Round 2. All members banned.',
    entries: [
      { nickname: '✪KungFuPanda', reason: 'Team captain. Team disqualified for smurfing in UB R2.' },
      { nickname: 'Lala', note: 'Smurf Account', reason: 'Identified smurf account used in competitive play.' },
      { nickname: 'No One', reason: 'Member of the banned team.' },
      { nickname: 'Sparrow-', reason: 'Member of the banned team.' },
      { nickname: 'jhamkuanna', reason: 'Member of the banned team.' },
    ],
  },
];

function getInitials(name: string) {
  const clean = name.replace(/[^\w\s]/g, '').trim();
  const w = clean.split(/\s+/);
  return w.length >= 2 ? (w[0][0] + w[1][0]).toUpperCase() : clean.slice(0, 2).toUpperCase();
}

/* ── DB banned individual card ── */
function BanCard({ player, i }: { player: BannedPlayer; i: number }) {
  const [imgErr, setImgErr] = useState(false);
  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }}
      transition={{ delay: i * 0.1, duration: 0.45 }}
      className="relative overflow-hidden rounded-2xl"
      style={{
        background: 'linear-gradient(135deg,#0d0f14 0%,#080a0e 100%)',
        border: '1px solid rgba(239,68,68,0.22)',
        boxShadow: '0 20px 60px rgba(0,0,0,0.55), 0 0 40px rgba(239,68,68,0.04)',
      }}
    >
      <div className="h-0.5 w-full" style={{ background: 'linear-gradient(90deg,rgba(239,68,68,0.7),transparent)' }} />
      <div className="flex items-center gap-5 px-6 py-5">
        {/* Avatar */}
        <div className="relative shrink-0">
          <div className="absolute inset-0 rounded-xl blur-md opacity-50" style={{ background: 'rgba(239,68,68,0.3)', margin: '-3px' }} />
          <div className="relative w-14 h-14 rounded-xl overflow-hidden" style={{ border: '1px solid rgba(239,68,68,0.35)' }}>
            {player.avatarUrl && !imgErr ? (
              <img src={player.avatarUrl} alt={player.nickname} className="w-full h-full object-cover" onError={() => setImgErr(true)} />
            ) : (
              <div className="w-full h-full flex items-center justify-center" style={{ background: 'rgba(239,68,68,0.07)' }}>
                <span className="text-xl font-black text-red-500/60">{getInitials(player.nickname)}</span>
              </div>
            )}
          </div>
        </div>
        {/* Info */}
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-xl font-black text-white/90">{player.nickname}</span>
            <span className="px-2 py-0.5 rounded-full text-[9px] font-black tracking-widest uppercase"
              style={{ background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.25)', color: '#ef4444' }}>
              BANNED
            </span>
          </div>
          {player.bannedAt && (
            <div className="text-white/25 text-[11px] mt-0.5">
              {new Date(player.bannedAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })}
              {player.bannedBy && ` · by ${player.bannedBy}`}
            </div>
          )}
          {player.banReason && (
            <p className="text-white/45 text-xs mt-1.5 leading-relaxed">{player.banReason}</p>
          )}
        </div>
      </div>
      <div className="h-px w-full" style={{ background: 'rgba(239,68,68,0.07)' }} />
    </motion.div>
  );
}

/* ── Season section with player rows ── */
function SeasonBanSection({ section, sectionIdx }: { section: SeasonSection; sectionIdx: number }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }}
      transition={{ delay: sectionIdx * 0.12, duration: 0.4 }}
      className="rounded-2xl overflow-hidden"
      style={{
        background: 'linear-gradient(135deg,#0d0f14 0%,#080a0e 100%)',
        border: '1px solid rgba(245,158,11,0.18)',
        boxShadow: '0 20px 60px rgba(0,0,0,0.5)',
      }}
    >
      <div className="h-0.5 w-full" style={{ background: 'linear-gradient(90deg,rgba(245,158,11,0.65),transparent)' }} />

      {/* Section header */}
      <div className="px-6 pt-5 pb-4" style={{ borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
        <div className="flex items-center justify-between gap-4">
          <div>
            <span className="text-[10px] font-bold tracking-[0.28em] uppercase" style={{ color: 'rgba(245,158,11,0.5)' }}>
              Season {section.season}
            </span>
            <h3 className="text-base font-black mt-0.5" style={{ color: 'rgba(255,255,255,0.88)' }}>{section.label}</h3>
            <p className="text-[11px] mt-1 leading-relaxed" style={{ color: 'rgba(255,255,255,0.35)' }}>{section.context}</p>
          </div>
          <div className="shrink-0 w-11 h-11 rounded-xl flex items-center justify-center"
            style={{ background: 'rgba(245,158,11,0.05)', border: '1px solid rgba(245,158,11,0.1)' }}>
            <span className="text-sm font-black" style={{ color: 'rgba(245,158,11,0.35)' }}>S{section.season}</span>
          </div>
        </div>
      </div>

      {/* Player rows */}
      <div className="divide-y" style={{ borderColor: 'rgba(255,255,255,0.04)' }}>
        {section.entries.map((e, ei) => (
          <div key={ei} className="flex items-center gap-3 px-6 py-3.5">
            {/* Index */}
            <span className="text-[11px] font-black tabular-nums w-5 text-right shrink-0"
              style={{ color: 'rgba(245,158,11,0.25)' }}>{String(ei + 1).padStart(2, '0')}</span>
            {/* Dot */}
            <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ background: 'rgba(245,158,11,0.5)' }} />
            {/* Name + note */}
            <div className="flex items-center gap-2 flex-1 min-w-0">
              <span className="font-bold text-sm" style={{ color: 'rgba(255,255,255,0.82)' }}>{e.nickname}</span>
              {e.note && (
                <span className="px-1.5 py-0.5 rounded text-[9px] font-bold tracking-wide uppercase shrink-0"
                  style={{ background: 'rgba(245,158,11,0.1)', border: '1px solid rgba(245,158,11,0.2)', color: '#f59e0b' }}>
                  {e.note}
                </span>
              )}
            </div>
            {/* Reason */}
            <span className="text-[11px] hidden sm:block text-right max-w-xs" style={{ color: 'rgba(255,255,255,0.3)' }}>
              {e.reason}
            </span>
          </div>
        ))}
      </div>
      <div className="h-px w-full" style={{ background: 'rgba(245,158,11,0.05)' }} />
    </motion.div>
  );
}

/* ── Main page ── */
export default function WallOfShame() {
  const [dbBanned, setDbBanned] = useState<BannedPlayer[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    supabase
      .from('players')
      .select('id, nickname, avatar_url, ban_reason, banned_at, banned_by, current_mmr')
      .eq('is_banned', true)
      .order('banned_at', { ascending: false })
      .then(({ data }) => {
        if (data) setDbBanned(data.map(r => ({
          id: r.id, nickname: r.nickname, avatarUrl: r.avatar_url,
          banReason: r.ban_reason, bannedAt: r.banned_at,
          bannedBy: r.banned_by, currentMmr: r.current_mmr,
        })));
        setLoading(false);
      });
  }, []);

  const totalBanned = dbBanned.length + SEASON_BANS.reduce((a, s) => a + s.entries.length, 0);

  return (
    <div className="min-h-screen text-white" style={{ background: 'rgba(5,7,10)', fontFamily: 'Poppins, sans-serif', paddingTop: '64px' }}>
      {/* Background */}
      <div className="fixed inset-0 z-0 pointer-events-none">
        <img src="/Roshan1.jpg" alt="" className="w-full h-full object-cover object-top" style={{ opacity: 0.1 }} />
        <div className="absolute inset-0" style={{ background: 'linear-gradient(180deg,rgba(5,7,10,0.7) 0%,rgba(5,7,10,0.93) 40%,rgba(5,7,10,1) 80%)' }} />
        <div className="absolute inset-0" style={{ background: 'radial-gradient(ellipse 70% 50% at 50% 0%,rgba(139,0,0,0.13) 0%,transparent 60%)' }} />
      </div>

      <div className="relative z-10 max-w-4xl mx-auto px-6 py-16">

        {/* Hero */}
        <motion.div initial={{ opacity: 0, y: -20 }} animate={{ opacity: 1, y: 0 }} className="mb-14">
          <div className="flex items-center gap-3 mb-4">
            <div className="h-px w-8" style={{ background: 'rgba(239,68,68,0.5)' }} />
            <span className="text-xs font-bold tracking-[0.3em] uppercase text-red-500/70">The Roshan Rumble</span>
          </div>
          <h1 className="text-6xl font-black text-white mb-4 leading-none" style={{ textShadow: '0 0 120px rgba(239,68,68,0.15)' }}>
            Banned<br /><span style={{ color: 'rgba(255,255,255,0.22)' }}>Players</span>
          </h1>
          <p className="text-white/35 text-sm max-w-md leading-relaxed">
            Players permanently removed or disqualified from The Roshan Rumble for rule violations.
          </p>
          {/* Stats */}
          <div className="flex gap-8 mt-8">
            <div>
              <div className="text-4xl font-black text-red-500">{dbBanned.length}</div>
              <div className="text-white/25 text-[10px] uppercase tracking-widest mt-0.5">Banned</div>
            </div>
            <div className="w-px" style={{ background: 'rgba(255,255,255,0.07)' }} />
            <div>
              <div className="text-4xl font-black text-yellow-500">{SEASON_BANS.reduce((a, s) => a + s.entries.length, 0)}</div>
              <div className="text-white/25 text-[10px] uppercase tracking-widest mt-0.5">Disqualified</div>
            </div>
            <div className="w-px" style={{ background: 'rgba(255,255,255,0.07)' }} />
            <div>
              <div className="text-4xl font-black text-white/20">{totalBanned}</div>
              <div className="text-white/25 text-[10px] uppercase tracking-widest mt-0.5">Total</div>
            </div>
          </div>
        </motion.div>

        {/* Banned section (from DB) */}
        {loading ? (
          <div className="space-y-3 mb-10">
            {[1, 2].map(i => <div key={i} className="h-24 rounded-2xl animate-pulse" style={{ background: 'rgba(255,255,255,0.03)' }} />)}
          </div>
        ) : dbBanned.length > 0 && (
          <div className="mb-12">
            <div className="flex items-center gap-3 mb-4">
              <div className="h-px flex-1" style={{ background: 'rgba(239,68,68,0.15)' }} />
              <span className="text-[10px] font-bold tracking-[0.28em] uppercase text-red-500/50">Permanently Banned</span>
              <div className="h-px flex-1" style={{ background: 'rgba(239,68,68,0.15)' }} />
            </div>
            <div className="space-y-3">
              {dbBanned.map((p, i) => <BanCard key={p.id} player={p} i={i} />)}
            </div>
          </div>
        )}

        {/* Season DQ sections */}
        <div className="mb-6">
          <div className="flex items-center gap-3 mb-6">
            <div className="h-px flex-1" style={{ background: 'rgba(245,158,11,0.15)' }} />
            <span className="text-[10px] font-bold tracking-[0.28em] uppercase text-yellow-500/50">Disqualified by Season</span>
            <div className="h-px flex-1" style={{ background: 'rgba(245,158,11,0.15)' }} />
          </div>
          <div className="space-y-5">
            {SEASON_BANS.map((section, i) => (
              <SeasonBanSection key={`${section.season}-${i}`} section={section} sectionIdx={i} />
            ))}
          </div>
        </div>

        <p className="text-center text-white/12 text-[10px] mt-12 tracking-widest uppercase">
          Appeals via Discord · Decisions are final
        </p>
      </div>
    </div>
  );
}
