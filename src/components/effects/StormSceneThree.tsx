import { useEffect, useRef } from 'react';
import * as THREE from 'three';

/*
 * StormSceneThree — living storm version of /21.jpg
 * Stronger, more visible rain + water + lightning
 */

const IMG_W = 2576;
const IMG_H = 1449;
type Pt = [number, number];

const rand = (a: number, b: number) => a + Math.random() * (b - a);

function jag(a: Pt, b: Pt, offset: number): Pt[] {
  if (offset < 2) return [a, b];
  const m: Pt = [
    (a[0] + b[0]) / 2 + rand(-offset, offset),
    (a[1] + b[1]) / 2 + rand(-offset, offset) * 0.4,
  ];
  return [...jag(a, m, offset / 2), ...jag(m, b, offset / 2).slice(1)];
}

const VERT = /* glsl */ `
void main() {
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

const FRAG = /* glsl */ `
uniform sampler2D uTex;
uniform vec2  uRes;
uniform vec2  uCover;
uniform float uTime;
uniform float uFlash;
uniform float uDpr;
uniform vec3  uPtr[8];

const float ASPECT  = 1.7777;
const float HORIZON = 0.32;

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
    mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
    f.y
  );
}
float fbm(vec2 p) {
  float v = 0.0, a = 0.5;
  for (int i = 0; i < 4; i++) {
    v += a * noise(p);
    p *= 2.03;
    a *= 0.5;
  }
  return v;
}
float blob(vec2 f, vec2 c, float r) {
  vec2 d = (f - c) * vec2(ASPECT, 1.0);
  return exp(-dot(d, d) / (r * r));
}

// stronger rain-drop rings
vec2 dropRipples(vec2 p, float t) {
  vec2 g = vec2(0.0);
  for (int layer = 0; layer < 2; layer++) {
    float sc = layer == 0 ? 1.0 : 2.4;
    vec2 q = p * sc + float(layer) * 17.0;
    vec2 id = floor(q);
    vec2 fr = fract(q) - 0.5;
    float h = hash(id + float(layer) * 3.1);
    float dropOn = step(0.38, hash(id + 4.4));   // ← renamed from "active"
    vec2 off = (vec2(hash(id + 7.3), hash(id + 1.9)) - 0.5) * 0.55;
    float life = fract(t / (1.4 + h * 1.2) + h);
    vec2 d = fr - off;
    float r = length(d) + 1e-4;
    float rad = life * 0.62;
    float w = exp(-pow((r - rad) / 0.045, 2.0));
    float amp = (1.0 - life) * (1.0 - life) * dropOn;
    g += d / r * cos((r - rad) * 38.0) * w * amp * (layer == 0 ? 1.15 : 0.8);
  }
  return g;
}

vec2 waterGrad(vec2 p, float t) {
  vec2 g = vec2(0.0);
  g += vec2( 0.80,  0.60) * cos(dot(p, vec2( 0.80,  0.60)) * 2.0 + t * 1.15) * 0.38;
  g += vec2(-0.50,  0.85) * cos(dot(p, vec2(-0.50,  0.85)) * 3.5 + t * 1.6) * 0.28;
  g += vec2( 0.20, -0.98) * cos(dot(p, vec2( 0.20, -0.98)) * 6.0 - t * 2.2) * 0.18;
  g += (vec2(noise(p * 2.1 + t * 0.28), noise(p * 2.1 + 9.7 - t * 0.28)) - 0.5) * 0.48;
  g += dropRipples(p, t);
  return g;
}

vec2 pointerGrad(vec2 f, float t) {
  vec2 g = vec2(0.0);
  for (int i = 0; i < 8; i++) {
    vec3 P = uPtr[i];
    float age = t - P.z;
    if (age < 0.0 || age > 2.8) continue;
    vec2 dd = (f - P.xy) * vec2(ASPECT, 1.0);
    dd.y /= 0.48;
    float r = length(dd) + 1e-4;
    float rad = age * 0.24;
    float w = exp(-pow((r - rad) / 0.038, 2.0));
    g += dd / r * cos((r - rad) * 85.0) * w * (1.0 - age / 2.8) * 1.9;
  }
  return g;
}

// denser, more visible rain
float rainLayer(vec2 p, float t, float cell, float len, float speed, float seed) {
  float cx = floor(p.x / cell);
  float fx = p.x / cell - cx;
  float r1 = hash(vec2(cx, seed));
  float r2 = hash(vec2(cx, seed + 13.7));
  float r3 = hash(vec2(cx, seed + 5.1));
  if (r1 < 0.48) return 0.0;               // more drops
  float cyc = fract(p.y / len - t * speed * (0.9 + 0.35 * r2) + r2 * 7.0);
  float streak = pow(cyc, 32.0);
  float dx = abs(fx - (0.25 + 0.5 * r3)) * cell;
  return streak * (1.0 - smoothstep(0.2, 0.95, dx));
}

void main() {
  float t = uTime;
  vec2 s = gl_FragCoord.xy / uRes;
  vec2 iuv = (s - 0.5) * uCover + 0.5;

  // small shake on flash
  iuv += vec2(sin(t * 91.0), cos(t * 77.0)) * 0.0022 * uFlash;

  vec2 f = vec2(iuv.x, 1.0 - iuv.y); // top-down

  // ── water mask (tuned for the current crop) ──
  float water = smoothstep(0.34, 0.42, f.y);
  float shore = smoothstep(-0.02, 0.05, f.y - (0.97 - (f.x - 0.42) * 0.55)) * smoothstep(0.38, 0.52, f.x);
  float bodyL = 1.0 - smoothstep(0.78, 1.05, length((f - vec2(0.28, 0.50)) / vec2(0.14, 0.34)));
  float bodyR = 1.0 - smoothstep(0.78, 1.05, length((f - vec2(0.74, 0.23)) / vec2(0.10, 0.21)));
  float reeds = smoothstep(0.82, 0.90, f.x) * smoothstep(0.38, 0.52, f.y);
  float wm = water * (1.0 - shore) * (1.0 - bodyL) * (1.0 - bodyR) * (1.0 - reeds);

  // ── perspective refraction ──
  float d = max(f.y - HORIZON, 0.04);
  vec2 pw = vec2((f.x - 0.5) * ASPECT / d, 0.5 / d) * 1.85;
  vec2 g = waterGrad(pw, t) + pointerGrad(f, t);
  float amp = clamp(d * 2.8, 0.3, 1.25);
  vec2 off = g * vec2(1.0, 0.58) * 0.0062 * amp * wm;
  vec2 tuv = iuv + vec2(off.x, -off.y);
  vec3 base = texture2D(uTex, tuv).rgb;
  float lum = dot(base, vec3(0.25, 0.45, 0.30));

  vec3 add = vec3(0.0);

  // light-aware glints
  float slope = length(g) * wm;
  float glint = smoothstep(0.4, 1.05, slope) * smoothstep(0.22, 0.68, lum) * 1.55;
  float spark = smoothstep(0.86, 1.0, noise(pw * 3.1 + vec2(t * 0.42, -t * 0.58))) * smoothstep(0.22, 0.58, lum) * wm;
  add += vec3(0.5, 0.88, 1.0) * (glint + spark * 0.85);

  // bloom (cyan armour + red gem)
  vec3 bloomC = vec3(0.0);
  float bloomR = 0.0;
  for (int i = 0; i < 8; i++) {
    float a = float(i) * 0.7854 + 0.28;
    vec2 dir = vec2(cos(a), sin(a));
    for (int j = 0; j < 2; j++) {
      float r = j == 0 ? 0.008 : 0.022;
      vec3 c = texture2D(uTex, tuv + dir * vec2(r, r * ASPECT)).rgb;
      float l = max(dot(c, vec3(0.25, 0.45, 0.30)) - 0.40, 0.0);
      bloomC += c * l * (j == 0 ? 2.4 : 3.4);
      bloomR += max(c.r - max(c.g, c.b) - 0.09, 0.0) * (c.r + 0.25) * (j == 0 ? 1.1 : 1.6);
    }
  }
  bloomC /= 16.0;
  bloomR /= 16.0;
  float pulse = 0.5 + 0.5 * sin(t * 1.85);
  add += bloomC * (1.0 + 0.4 * pulse + uFlash * 1.8);
  add += vec3(1.0, 0.22, 0.28) * bloomR * (2.4 + 1.3 * sin(t * 2.25) + uFlash * 3.2);

  // red pulse on gem / tassels
  float redM = smoothstep(0.11, 0.33, base.r - max(base.g, base.b));
  add += vec3(1.0, 0.24, 0.28) * redM * (0.22 + 0.16 * sin(t * 2.25) + uFlash * 0.55);

  // energy veins
  float gm = smoothstep(0.42, 0.82, lum) * (1.0 - wm);
  float n = noise(f * vec2(88.0, 48.0) + vec2(0.0, t * 2.6));
  float veins = smoothstep(0.055, 0.0, abs(n - 0.5)) * gm * (0.35 + uFlash * 1.5);
  float sweep = smoothstep(0.92, 1.0, sin(f.y * 52.0 - t * 3.1 + noise(f * 13.0) * 5.0)) * gm * 0.4;
  add += vec3(0.42, 0.92, 1.0) * (veins + sweep);

  // soft light pools
  float br = 0.5 + 0.5 * sin(t * 1.65);
  add += vec3(0.28, 0.78, 1.0) * blob(f, vec2(0.745, 0.255), 0.075) * (0.26 + 0.16 * br + uFlash * 0.55);
  add += vec3(0.22, 0.72, 1.0) * blob(f, vec2(0.74, 0.20), 0.18) * (0.11 + 0.06 * sin(t * 0.9) + uFlash * 0.25);
  add += vec3(0.22, 0.88, 0.95) * blob(f, vec2(0.735, 0.44), 0.14) * (0.12 + 0.06 * sin(t * 1.3 + 1.0) + uFlash * 0.22) * (1.0 - bodyR);
  add += vec3(1.0, 0.22, 0.28) * blob(f, vec2(0.33, 0.50), 0.038) * (0.35 + 0.24 * sin(t * 2.25) + uFlash * 0.75);
  add += vec3(0.32, 0.82, 1.0) * blob(f, vec2(0.455, 0.29), 0.032) * (0.34 + 0.22 * sin(t * 3.0) + uFlash * 0.65);
  add += vec3(0.32, 0.82, 1.0) * blob(f, vec2(0.205, 0.70), 0.042) * (0.25 + 0.16 * sin(t * 2.6 + 2.0) + uFlash * 0.55);
  add += vec3(0.22, 0.92, 0.68) * blob(f, vec2(0.22, 0.84), 0.14) * (0.12 + 0.06 * sin(t * 1.1));

  // mist
  float band = smoothstep(0.28, 0.48, f.y) * (1.0 - smoothstep(0.72, 0.96, f.y));
  float mist = fbm(vec2(f.x * 2.9 + t * 0.014, f.y * 5.8 - t * 0.02));
  add += vec3(0.06, 0.18, 0.28) * mist * band * 0.55 * (1.0 - bodyL * 0.65) + vec3(0.05, 0.12, 0.22) * uFlash * band * 0.45;

  // lightning flash + reflection
  add += vec3(0.12, 0.18, 0.42) * uFlash * (1.0 - f.y * 0.48);
  add += vec3(0.22, 0.38, 0.75) * uFlash * wm * (slope * 0.65 + 0.18);

  // screen blend
  vec3 col = 1.0 - (1.0 - base) * (1.0 - clamp(add, 0.0, 1.0));
  col *= 1.0 + uFlash * 0.28;

  // denser rain (three layers)
  vec2 pp = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y) / uDpr;
  pp.x += pp.y * 0.11;
  float rain =
      rainLayer(pp, t, 4.5, 680.0, 1.7, 1.0) * 0.14 +
      rainLayer(pp, t, 7.5, 500.0, 2.5, 2.0) * 0.22 +
      rainLayer(pp, t, 12.0, 400.0, 3.8, 3.0) * 0.32;
  col += vec3(0.75, 0.88, 1.0) * rain * (1.0 + uFlash * 2.8);

  gl_FragColor = vec4(col, 1.0);
}
`;

interface Props {
  lightRef: React.RefObject<HTMLDivElement | null>;
  shade: string;
  src?: string;
}

export default function StormSceneThree({ lightRef, shade, src = '/21.jpg' }: Props) {
  const threeRef = useRef<HTMLDivElement>(null);
  const overlayRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const host = threeRef.current;
    const overlay = overlayRef.current;
    const oc = overlay?.getContext('2d');
    if (!host || !overlay || !oc) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        alpha: true,
        antialias: false,
        powerPreference: 'high-performance',
      });
    } catch {
      return;
    }

    renderer.setClearColor(0x000000, 0);
    const threeCanvas = renderer.domElement;
    threeCanvas.style.cssText =
      'position:absolute;inset:0;width:100%;height:100%;display:block;pointer-events:none;';
    host.appendChild(threeCanvas);

    const scene = new THREE.Scene();
    const camera = new THREE.Camera();

    const ptr = Array.from({ length: 8 }, () => new THREE.Vector3(0, 0, -100));
    const uniforms = {
      uTex: { value: null as THREE.Texture | null },
      uRes: { value: new THREE.Vector2(1, 1) },
      uCover: { value: new THREE.Vector2(1, 1) },
      uTime: { value: 0 },
      uFlash: { value: 0 },
      uDpr: { value: 1 },
      uPtr: { value: ptr },
    };

    const material = new THREE.ShaderMaterial({
      uniforms,
      vertexShader: VERT,
      fragmentShader: FRAG,
      depthTest: false,
      depthWrite: false,
    });

    const geometry = new THREE.PlaneGeometry(2, 2);
    const quad = new THREE.Mesh(geometry, material);
    quad.frustumCulled = false;
    scene.add(quad);

    // 2D lightning state
    let w2 = 0,
      h2 = 0,
      s2 = 1,
      ox2 = 0,
      oy2 = 0;
    const P2 = (fx: number, fy: number): Pt => [ox2 + fx * IMG_W * s2, oy2 + fy * IMG_H * s2];

    type Bolt = { paths: { pts: Pt[]; width: number }[]; origin: Pt; age: number };
    let bolt: Bolt | null = null;
    let boltWait = rand(1200, 2800);
    let flash = 0;
    let ptrIdx = 0;
    let lastPointer = 0;
    const cover = new THREE.Vector2(1, 1);

    const strike = (): Bolt => {
      const onSpirit = Math.random() < 0.7;
      const fx = onSpirit ? 0.74 : Math.random() < 0.5 ? rand(0.04, 0.26) : rand(0.86, 0.97);
      const origin: Pt = [P2(fx + rand(-0.04, 0.04), 0)[0], 0];
      const end = P2(fx + rand(-0.02, 0.02), onSpirit ? 0.08 : rand(0.20, 0.30));
      const main = jag(origin, end, w2 * 0.055);
      const paths = [{ pts: main, width: 2.8 }];
      for (let i = 0; i < 7; i++) {
        const from = main[Math.floor(rand(main.length * 0.12, main.length * 0.78))];
        const to: Pt = [from[0] + rand(-0.12, 0.12) * w2, from[1] + rand(0.04, 0.2) * h2];
        paths.push({ pts: jag(from, to, w2 * 0.018), width: rand(0.6, 1.2) });
      }
      return { paths, origin, age: 0 };
    };

    const strokePath = (pts: Pt[], width: number, color: string) => {
      oc.strokeStyle = color;
      oc.lineWidth = width;
      oc.beginPath();
      pts.forEach((p, i) => (i ? oc.lineTo(...p) : oc.moveTo(...p)));
      oc.stroke();
    };

    const crackle = (cx: number, cy: number, rx: number, ry: number, alpha: number) => {
      const a = rand(0, Math.PI * 2);
      const from = P2(cx + Math.cos(a) * rx, cy + Math.sin(a) * ry);
      const len = IMG_W * s2 * rand(0.014, 0.04);
      const to: Pt = [from[0] + Math.cos(a) * len, from[1] + Math.sin(a) * len];
      const arc = jag(from, to, len * 0.38);
      strokePath(arc, 3.8, `rgba(56,189,248,${alpha * 0.4})`);
      strokePath(arc, 1.2, `rgba(230,250,255,${alpha})`);
    };

    const buf = new THREE.Vector2();
    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, window.innerWidth < 640 ? 1.2 : 1.5);
      const w = Math.max(1, host.clientWidth);
      const h = Math.max(1, host.clientHeight);

      renderer.setPixelRatio(dpr);
      renderer.setSize(w, h, false);
      renderer.getDrawingBufferSize(buf);
      uniforms.uRes.value.copy(buf);
      uniforms.uDpr.value = dpr;

      const A = w / h;
      const I = IMG_W / IMG_H;
      if (A > I) cover.set(1, I / A);
      else cover.set(A / I, 1);
      uniforms.uCover.value.copy(cover);

      w2 = overlay.clientWidth;
      h2 = overlay.clientHeight;
      overlay.width = w2 * dpr;
      overlay.height = h2 * dpr;
      oc.setTransform(dpr, 0, 0, dpr, 0, 0);
      s2 = Math.max(w2 / IMG_W, h2 / IMG_H);
      ox2 = (w2 - IMG_W * s2) / 2;
      oy2 = (h2 - IMG_H * s2) / 2;
    };

    let startTime = performance.now();
    let lastT = startTime;
    let raf = 0;
    let disposed = false;

    const draw = (now: number) => {
      if (disposed) return;
      const dt = Math.min(now - lastT, 50);
      lastT = now;
      const secs = (now - startTime) / 1000;

      // lightning timing
      boltWait -= dt;
      if (boltWait <= 0) {
        bolt = strike();
        boltWait = rand(3800, 9000);
      }
      if (bolt) {
        const a = (bolt.age += dt);
        flash =
          a < 55
            ? 1
            : a < 100
              ? 0.1
              : a < 160
                ? 0.8
                : a < 200
                  ? 0.1
                  : Math.max(0, 0.45 * (1 - (a - 200) / 300));
        if (a > 520) {
          bolt = null;
          flash = 0;
        }
      } else {
        flash = 0;
      }

      lightRef.current?.style.setProperty('--flash', flash.toFixed(3));

      uniforms.uTime.value = secs;
      uniforms.uFlash.value = flash;
      renderer.render(scene, camera);

      // 2D overlay
      oc.clearRect(0, 0, w2, h2);
      oc.lineCap = oc.lineJoin = 'round';

      // idle crackle
      if (Math.random() < 0.12) crackle(0.735, 0.21, 0.055, 0.13, rand(0.4, 0.8));
      if (Math.random() < 0.06) crackle(0.455, 0.29, 0.014, 0.028, rand(0.35, 0.7));

      if (bolt) {
        if (flash > 0.06) {
          for (let i = 0; i < 7; i++) {
            if (Math.random() > 0.35) crackle(0.735, 0.21, 0.05, 0.12, flash);
          }
        }

        oc.save();
        for (const { pts, width } of bolt.paths) {
          oc.shadowColor = `rgba(90,170,255,${flash})`;
          oc.shadowBlur = 26;
          strokePath(pts, width * 4.2, `rgba(80,160,255,${flash * 0.35})`);
          oc.shadowBlur = 9;
          strokePath(pts, width, `rgba(245,252,255,${flash})`);
        }
        oc.restore();
      }

      raf = requestAnimationFrame(draw);
    };

    // pointer ripples
    const onPointer = (e: PointerEvent) => {
      const now = performance.now();
      if (e.type === 'pointermove' && now - lastPointer < 100) return;
      lastPointer = now;
      const rect = overlay.getBoundingClientRect();
      const cx = e.clientX - rect.left;
      const cy = e.clientY - rect.top;
      if (cx < 0 || cy < 0 || cx > rect.width || cy > rect.height) return;
      const sx = cx / rect.width;
      const sy = 1 - cy / rect.height;
      const ix = (sx - 0.5) * cover.x + 0.5;
      const iy = (sy - 0.5) * cover.y + 0.5;
      ptr[ptrIdx++ % 8].set(ix, 1 - iy, (now - startTime) / 1000);
    };

    const ro = new ResizeObserver(resize);
    ro.observe(host);
    resize();

    window.addEventListener('pointermove', onPointer, { passive: true });
    window.addEventListener('pointerdown', onPointer, { passive: true });

    // Load texture
    const loader = new THREE.TextureLoader();
    const tex = loader.load(
      src,
      () => {
        if (disposed) return;
        startTime = lastT = performance.now();
        raf = requestAnimationFrame(draw);
      },
      undefined,
      (err) => {
        console.warn('StormScene texture failed to load:', src, err);
      }
    );
    tex.minFilter = THREE.LinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.generateMipmaps = false;
    uniforms.uTex.value = tex;

    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      ro.disconnect();
      window.removeEventListener('pointermove', onPointer);
      window.removeEventListener('pointerdown', onPointer);
      geometry.dispose();
      material.dispose();
      tex.dispose();
      renderer.dispose();
      if (threeCanvas.parentNode === host) host.removeChild(threeCanvas);
    };
  }, [lightRef, src]);

  return (
    <>
      <div ref={threeRef} aria-hidden className="absolute inset-0 w-full h-full" />
      <canvas
        ref={overlayRef}
        aria-hidden
        className="absolute inset-0 w-full h-full pointer-events-none"
        style={{ mixBlendMode: 'screen' }}
      />
      <div aria-hidden className="absolute inset-0 pointer-events-none" style={{ background: shade }} />
    </>
  );
}