// src/hooks/useAuctionSound.ts
import { useCallback, useEffect, useRef, useState } from "react";

/*
 * Auction sounds, made live with the Web Audio API, so there are no audio files to load.
 *
 *  gavel(power)  a wooden gavel on a sound block: click, wood resonance, body thump, small rebound
 *  tick(strong)  a woodblock tick for the countdown
 *  bid()         a bright "ding" when a new highest bid lands
 *  newLot()      a soft three-note chime when the next player comes on the block
 *  sold()        brass chord, sparkle and a crowd applause
 *  miss()        a low "no sale" tone when the hammer is cancelled by a new bid
 *
 * Browsers only allow sound after the visitor has clicked or pressed a key once, so the
 * audio engine starts on the first click. `running` tells the page whether that has happened.
 */

const STORAGE_KEY = "trr-auction-sound";

interface Engine {
  ctx: AudioContext;
  master: GainNode;
  reverb: ConvolverNode;
  noise: AudioBuffer;
}

const rand = (a: number, b: number) => a + Math.random() * (b - a);

function buildEngine(onState: (running: boolean) => void): Engine | null {
  const AC =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AC) return null;
  const ctx = new AC();

  // everything goes through a compressor so loud moments never clip
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -14;
  comp.knee.value = 18;
  comp.ratio.value = 6;
  comp.attack.value = 0.003;
  comp.release.value = 0.2;
  const master = ctx.createGain();
  master.gain.value = 0.8;
  master.connect(comp);
  comp.connect(ctx.destination);

  // a small hall: decaying noise as the impulse response
  const len = Math.floor(ctx.sampleRate * 1.1);
  const ir = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = ir.getChannelData(c);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2);
  }
  const reverb = ctx.createConvolver();
  reverb.buffer = ir;
  const wet = ctx.createGain();
  wet.gain.value = 0.22;
  reverb.connect(wet);
  wet.connect(master);

  // two seconds of white noise to cut clicks and claps from
  const noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const nd = noise.getChannelData(0);
  for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;

  ctx.onstatechange = () => onState(ctx.state === "running");
  return { ctx, master, reverb, noise };
}

/** Send a node to the speakers, plus a little to the room reverb. */
function send(e: Engine, node: AudioNode, wet: number) {
  node.connect(e.master);
  if (wet > 0) {
    const g = e.ctx.createGain();
    g.gain.value = wet;
    node.connect(g);
    g.connect(e.reverb);
  }
}

interface ToneOpts {
  freq: number;
  endFreq?: number;
  type?: OscillatorType;
  attack?: number;
  decay: number;
  gain: number;
  wet?: number;
  lowpass?: number;
}

/** One oscillator with a fast attack and an exponential fade. */
function tone(e: Engine, t: number, o: ToneOpts) {
  const { ctx } = e;
  const a = o.attack ?? 0.002;
  const osc = ctx.createOscillator();
  osc.type = o.type ?? "sine";
  osc.frequency.setValueAtTime(o.freq, t);
  if (o.endFreq) osc.frequency.exponentialRampToValueAtTime(o.endFreq, t + a + o.decay);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(o.gain, t + a);
  g.gain.exponentialRampToValueAtTime(0.0001, t + a + o.decay);
  if (o.lowpass) {
    const f = ctx.createBiquadFilter();
    f.type = "lowpass";
    f.frequency.value = o.lowpass;
    osc.connect(f);
    f.connect(g);
  } else {
    osc.connect(g);
  }
  send(e, g, o.wet ?? 0.2);
  osc.start(t);
  osc.stop(t + a + o.decay + 0.05);
}

interface BurstOpts {
  dur: number;
  freq: number;
  q?: number;
  type?: BiquadFilterType;
  gain: number;
  wet?: number;
}

/** A short filtered puff of noise: clicks, wood knocks, claps. */
function burst(e: Engine, t: number, o: BurstOpts) {
  const src = e.ctx.createBufferSource();
  src.buffer = e.noise;
  const f = e.ctx.createBiquadFilter();
  f.type = o.type ?? "bandpass";
  f.frequency.value = o.freq;
  f.Q.value = o.q ?? 1;
  const g = e.ctx.createGain();
  g.gain.setValueAtTime(o.gain, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + o.dur);
  src.connect(f);
  f.connect(g);
  send(e, g, o.wet ?? 0.2);
  src.start(t, Math.random() * 1.5);
  src.stop(t + o.dur + 0.02);
}

function gavelSound(e: Engine, t: number, p: number) {
  burst(e, t, { dur: 0.014, freq: 3200, q: 0.7, type: "highpass", gain: 0.55 * p, wet: 0.1 }); // the crack
  burst(e, t, { dur: 0.09, freq: 950, q: 5, gain: 0.35 * p, wet: 0.3 }); // wood ring
  tone(e, t, { freq: 195, endFreq: 170, attack: 0.001, decay: 0.11, gain: 0.7 * p, wet: 0.3 }); // block body
  tone(e, t, { freq: 410, endFreq: 360, decay: 0.08, gain: 0.38 * p, wet: 0.3 });
  tone(e, t, { freq: 760, endFreq: 700, decay: 0.05, gain: 0.22 * p, wet: 0.3 });
  tone(e, t, { freq: 92, endFreq: 55, attack: 0.001, decay: 0.2, gain: 0.8 * p, wet: 0.2 }); // table thump
  // the gavel bounces once
  burst(e, t + 0.105, { dur: 0.01, freq: 2800, q: 0.8, type: "highpass", gain: 0.18 * p, wet: 0.1 });
  tone(e, t + 0.105, { freq: 420, decay: 0.04, gain: 0.12 * p, wet: 0.2 });
}

function tickSound(e: Engine, t: number, strong: boolean) {
  tone(e, t, { freq: 1650, endFreq: 1250, type: "triangle", decay: 0.035, gain: strong ? 0.2 : 0.1, wet: 0.1 });
  burst(e, t, { dur: 0.01, freq: 4000, type: "highpass", gain: strong ? 0.12 : 0.06, wet: 0 });
}

function bidSound(e: Engine, t: number) {
  tone(e, t, { freq: 1318.5, decay: 0.45, gain: 0.2, wet: 0.35 });
  tone(e, t, { freq: 1975.5, decay: 0.3, gain: 0.12, wet: 0.35 });
  tone(e, t, { freq: 2637, decay: 0.18, gain: 0.05, wet: 0.35 });
  burst(e, t, { dur: 0.012, freq: 5000, type: "highpass", gain: 0.08, wet: 0 });
}

function newLotSound(e: Engine, t: number) {
  [[659.25, 0], [987.77, 0.11], [1318.5, 0.22]].forEach(([f, d]) =>
    tone(e, t + d, { freq: f, type: "triangle", attack: 0.005, decay: 0.55, gain: 0.13, wet: 0.4 }),
  );
}

function missSound(e: Engine, t: number) {
  tone(e, t, { freq: 233, endFreq: 174, type: "square", decay: 0.28, gain: 0.05, wet: 0.15, lowpass: 900 });
}

/** A room full of people clapping: many short filtered noise bursts, densest at the start, fading out. */
function applause(e: Engine, t: number, dur: number) {
  // the murmur underneath
  const src = e.ctx.createBufferSource();
  src.buffer = e.noise;
  src.loop = true;
  const bp = e.ctx.createBiquadFilter();
  bp.type = "bandpass";
  bp.frequency.value = 1800;
  bp.Q.value = 0.5;
  const bed = e.ctx.createGain();
  bed.gain.setValueAtTime(0.0001, t);
  bed.gain.exponentialRampToValueAtTime(0.06, t + 0.3);
  bed.gain.setValueAtTime(0.06, t + dur * 0.5);
  bed.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.5);
  src.connect(bp);
  bp.connect(bed);
  send(e, bed, 0.35);
  src.start(t);
  src.stop(t + dur + 0.6);

  // the individual claps
  for (let i = 0; i < 140; i++) {
    const at = dur * Math.pow(Math.random(), 1.6);
    burst(e, t + at, {
      dur: rand(0.015, 0.04),
      freq: rand(1200, 3800),
      q: rand(0.8, 2),
      gain: rand(0.05, 0.16) * (1 - (at / dur) * 0.7),
      wet: 0.35,
    });
  }
}

function soldSound(e: Engine, t: number) {
  const { ctx } = e;
  // brass chord: two slightly detuned saws per note, filter opening as it swells
  [523.25, 659.25, 783.99, 1046.5].forEach(f => {
    [-6, 6].forEach(detune => {
      const osc = ctx.createOscillator();
      osc.type = "sawtooth";
      osc.frequency.value = f;
      osc.detune.value = detune;
      const lp = ctx.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.setValueAtTime(500, t);
      lp.frequency.exponentialRampToValueAtTime(2600, t + 0.25);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.05, t + 0.04);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 1.2);
      osc.connect(lp);
      lp.connect(g);
      send(e, g, 0.3);
      osc.start(t);
      osc.stop(t + 1.3);
    });
  });
  // sparkle on top
  [1046.5, 1318.5, 1568, 2093].forEach((f, i) =>
    tone(e, t + 0.08 + i * 0.07, { freq: f, type: "triangle", decay: 0.6, gain: 0.08, wet: 0.45 }),
  );
  applause(e, t + 0.15, 3.4);
}

export function useAuctionSound() {
  const engine = useRef<Engine | null>(null);
  const [running, setRunning] = useState(false);
  const [muted, setMuted] = useState(() => {
    try {
      return localStorage.getItem(STORAGE_KEY) === "off";
    } catch {
      return false;
    }
  });
  const mutedRef = useRef(muted);

  useEffect(() => {
    mutedRef.current = muted;
  }, [muted]);

  const unlock = useCallback(() => {
    if (!engine.current) engine.current = buildEngine(setRunning);
    const ctx = engine.current?.ctx;
    if (ctx && ctx.state === "suspended") void ctx.resume();
    if (ctx) setRunning(ctx.state === "running");
  }, []);

  // the first click or key press switches the audio on
  useEffect(() => {
    const h = () => unlock();
    window.addEventListener("pointerdown", h);
    window.addEventListener("keydown", h);
    return () => {
      window.removeEventListener("pointerdown", h);
      window.removeEventListener("keydown", h);
      engine.current?.ctx.close().catch(() => {});
      engine.current = null;
    };
  }, [unlock]);

  const play = useCallback((fn: (e: Engine, t: number) => void) => {
    const e = engine.current;
    if (mutedRef.current || !e || e.ctx.state !== "running") return;
    fn(e, e.ctx.currentTime + 0.01);
  }, []);

  const gavel = useCallback((power = 1) => play((e, t) => gavelSound(e, t, power)), [play]);
  const tick = useCallback((strong = false) => play((e, t) => tickSound(e, t, strong)), [play]);
  const bid = useCallback(() => play(bidSound), [play]);
  const newLot = useCallback(() => play(newLotSound), [play]);
  const sold = useCallback(() => play(soldSound), [play]);
  const miss = useCallback(() => play(missSound), [play]);

  const toggleMute = useCallback(() => {
    unlock();
    setMuted(m => {
      const next = !m;
      try {
        localStorage.setItem(STORAGE_KEY, next ? "off" : "on");
      } catch {
        /* private mode: the choice just isn't remembered */
      }
      return next;
    });
  }, [unlock]);

  return { muted, running, toggleMute, gavel, tick, bid, newLot, sold, miss };
}