import { useParams, useNavigate } from "react-router-dom";
import { FaSteam } from "react-icons/fa";
import { motion } from "framer-motion";
import { useState, useEffect, useRef, type ReactNode } from "react";
import { Edit3, LogOut, Plus, Minus, Save, X, Eye, EyeOff, ArrowLeft } from "lucide-react";
import AuthService from "../../services/auth";
import { DOTA_ROLES } from "../../utils/constants";
import { DOTA_HEROES, findHeroByName, getHeroImageUrl } from "../../data/heroes";
import { useToast } from "../../hooks/useToast";
import ToastContainer from "../../components/ui/ToastContainer";
import { getMedalFromMMR } from "../../utils/mmrToMedal";
import { PlayerService } from "../../services/supabaseService";
import { supabase } from "../../lib/supabase";
import type { Player } from "../../data/players";
import { mapDatabasePlayerToFrontend } from "../../utils/playerMapper";
import ImageCropModal from "../../components/ImageCropModal";
import MatchHistory from "../../components/player/MatchHistory";
import ProfileScene from "../../components/player/ProfileScene";
import { getAvailableTournamentSeasons } from "../../utils/tournamentMatchIds";

type DbPlayerRow = Parameters<typeof mapDatabasePlayerToFrontend>[0];
type PlayerUpdates = Parameters<typeof PlayerService.updatePlayer>[1];

// Same rank tiers and colours as the Players page, so a profile feels like the card it came from.
const MEDALS = ["Herald", "Guardian", "Crusader", "Archon", "Legend", "Ancient", "Divine", "Immortal"];
const TIER_COLORS: Record<string, string> = {
  Herald: "#b59a85",
  Guardian: "#8bc34a",
  Crusader: "#2fc4b2",
  Archon: "#5b9cf0",
  Legend: "#b48cff",
  Ancient: "#e7b84a",
  Divine: "#7fd6ff",
  Immortal: "#ff6a4d",
};
const UNRANKED_COLOR = "#7c8594";

/** Accepts a medal id ("crusader-3") or a label ("Crusader 3"). */
const tierColorOf = (medal?: string | null) => {
  const id = String(medal || "").toLowerCase();
  const tier = MEDALS.find(m => id.startsWith(m.toLowerCase()));
  return tier ? TIER_COLORS[tier] : UNRANKED_COLOR;
};

// Medal logos live at /medals/<id>.png. Some players have a label ("Crusader 5") but no id saved,
// so we build a label -> id table from the same util that maps MMR to medals.
let medalIdByLabel: Record<string, string> | null = null;
const medalIdFromLabel = (label?: string | null) => {
  if (!label) return undefined;
  if (!medalIdByLabel) {
    medalIdByLabel = {};
    for (let mmr = 0; mmr <= 12000; mmr += 5) {
      const m = getMedalFromMMR(mmr);
      if (m?.label && m.id) medalIdByLabel[m.label.toLowerCase()] = m.id;
    }
  }
  return medalIdByLabel[label.toLowerCase()];
};

/** Best medal id/label we can find from what the player has saved. */
const resolveMedal = (id?: string | null, label?: string | null, mmr?: string | number | null) => {
  const fromMmr = mmr && Number(mmr) > 0 ? getMedalFromMMR(Number(mmr)) : null;
  return {
    id: id || medalIdFromLabel(label) || fromMmr?.id || undefined,
    label: label || fromMmr?.label || "",
  };
};

type CupRank = "gold" | "silver" | "bronze";

const cupIcons: Record<CupRank, string> = {
  gold: "🏆",
  silver: "🥈",
  bronze: "🥉",
};

// Season art (cup / medal per season). Point this at the folder your season icons live in.
// If a file is missing, a small "S2" chip (or the emoji you pass) is shown instead.
const seasonIconSrc = (season: number | string) => `/seasons/season-${season}.png`;

const EMPTY_EDIT = {
  bio: "",
  currentMedalLabel: "",
  currentMedalId: "",
  currentMMR: "",
  peakMedalLabel: "",
  peakMedalId: "",
  peakMMR: "",
  realName: "",
  nickname: "",
};

/** Footer height, so the profile can stop right above it. */
function useFooterHeight() {
  const [height, setHeight] = useState(96);
  useEffect(() => {
    const footer = document.querySelector("footer");
    if (!footer) return;
    const ro = new ResizeObserver(() => setHeight(footer.getBoundingClientRect().height));
    ro.observe(footer);
    return () => ro.disconnect();
  }, []);
  return height;
}

// A slim amber scrollbar, for lists that should look scrollable (matches).
const thinBar = "overflow-y-auto pr-1 [scrollbar-width:thin] [scrollbar-color:rgba(252,211,77,0.55)_transparent] [&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar-track]:bg-white/5 [&::-webkit-scrollbar-track]:rounded-full [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-amber-300/50";

const noBar = "overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden";

/** The area between the top menu and the footer. No visible scrollbar. */
function Screen({ children, footerH, hidden = false }: { children: ReactNode; footerH: number; hidden?: boolean }) {
  return (
    <main
      className={`relative z-10 w-full min-h-80 flex flex-col pt-[72px] transition-[opacity,visibility] duration-500 ${hidden ? "opacity-0 invisible" : ""}`}
      style={{ height: `calc(100dvh - ${footerH}px)` }}
    >
      <div className={`flex-1 min-h-0 px-3 sm:px-5 py-3 ${noBar}`}>{children}</div>
    </main>
  );
}

// One big frame holds the page (like the Players page); cards inside it are quieter.
const frame = "rounded-3xl border border-white/15 bg-[#0a0e1c]/40 backdrop-blur-xl shadow-[0_30px_90px_-30px_#000] ring-1 ring-inset ring-white/5";
const inner = "rounded-2xl border border-white/10 bg-white/[0.04]";
const glass = "rounded-2xl border border-white/10 bg-[#0a0e1c]/55 backdrop-blur-md shadow-[0_18px_50px_-22px_#000]";

/** A glass card with a small title, and an optional control on the right. */
function Panel({ title, side, children, className = "" }: {
  title: string; side?: ReactNode; children: ReactNode; className?: string;
}) {
  return (
    <div className={`${inner} w-full p-3.5 min-w-0 ${className}`}>
      <div className="flex items-center justify-between gap-2 mb-2.5 min-h-6">
        <h3 className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.16em] text-white/80">
          <span className="w-1 h-3.5 rounded-full bg-linear-to-b from-sky-300 to-orange-400" />
          {title}
        </h3>
        {side}
      </div>
      {children}
    </div>
  );
}

/** The medal logo. No logo means an empty ring, never a made-up badge. */
function MedalIcon({ medalId, label, color, size = "w-16 h-16" }: {
  medalId?: string | null; label?: string | null; color: string; size?: string;
}) {
  // Remember which id failed, so a new medal gets a fresh try without resetting state in an effect.
  const [failedId, setFailedId] = useState<string | null>(null);

  if (medalId && failedId !== medalId) {
    return (
      <img src={`/medals/${medalId}.png`} alt={label || ""} className={`${size} object-contain`}
        style={{ filter: `drop-shadow(0 0 10px ${color}aa)` }}
        onError={() => setFailedId(medalId)} />
    );
  }
  return <div className={`${size} rounded-full border border-white/10 bg-black/30`} />;
}

/** One compact rank block: logo, MMR and tier on a single row. */
function RankChip({ label, mmr, medalId, medalLabel }: {
  label: string; mmr?: string | number | null; medalId?: string | null; medalLabel?: string | null;
}) {
  const medal = resolveMedal(medalId, medalLabel, mmr);
  const color = tierColorOf(medal.id || medal.label);
  return (
    <div className="flex-1 sm:flex-none sm:min-w-40 min-w-0 flex items-center gap-2.5 rounded-xl border px-2.5 py-1.5"
      style={{ borderColor: `${color}44`, background: `linear-gradient(90deg, ${color}26, transparent 85%)` }}>
      <MedalIcon medalId={medal.id} label={medal.label} color={color} size="w-10 h-10" />
      <div className="min-w-0 leading-tight">
        <p className="text-[10px] font-semibold uppercase tracking-wider text-white/50">{label}</p>
        <p className="text-base font-bold tabular-nums" style={{ color }}>{mmr ? Number(mmr).toLocaleString() : "—"}</p>
        <p className="text-xs text-white/60 truncate">{medal.label || "Unranked"}</p>
      </div>
    </div>
  );
}

/** A season's icon, falling back to a text chip (or your own node) when the file is missing. */
function SeasonIcon({ season, fallback, size = "w-6 h-6" }: {
  season: number | string; fallback?: ReactNode; size?: string;
}) {
  const src = seasonIconSrc(season);
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  if (failedSrc === src) {
    return fallback ? <>{fallback}</> : (
      <span className="h-5 px-1.5 rounded-full bg-white/10 text-[10px] font-bold text-white/80 grid place-items-center">S{season}</span>
    );
  }
  return <img src={src} alt={`Season ${season}`} title={`Season ${season}`} className={`${size} object-contain`}
    onError={() => setFailedSrc(src)} />;
}

/** One cell of the slim stat strip. */
function Stat({ label, value, sub, children }: {
  label: string; value: ReactNode; sub?: ReactNode; children?: ReactNode;
}) {
  return (
    <div className="min-w-0 px-3 py-2">
      <p className="text-[10px] font-semibold uppercase tracking-wide text-white/45">{label}</p>
      <p className="text-base font-bold text-white tabular-nums leading-snug truncate">{value}</p>
      {sub && <p className="text-[11px] text-white/45 truncate">{sub}</p>}
      {children}
    </div>
  );
}

export default function PlayerDetailPage() {
  const { playerId } = useParams<{ playerId: string }>();
  const navigate = useNavigate();
  const { toasts, success, error, warning, removeToast } = useToast();
  const footerH = useFooterHeight();
  const [showcase, setShowcase] = useState(false);
  const [selectedSeason, setSelectedSeason] = useState<number | null>(null);
  const [isEditMode, setIsEditMode] = useState(false);
  const [player, setPlayer] = useState<Player | null>(null);
  const [loading, setLoading] = useState(true);
  const [editedData, setEditedData] = useState(EMPTY_EDIT);
  const [editedRoles, setEditedRoles] = useState<string[]>([]);
  const [editedAvatar, setEditedAvatar] = useState<string>("");
  const [cropSrc, setCropSrc] = useState<string | null>(null);
  const [editedHeroes, setEditedHeroes] = useState<string[]>([]);
  const [heroPickerOpen, setHeroPickerOpen] = useState(false);
  const [heroSearchTerm, setHeroSearchTerm] = useState("");
  const [, setMmrProof] = useState<string>("");
  const [mmrValidation, setMmrValidation] = useState({ isValid: true, message: "" });

  // The toast helpers change identity on every render; keep the latest in a ref so effects don't re-run.
  const errorRef = useRef(error);
  useEffect(() => {
    errorRef.current = error;
  }, [error]);

  const currentUser = AuthService.getCurrentUser();
  const isAuthenticated = AuthService.isSessionValid();

  const canEdit = !!(isAuthenticated && currentUser && (
    currentUser.type === "admin" ||
    (currentUser.type === "player" && currentUser.playerId === playerId)
  ));
  const isOwner = !!(canEdit && currentUser?.type === "player" && currentUser.playerId === playerId);

  const effectiveCupRank: CupRank | undefined = player?.hasWonCup
    ? player.cupRank ?? "gold"
    : undefined;

  // Load player data from Supabase, falling back to the local list
  useEffect(() => {
    const loadPlayer = async () => {
      if (!playerId) return;

      setLoading(true);
      try {
        const dbPlayer = await PlayerService.getPlayerById(playerId);
        if (!dbPlayer) throw new Error("Player not found in Supabase");
        setPlayer(mapDatabasePlayerToFrontend(dbPlayer));
      } catch {
        try {
          const { players: localPlayers } = await import("../../data/players");
          const localPlayer = localPlayers.find(p =>
            p.id === playerId || p.nickname.toLowerCase() === playerId.toLowerCase()
          );
          if (localPlayer) {
            setPlayer(localPlayer);
          } else {
            errorRef.current("Player not found", "Please check the player ID");
          }
        } catch (localErr) {
          console.error("Error loading player from local data:", localErr);
          errorRef.current("Failed to load player data", "Please try again");
        }
      } finally {
        setLoading(false);
      }
    };

    loadPlayer();
  }, [playerId]);

  useEffect(() => {
    if (!showcase) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setShowcase(false); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [showcase]);

  // Live updates: subscribe by UUID when we have one, otherwise by nickname
  const playerDbId = player?.id;
  useEffect(() => {
    if (!playerId || !playerDbId) return;

    const byId = playerDbId !== playerId;
    const filterField = byId ? "id" : "nickname";
    const filterValue = byId ? playerDbId : playerId;

    const channel = supabase
      .channel(`player-${playerId}`)
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "players", filter: `${filterField}=eq.${filterValue}` },
        payload => {
          setPlayer(mapDatabasePlayerToFrontend(payload.new as DbPlayerRow));
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [playerId, playerDbId]);

  // Fill the edit fields from the current profile (done when edit mode starts, not in an effect)
  const loadEdits = (p: Player) => {
    setEditedData({
      bio: p.bio || "",
      currentMedalLabel: p.currentMedalLabel || "",
      currentMedalId: p.currentMedalId || "",
      currentMMR: p.currentMMR?.toString() || "",
      peakMedalLabel: p.peakMedalLabel || "",
      peakMedalId: p.peakMedalId || "",
      peakMMR: p.peakMMR?.toString() || "",
      realName: p.realName || "",
      nickname: p.nickname || "",
    });
    setEditedRoles((p.roles ?? []).map(role => role.label));
    setEditedAvatar(p.avatarUrl || "");
    setEditedHeroes((p.favoriteHeroes ?? []).map(hero => hero.name));
    setMmrProof("");
    setMmrValidation({ isValid: true, message: "" });
    setHeroPickerOpen(false);
    setHeroSearchTerm("");
  };

  const toggleEditMode = () => {
    if (!isEditMode && player) loadEdits(player);
    setIsEditMode(v => !v);
  };

  const saveAllChanges = async () => {
    try {
      const avatarChanged = editedAvatar !== player?.avatarUrl;

      // Avatar change → submit for admin approval
      if (avatarChanged && player && currentUser?.type === "player") {
        const { default: profileImageService } = await import("../../services/profileImageService");
        const result = await profileImageService.submitImageUpdate(
          player.id, "player", player.avatarUrl || null, editedAvatar,
          editedAvatar.startsWith("data:") ? "upload" : "link"
        );
        if (!result.success) {
          error("Avatar Update Failed", result.error || "Failed to submit avatar change request");
          return;
        }
      }

      if (currentUser?.type === "player" && player) {
        // Bio, MMR and heroes are saved straight to Supabase
        const directUpdates: Record<string, unknown> = {};
        if (editedData.bio !== player.bio) directUpdates.bio = editedData.bio;
        if (editedData.currentMMR !== (player.currentMMR?.toString() || "")) {
          const mmr = parseInt(editedData.currentMMR) || null;
          directUpdates.current_mmr = mmr;
          if (mmr) {
            const medal = getMedalFromMMR(mmr);
            directUpdates.current_medal_label = medal.label;
            directUpdates.current_medal_id = medal.id;
          }
        }
        if (editedData.peakMMR !== (player.peakMMR?.toString() || "")) {
          const mmr = parseInt(editedData.peakMMR) || null;
          directUpdates.peak_mmr = mmr;
          if (mmr) {
            const medal = getMedalFromMMR(mmr);
            directUpdates.peak_medal_label = medal.label;
            directUpdates.peak_medal_id = medal.id;
          }
        }
        if (JSON.stringify(editedHeroes) !== JSON.stringify(player.favoriteHeroes?.map(h => h.name) || [])) {
          directUpdates.favorite_heroes = editedHeroes.map(name => ({ name }));
        }

        if (Object.keys(directUpdates).length > 0) {
          await PlayerService.updatePlayer(player.id, directUpdates as unknown as PlayerUpdates);
        }

        // Role changes → request for admin approval
        const rolesChanged = JSON.stringify(editedRoles) !== JSON.stringify(player.roles?.map(r => r.label) || []);
        if (rolesChanged) {
          const { default: DatabaseService } = await import("../../services/database");
          await DatabaseService.submitRoleChangeRequest({
            playerId: player.id,
            playerNickname: player.nickname,
            currentRoles: player.roles?.map(r => r.label) || [],
            requestedRoles: editedRoles,
            reason: "Profile update from player profile",
          });
        }

        const parts = [];
        if (Object.keys(directUpdates).length > 0) parts.push("changes saved");
        if (rolesChanged) parts.push("role change sent for approval");
        if (avatarChanged) parts.push("avatar sent for approval");
        success("Profile Updated!", parts.length ? parts.join(", ") + "." : "No changes made.");
        setIsEditMode(false);
        return;
      }

      setIsEditMode(false);
      success("Profile Updated!", "All your profile changes have been successfully saved.");
    } catch (err) {
      console.error("Error saving profile:", err);
      error("Save Failed", "Failed to update profile. Please try again.");
    }
  };

  // Roles
  const addRole = (roleLabel: string) => {
    if (editedRoles.length >= 3) {
      warning("Role Limit Reached", "You can only select up to 3 roles for your change request.");
      return;
    }
    if (!editedRoles.includes(roleLabel)) {
      setEditedRoles(prev => [...prev, roleLabel]);
      success("Role Added", `${roleLabel} has been added to your role change request.`);
    }
  };

  const removeRole = (roleLabel: string) => {
    setEditedRoles(prev => prev.filter(role => role !== roleLabel));
    success("Role Removed", `${roleLabel} has been removed from your role change request.`);
  };

  const availableRoles = DOTA_ROLES.filter(role => !editedRoles.includes(role.name));

  // Heroes
  const addHero = (heroName: string) => {
    if (editedHeroes.length >= 3) {
      warning("Hero Limit Reached", "You can only select up to 3 signature heroes.");
      return;
    }
    if (!editedHeroes.includes(heroName)) {
      setEditedHeroes(prev => [...prev, heroName]);
      setHeroSearchTerm("");
      setHeroPickerOpen(false);
      success("Hero Added", `${heroName} has been added to your signature heroes.`);
    }
  };

  const removeHero = (heroName: string) => {
    setEditedHeroes(prev => prev.filter(hero => hero !== heroName));
    success("Hero Removed", `${heroName} has been removed from your signature heroes.`);
  };

  const filteredHeroes = DOTA_HEROES.filter(hero =>
    hero.name.toLowerCase().includes(heroSearchTerm.toLowerCase()) &&
    !editedHeroes.includes(hero.name)
  ).slice(0, 10);

  // Seasons in ascending order (S1, S2, S3...)
  const playerSeasons = player?.seasonBadges
    ? player.seasonBadges
        .map(s => typeof s === "number" ? s : parseInt(s.toString().replace(/\D/g, ""), 10))
        .filter(s => !isNaN(s))
        .sort((a, b) => a - b)
    : [];

  const handleLogout = () => {
    AuthService.logout();
    navigate("/");
  };

  if (loading) {
    return (
      <>
        <ProfileScene footerH={footerH} showcase={false} />
        <Screen footerH={footerH}>
          <div className="h-full flex flex-col items-center justify-center text-center">
            <div className="animate-spin rounded-full h-14 w-14 border-t-2 border-b-2 border-amber-300 mx-auto mb-4" />
            <p className="text-amber-200/80 text-sm font-semibold uppercase tracking-[0.25em]">Loading player…</p>
          </div>
        </Screen>
      </>
    );
  }

  if (!player) {
    return (
      <>
        <ProfileScene footerH={footerH} showcase={false} />
        <Screen footerH={footerH}>
          <div className="w-full max-w-5xl mx-auto">
            <h1 className="text-2xl font-black uppercase tracking-widest mb-4 text-white">Player not found</h1>
            <button
              onClick={() => navigate("/players")}
              className="px-6 py-3 rounded-full border border-amber-300/50 bg-black/40 backdrop-blur-sm text-sm font-semibold uppercase tracking-wider text-white hover:bg-amber-300/15 hover:border-amber-300 transition-colors cursor-pointer"
            >
              ← Back to Players
            </button>
          </div>
        </Screen>
      </>
    );
  }

  // What the page shows: the edited values while editing, the saved ones otherwise
  const shownAvatar = isEditMode ? editedAvatar : player.avatarUrl;
  const shownMedalId = isEditMode ? editedData.currentMedalId : player.currentMedalId;
  const shownMedalLabel = isEditMode ? editedData.currentMedalLabel : player.currentMedalLabel;
  const shownMMR = isEditMode ? editedData.currentMMR : player.currentMMR;
  const shownMedal = resolveMedal(shownMedalId, shownMedalLabel, shownMMR);
  const tierColor = tierColorOf(shownMedal.id || shownMedal.label);
  const heroNames = isEditMode ? editedHeroes : (player.favoriteHeroes ?? []).slice(0, 3).map(h => h.name);
  const roleLabels = isEditMode ? editedRoles : (player.roles ?? []).map(r => r.label);
  const games = player.recentGames;
  const winRate = games?.total ? Math.round((games.wins / games.total) * 100) : null;

  const socialClass = "inline-flex items-center gap-2 h-8 px-3.5 rounded-full border text-xs font-semibold transition-colors";
  const pill = "flex items-center gap-1.5 h-8 px-3.5 rounded-full text-xs font-bold tracking-wide cursor-pointer transition-colors backdrop-blur-md";
  const ghostPill = `${pill} bg-black/45 border border-white/20 text-white hover:border-amber-300 hover:text-amber-200`;
  const field = "w-full bg-black/40 border border-white/20 rounded-lg px-2.5 py-1.5 text-white text-sm focus:outline-none focus:border-amber-300";
  const roleIcon = (label: string) => {
    const role = DOTA_ROLES.find(r => r.name === label) || player.roles?.find(r => r.label === label);
    return role && "iconSrc" in role ? role.iconSrc : undefined;
  };

  return (
    <>
      <ToastContainer toasts={toasts} onClose={removeToast} />

      {cropSrc && (
        <ImageCropModal
          imageSrc={cropSrc}
          onConfirm={blob => {
            const reader = new FileReader();
            reader.onload = e => {
              setEditedAvatar(e.target?.result as string);
            };
            reader.readAsDataURL(blob);
            URL.revokeObjectURL(cropSrc);
            setCropSrc(null);
          }}
          onCancel={() => { URL.revokeObjectURL(cropSrc); setCropSrc(null); }}
        />
      )}

      <ProfileScene footerH={footerH} showcase={showcase} />

      {/* Scenery mode: the panels fade away, a small name tag and a way back stay */}
      {showcase && (
        <>
          <motion.div
            initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3 }}
            className="fixed left-4 z-20 flex items-center gap-3 rounded-2xl border border-white/15 bg-black/50 backdrop-blur-md pl-2 pr-4 py-2"
            style={{ bottom: footerH + 14, borderColor: `${tierColor}66` }}
          >
            <span className="w-10 h-10 rounded-xl overflow-hidden grid place-items-center text-lg font-black shrink-0"
              style={{ boxShadow: `0 0 0 2px ${tierColor}`, color: tierColor, background: "#0a1018" }}>
              {player.avatarUrl
                ? <img src={player.avatarUrl} alt="" className="w-full h-full object-cover object-top" />
                : player.nickname[0]?.toUpperCase()}
            </span>
            <span className="leading-tight">
              <span className="block text-sm font-black uppercase tracking-wider text-white">{player.nickname}</span>
              <span className="block text-[11px]" style={{ color: tierColor }}>{shownMedal.label || "Unranked"}</span>
            </span>
          </motion.div>

          <button type="button" onClick={() => setShowcase(false)}
            className={`${ghostPill} fixed right-4 z-20`}
            style={{ bottom: footerH + 14 }}>
            <EyeOff className="w-4 h-4" /> Back to profile
          </button>
        </>
      )}

      <Screen footerH={footerH} hidden={showcase}>
        {/* Watch scenery sits at the top right of the page on wide screens, like the Players page */}
        <button type="button" onClick={() => setShowcase(true)}
          className={`${ghostPill} hidden xl:flex fixed right-4 top-[88px] z-20`}>
          <Eye className="w-4 h-4" /> Watch scenery
        </button>

        {/* A compact card in the middle of the page: the scenery stays visible all around it */}
        <div className="min-h-full flex items-center">
          <div className={`${frame} w-full max-w-4xl mx-auto flex flex-col gap-3 p-4`}>
            {/* top bar */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <button type="button" onClick={() => navigate("/players")} className={ghostPill}>
                <ArrowLeft className="w-3.5 h-3.5" /> All players
              </button>

              <div className="flex flex-wrap items-center justify-end gap-2">
                <button type="button" onClick={() => setShowcase(true)} className={`${ghostPill} xl:hidden`}>
                  <Eye className="w-3.5 h-3.5" /> Watch scenery
                </button>
                {isOwner && (
                  <>
                    {!isEditMode ? (
                      <button type="button" onClick={toggleEditMode} className={`${pill} bg-amber-300 text-black hover:bg-amber-200`}>
                        <Edit3 className="w-3.5 h-3.5" /> Request an edit
                      </button>
                    ) : (
                      <>
                        <button type="button" onClick={saveAllChanges} className={`${pill} bg-green-500 text-black hover:bg-green-400`}>
                          <Save className="w-3.5 h-3.5" /> Save
                        </button>
                        <button type="button" onClick={toggleEditMode} className={`${pill} bg-black/50 border border-white/20 text-white`}>
                          <X className="w-3.5 h-3.5" /> Cancel
                        </button>
                      </>
                    )}
                    <button type="button" onClick={handleLogout} className={`${pill} bg-red-600/80 hover:bg-red-600 text-white`}>
                      <LogOut className="w-3.5 h-3.5" /> Logout
                    </button>
                  </>
                )}
              </div>
            </div>

            {/* ── Who they are, and where they rank ── */}
            <div className={`${inner} w-full p-3 flex flex-col sm:flex-row sm:items-center gap-3`}
              style={{ borderColor: `${tierColor}55` }}>
              <div className="relative shrink-0 w-20 h-20 rounded-xl overflow-hidden"
                style={{ boxShadow: `0 0 0 2px ${tierColor}` }}>
                {shownAvatar ? (
                  <img src={shownAvatar} alt={player.nickname} className="w-full h-full object-cover object-top"
                    onError={e => {
                      e.currentTarget.onerror = null;
                      e.currentTarget.src = `https://ui-avatars.com/api/?name=${encodeURIComponent(player.nickname)}&background=6b7280&color=fff&size=192`;
                    }} />
                ) : (
                  <div className="w-full h-full grid place-items-center text-3xl font-bold" style={{ color: tierColor, background: `radial-gradient(ellipse at 50% 35%, ${tierColor}55, #0a1018 80%)` }}>
                    {player.nickname[0]?.toUpperCase()}
                  </div>
                )}
                {isEditMode && (
                  <label className="absolute inset-x-0 bottom-0 cursor-pointer bg-black/70 py-0.5 text-center text-[10px] font-bold uppercase tracking-wider text-amber-200 hover:bg-black/85">
                    Change
                    <input type="file" accept="image/*" className="hidden"
                      onChange={e => {
                        const file = e.target.files?.[0];
                        if (file) {
                          setCropSrc(URL.createObjectURL(file));
                          e.target.value = "";
                        }
                      }} />
                  </label>
                )}
              </div>

              <div className="min-w-0 flex-1">
                {isEditMode ? (
                  <div className="grid gap-2 sm:grid-cols-2">
                    <input type="text" value={editedData.nickname} placeholder="Your in-game name" aria-label="In-game name" className={field}
                      onChange={e => setEditedData(prev => ({ ...prev, nickname: e.target.value }))} />
                    <input type="text" value={editedData.realName} placeholder="Your real name (optional)" aria-label="Real name" className={field}
                      onChange={e => setEditedData(prev => ({ ...prev, realName: e.target.value }))} />
                  </div>
                ) : (
                  <>
                    <h1 className="text-xl sm:text-2xl font-extrabold leading-tight text-white wrap-break-word">
                      {player.nickname}
                      {player.specialBadge === "contributor" && <span className="ml-2 text-base cursor-help" title="Website Contributor">⭐</span>}
                    </h1>
                    {player.realName && <p className="text-xs text-white/55">{player.realName}</p>}
                  </>
                )}

                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                  {roleLabels.map(label => (
                    <span key={label} className="flex items-center gap-1.5 h-6 px-2 rounded-full border border-white/15 bg-white/5 text-[11px] font-semibold text-white/90">
                      {roleIcon(label) && <img src={roleIcon(label)} alt="" className="w-3.5 h-3.5 object-contain" />}
                      {label}
                      {isEditMode && (
                        <button type="button" onClick={() => removeRole(label)} aria-label={`Remove ${label}`} className="cursor-pointer text-red-300">
                          <X className="w-3 h-3" />
                        </button>
                      )}
                    </span>
                  ))}
                  {!isEditMode && roleLabels.length === 0 && <span className="text-[11px] text-white/40 italic">No preferred roles set</span>}

                </div>

                {(player.dotabuffUrl || player.steamUrl) && (
                  <div className="mt-1.5 flex flex-nowrap items-center gap-1.5">
                  {player.dotabuffUrl && (
                    <a href={player.dotabuffUrl} target="_blank" rel="noreferrer"
                      className={`${socialClass} h-6! px-2! text-[11px]! border-[#FF4655]/50 bg-[#FF4655]/10 text-[#ff8a94] hover:bg-[#FF4655]/25`}>
                      <span className="w-3.5 h-3.5 rounded bg-[#FF4655] text-white grid place-items-center text-[9px] font-black">D</span>
                      Dotabuff
                    </a>
                  )}
                  {player.steamUrl && (
                    <a href={player.steamUrl} target="_blank" rel="noreferrer"
                      className={`${socialClass} h-6! px-2! text-[11px]! border-blue-400/40 bg-blue-500/10 text-blue-100 hover:bg-blue-500/25`}>
                      <FaSteam className="w-3.5 h-3.5" /> Steam
                    </a>
                  )}
                  </div>
                )}

                {isEditMode && (
                  <div className="mt-2 flex flex-wrap items-center gap-1.5">
                    {availableRoles.map(role => (
                      <button key={role.id} type="button" onClick={() => addRole(role.name)} disabled={editedRoles.length >= 3}
                        className="flex items-center gap-1 px-2 py-0.5 rounded-full border border-dashed border-white/25 text-[11px] text-white/70 hover:border-green-400/70 disabled:opacity-30 cursor-pointer">
                        <Plus className="w-3 h-3" /> {role.name}
                      </button>
                    ))}
                    <span className="text-[11px] text-white/40">Role changes are sent to an admin for approval.</span>
                  </div>
                )}
              </div>

              <div className="flex gap-2 w-full sm:w-auto shrink-0">
                <RankChip label="Current" mmr={shownMMR} medalId={shownMedalId} medalLabel={shownMedalLabel} />
                <RankChip label="Peak" mmr={player.peakMMR} medalId={player.peakMedalId} medalLabel={player.peakMedalLabel} />
              </div>
            </div>

            {isEditMode && (
              <div className={`${inner} w-full p-3 grid gap-2 sm:grid-cols-[10rem_1fr] sm:items-center`}>
                <div>
                  <input type="text" inputMode="numeric" value={editedData.currentMMR} placeholder="Current MMR" aria-label="Current MMR"
                    onChange={e => {
                      const raw = e.target.value;
                      const digits = raw.replace(/[^0-9]/g, "");
                      setMmrValidation(
                        digits !== raw
                          ? { isValid: false, message: "Only numbers 0-9 are allowed" }
                          : { isValid: true, message: "" }
                      );
                      const medal = getMedalFromMMR(Math.max(0, parseInt(digits) || 0));
                      setEditedData(prev => ({
                        ...prev,
                        currentMMR: digits,
                        currentMedalLabel: medal.label,
                        currentMedalId: medal.id,
                      }));
                    }}
                    className={`${field} text-center font-bold ${mmrValidation.isValid ? "" : "border-red-500"}`} />
                  {!mmrValidation.isValid && <p className="text-[11px] text-red-400 mt-1">{mmrValidation.message}</p>}
                </div>
                <div>
                  <p className="text-[11px] text-white/60 mb-1">Upload MMR proof (screenshot). Peak MMR cannot be edited.</p>
                  <input type="file" accept="image/*" aria-label="MMR proof"
                    onChange={e => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      const reader = new FileReader();
                      reader.onload = ev => setMmrProof(ev.target?.result as string);
                      reader.readAsDataURL(file);
                    }}
                    className="w-full text-xs text-white/80 file:mr-2 file:py-1 file:px-2.5 file:rounded-full file:border-0 file:bg-amber-300/20 file:text-amber-200" />
                </div>
              </div>
            )}

            {/* ── Numbers at a glance: one slim strip ── */}
            <div className={`${inner} w-full grid grid-cols-2 sm:grid-cols-4 divide-white/10 sm:divide-x`}>
              <Stat label="Win rate" value={winRate !== null ? `${winRate}%` : "—"}
                sub={games && winRate !== null ? `${games.wins}W · ${games.losses}L` : "No recent games"} />
              <Stat label="Recent games" value={games?.total ?? "—"} sub="Tracked matches" />
              <Stat label="Seasons" value={playerSeasons.length || "—"} sub={playerSeasons.length ? undefined : "None yet"}>
                {playerSeasons.length > 0 && (
                  <div className="mt-0.5 flex flex-wrap items-center gap-1">
                    {playerSeasons.map(n => <SeasonIcon key={n} season={n} size="w-5 h-5" />)}
                  </div>
                )}
              </Stat>
              <Stat label="Trophies"
                value={player.hasWonCup && effectiveCupRank ? (
                  <span className="flex items-center gap-1.5">
                    <SeasonIcon season={player.cupSeason || "?"} size="w-6 h-6" fallback={<span>{cupIcons[effectiveCupRank]}</span>} />
                    Season {player.cupSeason || "?"}
                  </span>
                ) : "None yet"}
                sub={player.hasWonCup && effectiveCupRank ? "Cup winner" : "No cup wins"} />
            </div>

            {/* ── Matches + heroes and about ── */}
            <div className="grid gap-3 grid-cols-1 md:grid-cols-5 w-full">
              <div className="md:col-span-2 flex flex-col gap-3 min-w-0 w-full">

                <Panel title="About" className="flex-1">
                  {isEditMode ? (
                    <textarea value={editedData.bio} rows={3} placeholder="Tell us about yourself..." className={`${field} resize-none`}
                      onChange={e => setEditedData(prev => ({ ...prev, bio: e.target.value }))} />
                  ) : (
                    <p className={`text-sm leading-relaxed ${player.bio ? "text-white/80" : "text-white/40 italic"}`}>
                      {player.bio || "No bio yet."}
                    </p>
                  )}
                </Panel>
                <Panel title="Signature Heroes">
                  <div className="grid grid-cols-3 gap-2">
                    {heroNames.map(name => {
                      const heroData = findHeroByName(name);
                      return (
                        <div key={name} className="group relative min-w-0">
                          <div className="relative aspect-3/4 rounded-lg overflow-hidden border border-white/15 group-hover:border-amber-300/80 transition-colors">
                            {heroData?.videoSrc ? (
                              <video src={heroData.videoSrc} autoPlay loop muted playsInline className="w-full h-full object-cover" />
                            ) : heroData ? (
                              <img src={getHeroImageUrl(name)} alt={name} className="w-full h-full object-cover object-top" />
                            ) : (
                              <div className="w-full h-full bg-amber-900/20 grid place-items-center text-amber-200/60 text-sm font-bold">{name.slice(0, 2)}</div>
                            )}
                            <div className="absolute inset-0 bg-linear-to-t from-black/85 via-transparent to-transparent" />
                            <span className="absolute bottom-1 inset-x-1 text-center text-[10px] font-semibold text-white truncate">{name}</span>
                          </div>
                          {isEditMode && (
                            <button type="button" onClick={() => removeHero(name)} aria-label={`Remove ${name}`}
                              className="absolute top-1 right-1 w-5 h-5 bg-red-500 rounded-full grid place-items-center cursor-pointer">
                              <Minus className="w-3 h-3 text-white" />
                            </button>
                          )}
                        </div>
                      );
                    })}
                    {isEditMode && Array.from({ length: Math.max(0, 3 - editedHeroes.length) }).map((_, idx) => (
                      <button key={`add-${idx}`} type="button" onClick={() => setHeroPickerOpen(true)}
                        className="aspect-3/4 rounded-lg border-2 border-dashed border-amber-300/40 hover:border-amber-300 flex flex-col items-center justify-center gap-1 text-amber-200 cursor-pointer">
                        <Plus className="w-5 h-5" />
                        <span className="text-[10px] font-bold">Add hero</span>
                      </button>
                    ))}
                  </div>
                  {!isEditMode && heroNames.length === 0 && (
                    <p className="text-center text-white/40 text-xs italic py-4">No signature heroes set</p>
                  )}
                </Panel>

                
              </div>

              <Panel
                title="Matches"
                className="md:col-span-3 flex flex-col min-h-64 md:min-h-72"
                side={playerSeasons.length > 0 && (
                  <div className="flex flex-wrap justify-end gap-1">
                    {[null, ...new Set([...playerSeasons, ...getAvailableTournamentSeasons()])].map(season => (
                      <button key={season ?? "recent"} type="button" onClick={() => setSelectedSeason(season)}
                        aria-pressed={selectedSeason === season}
                        className={`h-5 px-2 rounded-full text-[10px] font-bold cursor-pointer transition-colors ${
                          selectedSeason === season ? "bg-amber-300 text-black" : "bg-white/10 text-white/75 hover:bg-white/20"
                        }`}>
                        {season === null ? "Recent" : `S${season}`}
                      </button>
                    ))}
                  </div>
                )}
              >
                {/* absolute inner box: the list scrolls, the card never grows with it */}
                <div className="relative flex-1 min-h-48">
                  <div className={`absolute inset-0 ${thinBar}`}>
                    {player.steamId ? (
                      <MatchHistory steamId={player.steamId} limit={20} season={selectedSeason} />
                    ) : (
                      <div className="h-full flex flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-white/15 text-center px-4">
                        <span className="text-3xl" aria-hidden>⚔️</span>
                        <p className="text-sm font-bold text-white/80">
                          {selectedSeason === null ? "No recent games yet" : `Season ${selectedSeason} matches`}
                        </p>
                        <p className="text-xs text-white/45">
                          {selectedSeason === null ? "Connect Steam to see recent games" : "Match data coming soon"}
                        </p>
                      </div>
                    )}
                  </div>
                </div>
              </Panel>
            </div>
          </div>
        </div>
      </Screen>

      {/* hero picker, centred over the page */}
      {isEditMode && heroPickerOpen && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/65 p-4" onClick={() => setHeroPickerOpen(false)}>
          <div className={`${glass} w-full max-w-sm p-4 bg-[#0a1018]/95`} onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-3">
              <h4 className="text-sm font-bold text-amber-200">Select a hero</h4>
              <button type="button" onClick={() => setHeroPickerOpen(false)} aria-label="Close" className="p-1 rounded-lg bg-white/10 cursor-pointer">
                <X className="w-4 h-4 text-white" />
              </button>
            </div>
            <input type="text" value={heroSearchTerm} autoFocus placeholder="Type hero name..." className={`${field} mb-3`}
              onChange={e => setHeroSearchTerm(e.target.value)} />
            <div className={`max-h-64 space-y-1 ${noBar}`}>
              {filteredHeroes.map(hero => (
                <button key={hero.id} type="button" onClick={() => addHero(hero.name)}
                  className="w-full flex items-center gap-3 p-2 hover:bg-amber-300/10 rounded-lg text-left cursor-pointer">
                  <span className="w-10 h-10 rounded-lg overflow-hidden border border-white/15 shrink-0">
                    {hero.videoSrc ? (
                      <video src={hero.videoSrc} autoPlay loop muted playsInline className="w-full h-full object-cover" />
                    ) : (
                      <img src={getHeroImageUrl(hero.name)} alt="" className="w-full h-full object-cover object-top"
                        onError={e => { e.currentTarget.style.display = "none"; }} />
                    )}
                  </span>
                  <span className="text-sm text-white font-medium">{hero.name}</span>
                </button>
              ))}
              {filteredHeroes.length === 0 && (
                <p className="text-center py-4 text-white/50 text-sm">No heroes found matching "{heroSearchTerm}"</p>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}