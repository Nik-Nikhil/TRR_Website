import { useCallback, useEffect, useRef, useState } from "react";

/*
 * Ambient river and storm sound, generated with the Web Audio API, so there is no audio
 * file to download: a soft rushing bed, a trickling babble, a few bright sparkles, faint
 * wind, the occasional water drop and thunder with each lightning strike.
 *
 * Browsers block sound until the visitor interacts with the page, so it starts off and a
 * button turns it on. The choice is remembered; if it was on last time, it starts again
 * on the first click, tap or key press.
 *
 * Any button that calls toggle() should have the data-sound-toggle attribute.
 */

const STORAGE_KEY = "trr-ambient-sound";

const VOLUME = 0.25; // overall loudness, 0 to 1
const THUNDER = 3; // thunder loudness compared with the river

type AudioCtor = typeof AudioContext;

function getAudioContext(): AudioCtor | null {
  if (typeof window === "undefined") return null;
  return window.AudioContext ?? (window as unknown as { webkitAudioContext?: AudioCtor }).webkitAudioContext ?? null;
}

function readPreference(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEY) === "on";
  } catch {
    return false;
  }
}

function makeNoise(ctx: AudioContext, seconds: number, brown: boolean) {
  const length = Math.floor(ctx.sampleRate * seconds);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let last = 0;
  for (let i = 0; i < length; i++) {
    const white = Math.random() * 2 - 1;
    if (brown) {
      last = (last + 0.02 * white) / 1.02;
      data[i] = last * 3.5;
    } else {
      data[i] = white;
    }
  }
  return buffer;
}

function buildAmbience(ctx: AudioContext) {
  const master = ctx.createGain();
  master.gain.value = 0;
  master.connect(ctx.destination);

  const stoppers: Array<() => void> = [];
  const loop = (buffer: AudioBuffer) => {
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    src.start();
    stoppers.push(() => {
      try {
        src.stop();
      } catch {
        /* already stopped */
      }
    });
    return src;
  };
  // A slow oscillator that nudges a parameter up and down, so the water never sounds static.
  const lfo = (frequency: number, depth: number, target: AudioParam) => {
    const osc = ctx.createOscillator();
    osc.frequency.value = frequency;
    const amount = ctx.createGain();
    amount.gain.value = depth;
    osc.connect(amount);
    amount.connect(target);
    osc.start();
    stoppers.push(() => {
      try {
        osc.stop();
      } catch {
        /* already stopped */
      }
    });
  };

  const brown = makeNoise(ctx, 6, true);
  const white = makeNoise(ctx, 4, false);

  // 1. Rushing bed: low, soft, slowly swelling.
  {
    const lowpass = ctx.createBiquadFilter();
    lowpass.type = "lowpass";
    lowpass.frequency.value = 700;
    const gain = ctx.createGain();
    gain.gain.value = 0.55;
    loop(brown).connect(lowpass);
    lowpass.connect(gain);
    gain.connect(master);
    lfo(0.17, 0.15, gain.gain);
    lfo(0.05, 120, lowpass.frequency);
  }

  // 2. Trickling babble over the stones.
  {
    const band = ctx.createBiquadFilter();
    band.type = "bandpass";
    band.frequency.value = 2200;
    band.Q.value = 1.2;
    const gain = ctx.createGain();
    gain.gain.value = 0.05;
    loop(white).connect(band);
    band.connect(gain);
    gain.connect(master);
    lfo(0.35, 700, band.frequency);
    lfo(0.8, 0.02, gain.gain);
  }

  // 3. Bright sparkle on the surface.
  {
    const highpass = ctx.createBiquadFilter();
    highpass.type = "highpass";
    highpass.frequency.value = 5000;
    const gain = ctx.createGain();
    gain.gain.value = 0.012;
    loop(white).connect(highpass);
    highpass.connect(gain);
    gain.connect(master);
    lfo(0.45, 0.006, gain.gain);
  }

  // 4. Faint wind through the valley.
  {
    const band = ctx.createBiquadFilter();
    band.type = "bandpass";
    band.frequency.value = 350;
    band.Q.value = 0.7;
    const gain = ctx.createGain();
    gain.gain.value = 0.07;
    loop(brown).connect(band);
    band.connect(gain);
    gain.connect(master);
    lfo(0.07, 0.05, gain.gain);
  }

  // 5. Now and then, a drop of water.
  let dripTimer = 0;
  const drip = () => {
    dripTimer = window.setTimeout(drip, 350 + Math.random() * 1400);
    if (ctx.state !== "running") return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const start = 600 + Math.random() * 900;
    osc.type = "sine";
    osc.frequency.setValueAtTime(start, now);
    osc.frequency.exponentialRampToValueAtTime(start * 2.2, now + 0.08);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.05, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
    osc.connect(gain);
    gain.connect(master);
    osc.start(now);
    osc.stop(now + 0.2);
  };
  dripTimer = window.setTimeout(drip, 600);

  // 6. Thunder rolling in from the Dire side (the right speaker).
  let thunderTimer = 0;
  const thunderBus = ctx.createGain();
  thunderBus.gain.value = THUNDER;
  // the limiter stops loud claps from crackling
  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -10;
  limiter.ratio.value = 12;
  thunderBus.connect(limiter);
  limiter.connect(master);
  const burst = (buffer: AudioBuffer, type: BiquadFilterType, from: number, to: number, peak: number, attack: number, length: number) => {
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.setValueAtTime(from, now);
    filter.frequency.exponentialRampToValueAtTime(to, now + length);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(peak, now + attack);
    // a second swell, so it rumbles instead of just fading
    gain.gain.exponentialRampToValueAtTime(peak * 0.25, now + length * 0.3);
    gain.gain.exponentialRampToValueAtTime(peak * 0.55, now + length * 0.45);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + length);
    src.connect(filter);
    filter.connect(gain);
    if (ctx.createStereoPanner) {
      const pan = ctx.createStereoPanner();
      pan.pan.value = 0.55;
      gain.connect(pan);
      pan.connect(thunderBus);
    } else {
      gain.connect(thunderBus);
    }
    src.start(now);
    src.stop(now + length);
  };
  // Plays on every lightning strike (Home.tsx sends the "trr-lightning" event).
  const thunder = () => {
    if (ctx.state !== "running") return;
    // thunder follows the flash by a moment
    thunderTimer = window.setTimeout(() => {
      burst(white, "highpass", 2500, 900, 0.35, 0.01, 0.4); // crack
      burst(white, "lowpass", 1600, 150, 0.7, 0.05, 2.4); // body
      burst(brown, "lowpass", 900, 90, 1.5, 0.1, 3.2); // rumble
    }, 120);
  };
  window.addEventListener("trr-lightning", thunder);

  const stopTimers = () => {
    window.clearTimeout(dripTimer);
    window.clearTimeout(thunderTimer);
    window.removeEventListener("trr-lightning", thunder);
  };

  return {
    master,
    stopTimers,
    dispose: () => {
      stopTimers();
      stoppers.forEach((stop) => stop());
    },
  };
}

export function useWaterSound() {
  const [enabled, setEnabled] = useState(readPreference);
  const ctxRef = useRef<AudioContext | null>(null);
  // true when the click in progress is the one that unblocks the sound, so it must not mute it
  const unblocking = useRef(false);
  const supported = getAudioContext() !== null;

  useEffect(() => {
    const Ctor = getAudioContext();
    if (!enabled || !Ctor) return;

    const ctx = new Ctor();
    ctxRef.current = ctx;
    const engine = buildAmbience(ctx);
    const resume = () => {
      if (ctx.state === "suspended") void ctx.resume();
    };
    resume();
    engine.master.gain.setTargetAtTime(VOLUME, ctx.currentTime, 0.9);

    // If the sound was on last visit, wait for the first interaction to start it.
    const onGesture = (e: Event) => {
      const onToggle = e.target instanceof Element && e.target.closest("[data-sound-toggle]");
      if (onToggle && ctx.state === "suspended") unblocking.current = true;
      resume();
    };
    const gestures = ["pointerdown", "keydown", "touchstart"] as const;
    gestures.forEach((name) => window.addEventListener(name, onGesture));
    const onVisibility = () => {
      if (document.hidden) void ctx.suspend();
      else resume();
    };
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      ctxRef.current = null;
      gestures.forEach((name) => window.removeEventListener(name, onGesture));
      document.removeEventListener("visibilitychange", onVisibility);
      // Fade out, then shut everything down.
      engine.stopTimers();
      engine.master.gain.setTargetAtTime(0, ctx.currentTime, 0.1);
      window.setTimeout(() => {
        engine.dispose();
        void ctx.close();
      }, 500);
    };
  }, [enabled]);

  const toggle = useCallback(() => {
    if (unblocking.current) {
      unblocking.current = false;
      void ctxRef.current?.resume();
      return;
    }
    setEnabled((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(STORAGE_KEY, next ? "on" : "off");
      } catch {
        /* storage unavailable */
      }
      return next;
    });
  }, []);

  return { enabled, toggle, supported };
}