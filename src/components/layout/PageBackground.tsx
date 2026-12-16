import type { ReactNode } from "react";

interface PageBackgroundProps {
  children: ReactNode;
  /**
   * "none" draws only a plain dark base. Use it for pages that paint their own
   * full-screen background (Home and Rules now do), so the layers below are not
   * loaded, blended and animated behind a page that completely covers them.
   */
  type: "home" | "roshan" | "default" | "none";
  homeBackgrounds?: string[];
  currentHomeIndex?: number;
  roshanBackgrounds?: string[];
  currentRoshanIndex?: number;
}

export default function PageBackground({
  children,
  type,
  homeBackgrounds = [],
  currentHomeIndex = 0,
  roshanBackgrounds = [],
  currentRoshanIndex = 0,
}: PageBackgroundProps) {
  return (
    // `isolate` gives this tree its own stacking context, so the background layers can
    // never slip behind an opaque background on a parent wrapper, whatever the layout is.
    <div className="relative isolate">
      {/* All background layers are decorative: hidden from screen readers, never catch clicks. */}
      <div aria-hidden className="pointer-events-none fixed inset-0 z-0">
        {type === "none" && <div className="absolute inset-0 bg-[#04060a]" />}

        {/* Home */}
        {type === "home" && (
          <>
            {homeBackgrounds.map((bg, index) => (
              <div
                key={bg}
                className="absolute inset-0 bg-cover bg-center bg-no-repeat transition-opacity duration-2000 ease-in-out will-change-[opacity]"
                style={{
                  backgroundImage: `url(${bg})`,
                  opacity: index === currentHomeIndex ? 0.6 : 0,
                }}
              />
            ))}

            <div className="absolute inset-0 bg-linear-to-br from-slate-900/60 via-slate-800/40 to-slate-900/70" />
            <div className="absolute inset-0 bg-linear-to-t from-black/50 via-transparent to-black/30" />
            <div className="absolute inset-0 bg-linear-to-r from-blue-900/20 via-transparent to-red-900/20" />

            {/* Subtle breathing overlay; skipped for people who prefer reduced motion */}
            <div className="absolute inset-0 opacity-30">
              <div
                className="absolute inset-0 bg-linear-to-br from-cyan-500/10 via-transparent to-orange-500/10 motion-safe:animate-pulse"
                style={{ animationDuration: "4s" }}
              />
            </div>
          </>
        )}

        {/* Roshan (Rules-style pages) */}
        {type === "roshan" && (
          <>
            {roshanBackgrounds.map((bg, index) => (
              <div
                key={bg}
                className="absolute inset-0 bg-cover bg-center bg-no-repeat transition-opacity duration-1500 ease-in-out will-change-[opacity]"
                style={{
                  backgroundImage: `url(${bg})`,
                  opacity: index === currentRoshanIndex ? 1 : 0,
                }}
              />
            ))}
            {/* Dark overlay for readability */}
            <div className="absolute inset-0 bg-black/70" />
          </>
        )}

        {/* Default (other pages) */}
        {type === "default" && <div className="absolute inset-0 bg-linear-to-br from-slate-900 via-slate-800 to-slate-900" />}
      </div>

      {/* Content */}
      <div className="relative z-10">{children}</div>
    </div>
  );
}