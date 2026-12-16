import { Link, useLocation, useNavigate } from "react-router-dom";
import { useState, useRef, useEffect } from "react";
import { Menu, X, LogIn, User, Shield, ChevronDown, UserCircle, Compass } from "lucide-react";
import { AnimatePresence, LayoutGroup, motion, useReducedMotion } from "framer-motion";
import { useAppDispatch, useAppSelector } from "../../store/hook";
import { checkAuthStatus, logoutUser, getDisplayName, getUserRole, type PlayerUser, type CurrentUser } from "../../store/authSlice";
import SteamAuthService from "../../services/steamAuth";
import { useOutsideClick } from "../../store/useOutsideClick";
import { primaryNavItems, exploreNavItems, type NavItemConfig } from "./navItems";

/*
 * The navbar is a fixed 64px (h-16) at every breakpoint, so pages that offset
 * themselves with `top-16` / `mt-16` line up exactly. (The old navbar grew to
 * 80px on large screens, which hid the top of those pages.)
 */

const PANEL =
  "bg-[rgba(8,7,5,0.97)] border border-amber-200/15 shadow-[0_12px_40px_rgba(0,0,0,0.8)] backdrop-blur-xl rounded-xl";
const MENU_ITEM =
  "flex items-center gap-3 px-4 py-2.5 text-sm text-zinc-200 hover:text-white hover:bg-white/5 transition-colors";
const ICON_SIZE = "[&_svg]:size-4";
const SECTION_LABEL = "text-[10px] font-bold uppercase tracking-[0.2em] text-amber-300";
const PLAYER_LOGIN =
  "mt-2 flex w-full items-center justify-center gap-2.5 h-11 rounded-lg border border-amber-300/40 bg-amber-300/10 text-sm font-bold text-amber-100 transition hover:bg-amber-300/20 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/60";

/*
 * True only for a signed-in player who is also registered as an admin.
 * authSlice needs to set `isAdmin` on the player user; until then this is false.
 * This only hides the link. Admin pages and data must be protected on the server.
 */
const isAdminPlayer = (user: CurrentUser) =>
  user?.type === "player" && (user as PlayerUser & { isAdmin?: boolean }).isAdmin === true;

export default function Navbar() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const dispatch = useAppDispatch();

  const { currentUser, isLoggedIn, isSuperAdmin, authChecked } = useAppSelector((s) => s.auth);

  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const closeTimeout = useRef<number | null>(null);
  const audioRef = useRef<HTMLAudioElement[]>([]);
  const lastPlayedIndexRef = useRef<number>(-1);
  const reduceMotion = useReducedMotion();

  // Auth is derived once in the store; the Navbar just asks it to refresh on route change.
  useEffect(() => {
    dispatch(checkAuthStatus());
  }, [pathname, dispatch]);

  // Init roshan-click sounds
  useEffect(() => {
    const audioPaths = ["/audio/roar1.mp3", "/audio/roar2.mp3"];
    audioPaths.forEach((path) => {
      const audio = new Audio(path);
      audio.volume = 0.5;
      audio.preload = "none";
      audio.onerror = () => {};
      audioRef.current.push(audio);
    });
    return () => {
      audioRef.current.forEach((audio) => audio.pause());
      audioRef.current = [];
    };
  }, []);

  useEffect(() => {
    return () => {
      if (closeTimeout.current !== null) window.clearTimeout(closeTimeout.current);
    };
  }, []);

  // Esc closes the mobile menu.
  useEffect(() => {
    if (!mobileNavOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobileNavOpen(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [mobileNavOpen]);

  const handleRoshanClick = (e: React.MouseEvent) => {
    e.preventDefault();
    if (audioRef.current.length > 0) {
      let randomIndex;
      do {
        randomIndex = Math.floor(Math.random() * audioRef.current.length);
      } while (randomIndex === lastPlayedIndexRef.current && audioRef.current.length > 1);
      lastPlayedIndexRef.current = randomIndex;
      const audio = audioRef.current[randomIndex];
      audio.currentTime = 0;
      audio.play().catch(() => {});
    }
    navigate("/");
  };

  const handleLeave = () => {
    if (closeTimeout.current !== null) window.clearTimeout(closeTimeout.current);
    closeTimeout.current = window.setTimeout(() => {
      setMobileNavOpen(false);
      closeTimeout.current = null;
    }, 200);
  };

  const handleLogout = () => {
    dispatch(logoutUser());
    setMobileNavOpen(false);
    navigate("/");
  };

  const profileItem: NavItemConfig | null =
    isLoggedIn && currentUser?.type === "player"
      ? {
          to: `/players/${(currentUser as PlayerUser).playerId}`,
          label: "Profile",
          icon: <UserCircle className="w-4 h-4" />,
          isActive: (p) => p.startsWith("/players") && p.includes(String((currentUser as PlayerUser).playerId)),
        }
      : null;

  const showAuth = authChecked && pathname !== "/super-admin-dashboard";

  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 top-0 z-50 h-16 w-full backdrop-blur-xl"
      style={{
        background: "linear-gradient(to bottom, rgba(10,8,5,0.95), rgba(5,6,9,0.92))",
        boxShadow: "0 14px 40px rgba(0,0,0,0.65)",
      }}
    >
      {/* gold hairline */}
      <span
        aria-hidden
        className="pointer-events-none absolute inset-x-0 bottom-0 h-px bg-linear-to-r from-transparent via-amber-300/50 to-transparent"
      />
      {/* a slow golden glint travels along the hairline */}
      <span aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-px overflow-hidden">
        {!reduceMotion && (
          <motion.span
            className="absolute left-0 top-0 h-px w-48 bg-linear-to-r from-transparent via-amber-200 to-transparent"
            initial={{ x: "-100%" }}
            animate={{ x: ["-100%", "1100%"] }}
            transition={{ duration: 6, repeat: Infinity, repeatDelay: 3, ease: "easeInOut" }}
          />
        )}
      </span>

      <div className="relative h-full w-full max-w-[1920px] mx-auto px-3 sm:px-4 lg:px-8 flex md:grid md:grid-cols-[1fr_auto_1fr] items-center justify-between gap-3">
        <div className="justify-self-start min-w-0">
          <Brand onClick={handleRoshanClick} />
        </div>

        <LayoutGroup id="navbar">
          {/* Centre: segmented nav pill. Icons only below xl, labels at xl+. */}
          <div
            className="hidden md:flex isolate items-center gap-0.5 p-1 rounded-2xl"
            style={{ background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.08)" }}
          >
            {primaryNavItems.map((item) => (
              <NavItem key={item.to} {...item} active={item.isActive(pathname)} />
            ))}
            <MoreDropdown pathname={pathname} />
            {profileItem && <NavItem {...profileItem} active={profileItem.isActive(pathname)} />}
          </div>

          {/* Right: account */}
          <div className="hidden md:flex justify-self-end">
            {showAuth && (
              <AuthMenu
                currentUser={currentUser}
                isLoggedIn={isLoggedIn}
                isSuperAdmin={isSuperAdmin}
                onLogout={handleLogout}
              />
            )}
          </div>

          {/* Mobile toggle */}
          <div className="flex md:hidden">
            <button
              className="w-10 h-10 flex items-center justify-center rounded-xl border border-white/10 bg-white/5 hover:bg-white/10 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/60"
              onClick={() => setMobileNavOpen((v) => !v)}
              aria-label={mobileNavOpen ? "Close navigation menu" : "Open navigation menu"}
              aria-expanded={mobileNavOpen}
            >
              {mobileNavOpen ? <X className="w-5 h-5 text-zinc-100" /> : <Menu className="w-5 h-5 text-zinc-100" />}
            </button>
          </div>

          <AnimatePresence>
            {mobileNavOpen && (
              <motion.div
                initial={{ opacity: 0, y: -8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.16, ease: "easeOut" }}
                className={`absolute top-full right-3 sm:right-4 mt-2 w-[230px] max-h-[calc(100dvh-5rem)] overflow-y-auto overscroll-contain z-50 flex flex-col md:hidden px-2 py-2 ${PANEL}`}
                onMouseLeave={handleLeave}
                onClick={() => setMobileNavOpen(false)}
              >
                {[...primaryNavItems, ...exploreNavItems].map((item) => (
                  <NavItem key={item.to} {...item} active={item.isActive(pathname)} mobile />
                ))}

                {profileItem && <NavItem {...profileItem} active={profileItem.isActive(pathname)} mobile />}

                <div className="border-t border-white/10 mt-2 pt-2">
                  {isLoggedIn ? (
                    <>
                      <div className="px-3 py-2">
                        <div className="text-[10px] text-zinc-400 uppercase tracking-wider">Logged in as</div>
                        <div className="text-sm text-white font-medium">{getDisplayName(currentUser)}</div>
                        <div className="text-xs text-zinc-500 capitalize">{getUserRole(currentUser)}</div>
                      </div>
                      {currentUser?.type === "admin" && (
                        <Link
                          to={isSuperAdmin ? "/super-admin-dashboard" : "/admin-dashboard"}
                          className="flex items-center gap-3 px-3 py-2.5 text-sm text-zinc-200 hover:bg-white/5 rounded-lg transition-colors"
                        >
                          <Shield className="w-[18px] h-[18px] text-amber-200" />
                          <span>Dashboard</span>
                        </Link>
                      )}
                      {isAdminPlayer(currentUser) && (
                        <Link
                          to="/admin-login"
                          className="flex items-center gap-3 px-3 py-2.5 text-sm text-zinc-200 hover:bg-white/5 rounded-lg transition-colors"
                        >
                          <Shield className="w-[18px] h-[18px] text-amber-200" />
                          <span>Admin Sign In</span>
                        </Link>
                      )}
                      <button
                        onClick={handleLogout}
                        className="flex items-center gap-3 px-3 py-2.5 text-sm text-red-300 hover:bg-red-500/10 rounded-lg transition-colors w-full text-left"
                      >
                        <LogIn className="w-[18px] h-[18px] text-red-400 rotate-180" />
                        <span>Logout</span>
                      </button>
                    </>
                  ) : (
                    <>
                      <div className="px-1 pb-2">
                        <p className={`${SECTION_LABEL} mb-2`}>New to TRR?</p>
                        <SteamButton />
                        <p className={`${SECTION_LABEL} mt-3`}>Already signed up?</p>
                        <Link to="/player-login" className={PLAYER_LOGIN}>
                          <User className="w-4 h-4 text-amber-200" />
                          <span>Player Login</span>
                        </Link>
                      </div>
                    </>
                  )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </LayoutGroup>
      </div>
    </nav>
  );
}

/* ================= Subcomponents ================= */

function Brand({ onClick }: { onClick: (e: React.MouseEvent) => void }) {
  const reduceMotion = useReducedMotion();
  return (
    <button
      onClick={onClick}
      aria-label="TRR Esports, The Roshan Rumble: go to home"
      className="group flex items-center gap-2.5 border-none bg-transparent cursor-pointer p-0 text-left rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/60"
    >
      <span className="relative w-10 h-10 sm:w-11 sm:h-11 flex items-center justify-center shrink-0">
        <span
          aria-hidden
          className="absolute inset-0 -z-10 rounded-full opacity-0 group-hover:opacity-100 transition-opacity duration-300 pointer-events-none"
          style={{ background: "radial-gradient(circle, #D16500 0%, #AF1D5D 80%)", filter: "blur(9px)" }}
        />
        <img
          src="/assets/roshanIcon.png"
          className="w-full h-full relative z-10 transition-transform duration-200 group-hover:scale-110 group-active:scale-95"
          alt=""
        />
      </span>

      <span className="flex flex-col items-start leading-none min-w-0">
        {/* TRR Esports, top-left of the lockup */}
        <span
          className="text-[9px] sm:text-[10px] font-bold uppercase tracking-[0.34em] text-amber-300"
          style={{ textShadow: "0 0 10px rgba(251,191,36,0.4)" }}
        >
          TRR Esports
        </span>
        {reduceMotion ? (
          <span className="mt-1 text-[1rem] sm:text-[1.15rem] font-extrabold tracking-tight whitespace-nowrap text-white transition-colors duration-300 group-hover:text-amber-100">
            The Roshan Rumble
          </span>
        ) : (
          /* white title with a soft golden glint that sweeps across every few seconds */
          <motion.span
            className="mt-1 text-[1rem] sm:text-[1.15rem] font-extrabold tracking-tight whitespace-nowrap bg-clip-text text-transparent transition-[filter] duration-300 group-hover:drop-shadow-[0_0_10px_rgba(251,191,36,0.5)]"
            style={{
              backgroundImage:
                "linear-gradient(105deg, #ffffff 0%, #ffffff 42%, #fcd34d 50%, #ffffff 58%, #ffffff 100%)",
              backgroundSize: "250% 100%",
              backgroundPosition: "97% 50%",
            }}
            animate={{ backgroundPosition: ["97% 50%", "3% 50%", "3% 50%"] }}
            transition={{ duration: 5.5, times: [0, 0.28, 1], repeat: Infinity, ease: "easeInOut" }}
          >
            The Roshan Rumble
          </motion.span>
        )}
      </span>
    </button>
  );
}

function AuthMenu({
  currentUser,
  isLoggedIn,
  isSuperAdmin,
  onLogout,
}: {
  currentUser: CurrentUser;
  isLoggedIn: boolean;
  isSuperAdmin: boolean;
  onLogout: () => void;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useOutsideClick(ref, () => setOpen(false));

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  const avatarUrl = currentUser?.type === "player" ? currentUser.avatarUrl : undefined;
  const label = isLoggedIn ? getDisplayName(currentUser) ?? "User" : "Login";

  return (
    <div className="relative" ref={ref}>
      <button
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="menu"
        aria-expanded={open}
        className={`inline-flex items-center gap-2 h-10 pl-3 pr-2.5 rounded-xl border text-[0.72rem] font-semibold uppercase tracking-[0.16em] transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/60 ${
          isLoggedIn
            ? "border-white/12 bg-white/5 text-zinc-100 hover:bg-white/10"
            : "border-amber-300/40 bg-amber-300/10 text-amber-100 hover:bg-amber-300/20"
        } ${open ? "bg-white/10" : ""}`}
      >
        {avatarUrl ? (
          <img src={avatarUrl} alt="" className="w-5 h-5 rounded-full object-cover" />
        ) : isLoggedIn ? (
          <UserCircle className="w-4 h-4" />
        ) : (
          <LogIn className="w-4 h-4" />
        )}
        <span className={`whitespace-nowrap max-w-[110px] truncate ${isLoggedIn ? "hidden lg:inline" : ""}`}>{label}</span>
        <ChevronDown className={`w-3 h-3 transition-transform duration-200 ${open ? "rotate-180" : ""}`} />
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            role="menu"
            initial={{ opacity: 0, y: -8, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.97 }}
            transition={{ duration: 0.15, ease: "easeOut" }}
            className={`absolute top-full right-0 mt-2 py-2 z-50 ${isLoggedIn ? "w-52" : "w-72"} ${PANEL}`}
          >
            {isLoggedIn ? (
              <LoggedInMenu
                currentUser={currentUser}
                isSuperAdmin={isSuperAdmin}
                onNavigate={() => setOpen(false)}
                onLogout={() => {
                  setOpen(false);
                  onLogout();
                }}
              />
            ) : (
              <LoggedOutMenu onNavigate={() => setOpen(false)} />
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function LoggedInMenu({
  currentUser,
  isSuperAdmin,
  onNavigate,
  onLogout,
}: {
  currentUser: CurrentUser;
  isSuperAdmin: boolean;
  onNavigate: () => void;
  onLogout: () => void;
}) {
  return (
    <>
      <div className="px-4 py-2 border-b border-white/10">
        <p className="text-[10px] text-zinc-400 uppercase tracking-wider">Logged in as</p>
        <p className="text-sm text-white font-medium truncate">{getDisplayName(currentUser)}</p>
        <p className="text-xs text-zinc-500 capitalize">{getUserRole(currentUser)}</p>
      </div>
      {currentUser?.type === "player" && (
        <Link to={`/players/${currentUser.playerId}`} onClick={onNavigate} className={MENU_ITEM}>
          <UserCircle className="w-4 h-4 text-amber-200" />
          <span>My Profile</span>
        </Link>
      )}
      {currentUser?.type === "admin" && (
        <Link to={isSuperAdmin ? "/super-admin-dashboard" : "/admin-dashboard"} onClick={onNavigate} className={MENU_ITEM}>
          <Shield className="w-4 h-4 text-amber-200" />
          <span>Dashboard</span>
        </Link>
      )}
      {isAdminPlayer(currentUser) && (
        <Link to="/admin-login" onClick={onNavigate} className={MENU_ITEM}>
          <Shield className="w-4 h-4 text-amber-200" />
          <span>Admin Sign In</span>
        </Link>
      )}
      <button
        onClick={onLogout}
        className="flex items-center gap-3 px-4 py-2.5 text-sm text-red-300 hover:bg-red-500/10 transition-colors w-full text-left"
      >
        <LogIn className="w-4 h-4 text-red-400 rotate-180" />
        <span>Logout</span>
      </button>
    </>
  );
}

function LoggedOutMenu({ onNavigate }: { onNavigate: () => void }) {
  return (
    <>
      <div className="px-4 pt-2 pb-4">
        <p className={SECTION_LABEL}>New to TRR?</p>
        <p className="mt-1 mb-3 text-xs text-zinc-400">Sign up alone. Get bought. Play as five.</p>
        <SteamButton />
      </div>
      <div className="border-t border-white/10 px-4 pt-3 pb-2">
        <p className={SECTION_LABEL}>Already signed up?</p>
        <Link to="/player-login" onClick={onNavigate} className={PLAYER_LOGIN}>
          <User className="w-4 h-4 text-amber-200" />
          <span>Player Login</span>
        </Link>
      </div>
    </>
  );
}

function SteamButton() {
  return (
    <button
      onClick={() => SteamAuthService.initiateLogin()}
      className="flex w-full items-center justify-center gap-2.5 h-11 rounded-lg border border-[#66c0f4]/70 bg-linear-to-b from-[#2a475e] to-[#171a21] text-sm font-bold text-[#e8f4ff] shadow-[0_0_20px_rgba(102,192,244,0.25)] transition hover:brightness-125 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#66c0f4]"
    >
      <svg className="w-[18px] h-[18px]" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
        <path d="M11.979 0C5.678 0 .511 4.86.022 11.037l6.432 2.658c.545-.371 1.203-.59 1.912-.59.063 0 .125.004.188.006l2.861-4.142V8.91c0-2.495 2.028-4.524 4.524-4.524 2.494 0 4.524 2.031 4.524 4.527s-2.03 4.525-4.524 4.525h-.105l-4.076 2.911c0 .052.004.105.004.159 0 1.875-1.515 3.396-3.39 3.396-1.635 0-3.016-1.173-3.331-2.727L.436 15.27C1.862 20.307 6.486 24 11.979 24c6.627 0 11.999-5.373 11.999-12S18.606 0 11.979 0zM7.54 18.21l-1.473-.61c.262.543.714.999 1.314 1.25 1.297.539 2.793-.076 3.332-1.375.263-.63.264-1.319.005-1.949s-.75-1.121-1.377-1.383c-.624-.26-1.29-.249-1.878-.03l1.523.63c.956.4 1.409 1.5 1.009 2.455-.397.957-1.497 1.41-2.455 1.012H7.54zm11.415-9.303c0-1.662-1.353-3.015-3.015-3.015-1.665 0-3.015 1.353-3.015 3.015 0 1.665 1.35 3.015 3.015 3.015 1.663 0 3.015-1.35 3.015-3.015zm-5.273-.005c0-1.252 1.013-2.266 2.265-2.266 1.249 0 2.266 1.014 2.266 2.266 0 1.251-1.017 2.265-2.266 2.265-1.252 0-2.265-1.014-2.265-2.265z" />
      </svg>
      Sign up with Steam
    </button>
  );
}

function MoreDropdown({ pathname }: { pathname: string }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const isActive = exploreNavItems.some((item) => item.isActive(pathname));

  useOutsideClick(ref, () => setOpen(false));

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <div className="relative" ref={ref}>
      <button
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="Explore"
        title="Explore"
        className={`relative inline-flex items-center gap-2 h-9 px-2.5 xl:px-3.5 rounded-xl text-[0.72rem] font-semibold uppercase tracking-[0.16em] transition-colors outline-none focus-visible:ring-2 focus-visible:ring-amber-300/60 ${
          isActive ? "text-amber-100" : "text-zinc-300 hover:text-white hover:bg-white/6"
        }`}
      >
        {isActive && <ActiveHighlight />}
        <span className={ICON_SIZE}>
          <Compass />
        </span>
        <span className="hidden xl:inline whitespace-nowrap">Explore</span>
        <ChevronDown className={`w-3 h-3 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            role="menu"
            initial={{ opacity: 0, y: 6, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 6, scale: 0.97 }}
            transition={{ duration: 0.15 }}
            className={`absolute top-full left-1/2 -translate-x-1/2 mt-3 w-48 overflow-hidden z-50 ${PANEL}`}
          >
            {exploreNavItems.map((item) => {
              const active = item.isActive(pathname);
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  onClick={() => setOpen(false)}
                  className={`flex items-center gap-3 px-4 py-2.5 text-sm transition-colors ${ICON_SIZE} ${
                    active ? "text-amber-100 bg-amber-300/10" : "text-zinc-300 hover:text-white hover:bg-white/5"
                  }`}
                >
                  {item.icon}
                  {item.label}
                </Link>
              );
            })}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function NavItem({ to, icon, label, active, mobile = false }: NavItemConfig & { active: boolean; mobile?: boolean }) {
  if (mobile) {
    return (
      <Link
        to={to}
        aria-current={active ? "page" : undefined}
        className={`relative flex items-center gap-3 px-3 py-2.5 text-sm rounded-lg transition-colors hover:bg-white/5 ${ICON_SIZE} ${
          active ? "text-amber-100 bg-amber-300/8" : "text-zinc-200"
        }`}
      >
        {active && (
          <span className="absolute left-0 top-1/2 -translate-y-1/2 w-1 h-6 bg-linear-to-b from-amber-200 to-amber-400 rounded-r-full" />
        )}
        {icon}
        <span className="font-medium tracking-wide">{label}</span>
      </Link>
    );
  }

  return (
    <Link
      to={to}
      aria-label={label}
      title={label}
      aria-current={active ? "page" : undefined}
      className={`relative inline-flex items-center gap-2 h-9 px-2.5 xl:px-3.5 rounded-xl text-[0.72rem] font-semibold uppercase tracking-[0.16em] transition-colors outline-none focus-visible:ring-2 focus-visible:ring-amber-300/60 ${
        active ? "text-amber-100" : "text-zinc-300 hover:text-white hover:bg-white/6"
      }`}
    >
      {active && <ActiveHighlight />}
      <span className={ICON_SIZE}>{icon}</span>
      <span className="hidden xl:inline whitespace-nowrap">{label}</span>
    </Link>
  );
}

function ActiveHighlight() {
  return (
    <motion.span
      layoutId="activeNav"
      transition={{ type: "spring", stiffness: 380, damping: 30 }}
      className="absolute inset-0 -z-10 rounded-xl border border-amber-300/40 bg-amber-300/10 shadow-[0_0_18px_rgba(251,191,36,0.18)]"
    />
  );
}