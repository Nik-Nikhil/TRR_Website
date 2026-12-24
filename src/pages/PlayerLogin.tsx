import { useState, useEffect, useMemo, useRef } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { Search, Lock, Eye, EyeOff, LogIn, ChevronRight, Trophy, Swords, BarChart3, Gamepad2 } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import DatabaseService from '../services/database';
import AuthService from '../services/auth';
import SteamAuthService from '../services/steamAuth';
import { mapDatabasePlayerToFrontend } from '../utils/playerMapper';
import StormSceneThree from '../components/effects/StormSceneThree';

const BG = '/21.jpg';
// Vignette: dark corners + slight centre-top darkening so the card reads cleanly.
const SHADE =
  'radial-gradient(ellipse 60% 70% at 50% 48%, rgba(3,7,16,0.45), transparent 70%), linear-gradient(to bottom, rgba(3,7,16,0.55), transparent 30%, transparent 65%, rgba(3,7,16,0.65))';
const FIELD =
  'w-full py-2.5 text-sm text-white/85 placeholder-white/30 rounded-lg bg-white/5 border border-cyan-200/15 focus:outline-none focus:ring-1 focus:ring-cyan-300/50';

const FEATURES = [
  { icon: Swords, title: 'Draft auction', desc: 'Captains bid for players in a live auction.' },
  { icon: Trophy, title: 'Prize pool', desc: 'Real cash prizes for the top teams.' },
  { icon: BarChart3, title: 'Player profiles', desc: 'Track your MMR, heroes and history.' },
  { icon: Gamepad2, title: 'All ranks', desc: 'Herald to Divine, everyone plays.' },
];

function useFooterHeight() {
  const [height, setHeight] = useState(0);
  useEffect(() => {
    const footer = document.querySelector('footer');
    if (!footer) return;
    const ro = new ResizeObserver(() => setHeight(footer.getBoundingClientRect().height));
    ro.observe(footer);
    return () => ro.disconnect();
  }, []);
  return height;
}

function SteamIcon() {
  return (
    <svg className="w-5 h-5" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
      <path d="M11.979 0C5.678 0 .511 4.86.022 11.037l6.432 2.658c.545-.371 1.203-.59 1.912-.59.063 0 .125.004.188.006l2.861-4.142V8.91c0-2.495 2.028-4.524 4.524-4.524 2.494 0 4.524 2.031 4.524 4.527s-2.03 4.525-4.524 4.525h-.105l-4.076 2.911c0 .052.004.105.004.159 0 1.875-1.515 3.396-3.39 3.396-1.635 0-3.016-1.173-3.331-2.727L.436 15.27C1.862 20.307 6.486 24 11.979 24c6.627 0 11.999-5.373 11.999-12S18.606 0 11.979 0zM7.54 18.21l-1.473-.61c.262.543.714.999 1.314 1.25 1.297.539 2.793-.076 3.332-1.375.263-.63.264-1.319.005-1.949s-.75-1.121-1.377-1.383c-.624-.26-1.29-.249-1.878-.03l1.523.63c.956.4 1.409 1.5 1.009 2.455-.397.957-1.497 1.41-2.455 1.012H7.54zm11.415-9.303c0-1.662-1.353-3.015-3.015-3.015-1.665 0-3.015 1.353-3.015 3.015 0 1.665 1.35 3.015 3.015 3.015 1.663 0 3.015-1.35 3.015-3.015zm-5.273-.005c0-1.252 1.013-2.266 2.265-2.266 1.249 0 2.266 1.014 2.266 2.266 0 1.251-1.017 2.265-2.266 2.265-1.252 0-2.265-1.014-2.265-2.265z" />
    </svg>
  );
}

function PlayerAvatar({ url, name }: { url?: string; name: string }) {
  const [err, setErr] = useState(false);
  if (!url || err)
    return (
      <span className="w-7 h-7 shrink-0 rounded-full bg-gradient-to-br from-teal-500 to-blue-600 flex items-center justify-center text-white font-bold text-xs">
        {name.trim().slice(0, 2).toUpperCase()}
      </span>
    );
  return <img src={url} alt="" className="w-7 h-7 shrink-0 rounded-full object-cover" onError={() => setErr(true)} />;
}

export default function PlayerLogin() {
  const navigate = useNavigate();
  const reduceMotion = useReducedMotion();
  const footerHeight = useFooterHeight();
  const lightRef = useRef<HTMLDivElement>(null);

  const [clickCount, setClickCount] = useState(0);
  const [showLegacy, setShowLegacy] = useState(false);
  const [selected, setSelected] = useState<any>(null);
  const [query, setQuery] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [players, setPlayers] = useState<any[]>([]);
  const [results, setResults] = useState<any[]>([]);

  useEffect(() => {
    if (!SteamAuthService.isLoggedIn()) return;
    const session = SteamAuthService.getSession();
    if (session) navigate(`/players/${session.playerId}`, { replace: true });
  }, [navigate]);

  useEffect(() => {
    if (!showLegacy) return;
    DatabaseService.getAllPlayers().then((r) => {
      if (r.success && r.data) setPlayers(r.data.map(mapDatabasePlayerToFrontend));
    });
  }, [showLegacy]);

  useEffect(() => {
    if (!query.trim()) {
      setResults([]);
      return;
    }
    const t = setTimeout(async () => {
      const r = await DatabaseService.searchPlayers(query);
      setResults(r.success && r.data ? r.data.map(mapDatabasePlayerToFrontend) : []);
    }, 300);
    return () => clearTimeout(t);
  }, [query]);

  const matches = useMemo(() => {
    if (results.length) return results;
    const q = query.trim().toLowerCase();
    return players.filter((p) => p.nickname.toLowerCase().includes(q));
  }, [query, players, results]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected) return;
    setIsLoading(true);
    setError('');
    try {
      const result = await AuthService.loginPlayer(selected.nickname, password);
      if (!result.success) {
        setError(result.error || 'Login failed');
        return;
      }
      navigate(`/players/${selected.id}`);
    } catch {
      setError('Login failed. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  const secretClick = () => {
    if (clickCount < 4) return setClickCount(clickCount + 1);
    setShowLegacy((v) => !v);
    setClickCount(0);
  };

  return (
    <div
      ref={lightRef}
      className="relative w-full min-h-[calc(100svh-4rem)] mt-16 lg:mt-0 lg:min-h-0 lg:fixed lg:inset-0 lg:top-16 lg:pb-(--footer-h) overflow-hidden bg-[#030710]"
      style={{ '--footer-h': `${footerHeight}px`, fontFamily: 'Poppins, sans-serif' } as React.CSSProperties}
    >
      {/* ── Background photo ── */}
      <div className="absolute inset-0 bg-cover bg-center" style={{ backgroundImage: `url('${BG}')` }} />

      {/* ── Three.js scene: rain + water + lightning + ripples + vignette ── */}
      {!reduceMotion ? (
        <StormSceneThree lightRef={lightRef} shade={SHADE} />
      ) : (
        <div className="absolute inset-0 pointer-events-none" style={{ background: SHADE }} />
      )}

      {/* ── Content ── */}
      <div className="relative z-10 lg:h-full lg:overflow-y-auto overflow-x-hidden pointer-events-none">
        <div className="min-h-[calc(100svh-4rem)] lg:min-h-full flex flex-col items-center px-4 pt-[3.5vh] pb-4 text-center pointer-events-auto">
          {/* Title */}
          <header className="flex flex-col items-center gap-3">
            <motion.h1
              initial={reduceMotion ? false : { opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.8 }}
              className="whitespace-nowrap text-2xl sm:text-3xl font-black text-white tracking-wide"
              style={{
                textShadow: '0 0 calc(14px + var(--flash,0)*32px) rgba(34,211,238,0.75), 0 2px 12px #000',
              }}
            >
              The Roshan Rumble
            </motion.h1>
            <motion.p
              initial={reduceMotion ? false : { opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.8, delay: 0.1 }}
              className="rounded-full border border-cyan-300/50 bg-[#05101f]/80 px-5 py-2 text-sm sm:text-base font-semibold text-cyan-100 backdrop-blur-md"
              style={{
                boxShadow: '0 0 calc(20px + var(--flash,0)*40px) rgba(34,211,238,0.45)',
                textShadow: '0 0 12px rgba(34,211,238,0.8)',
              }}
            >
              India's premier amateur league for all ranks.
            </motion.p>
          </header>

          {/* Single card */}
          <div className="flex-1 flex items-center justify-center w-full">
            <motion.div
              initial={reduceMotion ? false : { opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.65, delay: 0.18 }}
              className="w-full max-w-[400px]"
            >
              <div
                className="rounded-2xl overflow-hidden"
                style={{
                  background: 'rgba(5,10,22,0.80)',
                  border: '1px solid rgba(125,211,252,calc(0.28 + var(--flash,0)*0.55))',
                  boxShadow:
                    '0 0 calc(32px + var(--flash,0)*68px) rgba(34,211,238,calc(0.18 + var(--flash,0)*0.38)), inset 0 0 22px rgba(56,189,248,0.07), 0 24px 60px rgba(0,0,0,0.65)',
                  backdropFilter: 'blur(18px)',
                  WebkitBackdropFilter: 'blur(18px)',
                }}
              >
                {/* Sign-in section */}
                <div className="px-7 pt-7 pb-6 space-y-4">
                  <div className="text-left space-y-1">
                    <h2 className="text-xl font-bold text-white">Player sign-in</h2>
                    <p className="text-white/55 text-sm leading-snug">
                      Registered TRR players — sign in with the Steam account you registered with.
                    </p>
                  </div>

                  <button
                    onClick={() => SteamAuthService.initiateLogin()}
                    className="w-full flex items-center justify-center gap-3 py-3 rounded-xl font-semibold text-sm text-sky-50 border border-sky-400/50 bg-gradient-to-br from-[#1f4663] to-[#12293c] shadow-[0_0_24px_rgba(56,189,248,0.3)] transition hover:brightness-125 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300"
                  >
                    <SteamIcon /> Continue with Steam
                  </button>

                  <button
                    onClick={() => navigate('/register')}
                    className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl font-semibold text-sm text-cyan-200 border border-cyan-400/30 bg-cyan-400/[0.07] hover:bg-cyan-400/[0.14] transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300"
                  >
                    New player? Register here
                  </button>

                  {/* Legacy login — 5 secret clicks */}
                  {showLegacy && (
                    <div className="pt-3 space-y-2 border-t border-white/10">
                      <p className="text-white/35 text-[11px] text-center">Legacy login</p>
                      {!selected ? (
                        <>
                          <div className="relative">
                            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-white/35" />
                            <input
                              value={query}
                              onChange={(e) => setQuery(e.target.value)}
                              placeholder="Search nickname…"
                              className={`${FIELD} pl-9 pr-3`}
                            />
                          </div>
                          {query && (
                            <div className="space-y-1 max-h-36 overflow-y-auto">
                              {matches.slice(0, 6).map((p) => (
                                <button
                                  key={p.id}
                                  onClick={() => {
                                    setSelected(p);
                                    setQuery('');
                                    setError('');
                                  }}
                                  className="w-full flex items-center gap-2.5 px-3 py-2 text-left rounded-lg bg-white/[0.04] hover:bg-white/[0.09]"
                                >
                                  <PlayerAvatar url={p.avatarUrl} name={p.nickname} />
                                  <span className="text-white/75 text-sm truncate flex-1">{p.nickname}</span>
                                  <ChevronRight className="w-3 h-3 text-white/30" />
                                </button>
                              ))}
                              {matches.length === 0 && (
                                <p className="text-center text-white/35 text-xs py-2">No players found</p>
                              )}
                            </div>
                          )}
                        </>
                      ) : (
                        <form onSubmit={submit} className="space-y-2">
                          <div className="flex items-center gap-2.5 px-3 py-2 rounded-lg bg-white/5">
                            <PlayerAvatar key={selected.id} url={selected.avatarUrl} name={selected.nickname} />
                            <span className="text-white font-semibold text-sm flex-1 truncate">{selected.nickname}</span>
                            <button
                              type="button"
                              onClick={() => {
                                setSelected(null);
                                setPassword('');
                                setError('');
                              }}
                              aria-label="Choose a different player"
                              className="text-white/35 hover:text-white/70 text-xs"
                            >
                              ✕
                            </button>
                          </div>
                          <div className="relative">
                            <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-white/35" />
                            <input
                              type={showPassword ? 'text' : 'password'}
                              value={password}
                              onChange={(e) => {
                                setPassword(e.target.value);
                                setError('');
                              }}
                              placeholder="Password"
                              required
                              autoFocus
                              className={`${FIELD} pl-9 pr-9`}
                            />
                            <button
                              type="button"
                              onClick={() => setShowPassword((v) => !v)}
                              aria-label={showPassword ? 'Hide password' : 'Show password'}
                              className="absolute right-3 top-1/2 -translate-y-1/2 text-white/35 hover:text-white/70"
                            >
                              {showPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                            </button>
                          </div>
                          {error && <p className="text-red-400 text-xs text-center">{error}</p>}
                          <button
                            type="submit"
                            disabled={isLoading}
                            className="w-full flex items-center justify-center gap-2 py-2.5 rounded-lg text-sm font-semibold text-slate-100 bg-white/[0.08] hover:bg-white/[0.14] border border-white/10 disabled:opacity-40"
                          >
                            <LogIn className="w-3.5 h-3.5" /> {isLoading ? 'Logging in…' : 'Log in'}
                          </button>
                        </form>
                      )}
                    </div>
                  )}
                </div>

                {/* Divider */}
                <div style={{ height: '1px', background: 'rgba(125,211,252,0.12)' }} />

                {/* Features grid */}
                <div className="px-7 py-5">
                  <ul className="grid grid-cols-2 gap-x-5 gap-y-4">
                    {FEATURES.map(({ icon: Icon, title, desc }) => (
                      <li key={title} className="flex items-start gap-3">
                        <span className="w-8 h-8 shrink-0 rounded-lg flex items-center justify-center bg-cyan-400/10 border border-cyan-400/30 shadow-[0_0_12px_rgba(34,211,238,0.25)]">
                          <Icon className="w-4 h-4 text-cyan-300" aria-hidden />
                        </span>
                        <div className="text-left">
                          <div className="text-white font-semibold text-sm leading-tight">{title}</div>
                          <div className="text-white/50 text-[11px] leading-snug mt-0.5">{desc}</div>
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              {/* invisible secret trigger */}
              <div onClick={secretClick} className="w-full h-4 select-none" />
            </motion.div>
          </div>
        </div>
      </div>
    </div>
  );
}