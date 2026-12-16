import { useEffect, useMemo, useRef, useState } from "react";
import { useReducedMotion } from "framer-motion";
import WaterCanvas from "./WaterCanvas";

/**
 * Box that contains all the water on the background picture, as fractions of the picture
 * (0 = left/top, 1 = right/bottom). Same meaning as WATER in Home.tsx.
 *   x         centre line of the water
 *   top       where the water starts
 *   bottom    where the water ends
 *   halfWidth how wide it is (half of it, each side of x)
 *   topWidth  how wide it is at the far end (passed to WaterCanvas)
 */
export interface WaterSpot {
  x: number;
  top: number;
  bottom: number;
  halfWidth: number;
  topWidth: number;
}

/** One patch of water as [x, y] points, in fractions of the picture. */
export type RiverPatch = [number, number][];

/** Size of the picture after `cover` cropping, so the water can be pinned to a spot on it. */
function useCoverSize(src: string) {
  const ref = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);

  useEffect(() => {
    const box = ref.current;
    if (!box) return;
    const img = new Image();
    const measure = () => {
      if (!img.naturalWidth) return;
      const scale = Math.max(box.offsetWidth / img.naturalWidth, box.offsetHeight / img.naturalHeight);
      setSize({
        width: Math.round(img.naturalWidth * scale),
        height: Math.round(img.naturalHeight * scale),
      });
    };
    img.onload = measure;
    img.src = src;
    const ro = new ResizeObserver(measure);
    ro.observe(box);
    return () => {
      img.onload = null;
      ro.disconnect();
    };
  }, [src]);

  return [ref, size] as const;
}

/** A soft-edged mask in the shape of the river, sized to the picture. */
function useRiverMask(outline: RiverPatch[] | undefined, size: { width: number; height: number } | null) {
  return useMemo(() => {
    if (!outline || !size) return undefined;
    const { width: w, height: h } = size;
    const patches = outline
      .map((patch) => `<polygon points="${patch.map(([x, y]) => `${(x * w).toFixed(1)},${(y * h).toFixed(1)}`).join(" ")}"/>`)
      .join("");
    const blur = Math.max(1.5, w * 0.002); // a thin soft edge so the water melts into the bank
    const svg =
      `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">` +
      `<defs><filter id="b" x="-5%" y="-5%" width="110%" height="110%"><feGaussianBlur stdDeviation="${blur}"/></filter></defs>` +
      `<g fill="#fff" filter="url(#b)">${patches}</g></svg>`;
    return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
  }, [outline, size]);
}

interface WaterBackdropProps {
  src: string;
  /** Box that contains the whole river. */
  water: WaterSpot;
  /** The river's shape, one list of points per patch of water. The water is cut to it. */
  outline?: RiverPatch[];
  /** CSS filter to recolour the water, e.g. "hue-rotate(135deg) saturate(.8)". */
  tint?: string;
  /** How strongly the water shows through, 0 to 1. */
  opacity?: number;
  /** CSS blend mode against the picture underneath. */
  blend?: React.CSSProperties["mixBlendMode"];
}

/**
 * Full-bleed background picture with the live 3D water on top of it.
 * Drop it as the first child of a `relative`/`fixed` container; it fills that container.
 * The water is decorative here (no clicks), so it never blocks the page content.
 */
export default function WaterBackdrop({
  src,
  water,
  outline,
  tint,
  opacity = 1,
  blend = "normal",
}: WaterBackdropProps) {
  const reduceMotion = useReducedMotion();
  const [bgRef, bgSize] = useCoverSize(src);
  const mask = useRiverMask(outline, bgSize);

  // With no outline, fade the edges of the box instead so it never shows as a rectangle.
  const feather = "radial-gradient(ellipse 50% 50% at 50% 50%, #000 55%, transparent 100%)";
  const maskImage = mask ?? feather;
  const maskSize = mask ? "100% 100%" : undefined;

  return (
    <>
      <div
        ref={bgRef}
        className="absolute inset-0 bg-cover bg-center"
        style={{ backgroundImage: `url('${src}')` }}
      />

      <div aria-hidden className="absolute inset-0 pointer-events-none">
        {bgSize && (
          // The mask, tint, opacity and blend all sit on this one element, so the water
          // blends with the picture underneath instead of being boxed off from it.
          <div
            className="absolute left-1/2 top-1/2"
            style={{
              ...bgSize,
              translate: "-50% -50%",
              filter: tint,
              opacity,
              mixBlendMode: blend,
              maskImage,
              WebkitMaskImage: maskImage,
              maskSize,
              WebkitMaskSize: maskSize,
              maskRepeat: "no-repeat",
              WebkitMaskRepeat: "no-repeat",
            }}
          >
            <div
              className="absolute"
              style={{
                left: `${(water.x - water.halfWidth) * 100}%`,
                top: `${water.top * 100}%`,
                width: `${water.halfWidth * 2 * 100}%`,
                height: `${(water.bottom - water.top) * 100}%`,
              }}
            >
              <WaterCanvas topWidth={water.topWidth} animate={!reduceMotion} />
            </div>
          </div>
        )}
      </div>
    </>
  );
}