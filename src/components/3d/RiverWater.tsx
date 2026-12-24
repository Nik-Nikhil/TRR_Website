import { useEffect, useRef } from "react";
import * as THREE from "three";

/*
 * RiverWaterThree: the 8.jpg picture with a living, refracting river.
 * Same technique as the storm scene: the picture is drawn by a shader, and inside the river
 * mask the shader bends it with perspective waves, soft ripple rings, pointer ripples,
 * glints, bloom on bright flames and mirrored streaks under every light.
 */

const ART_W = 1920;
const ART_TOP = 92; // the art inside 8.jpg runs from y 92 to y 988, black bars outside
const ART_H = 896;
const FILE_H = 1080;

type Pt = [number, number];
export interface WaterLight {
  x: number; // picture pixels (1920 x 1080 file)
  y: number;
  rgb: string; // "255,140,45"
}

interface Props {
  src: string;
  /** river patches in picture pixels */
  polys: Pt[][];
  lights?: WaterLight[];
  /** 0 = picture pinned to the top when cropped, 0.5 = centred */
  anchorY?: number;
  /** true = draw one calm frame instead of animating (reduced motion) */
  still?: boolean;
}

const VERT = /* glsl */ `
void main() {
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

const FRAG = /* glsl */ `
uniform sampler2D uTex;
uniform sampler2D uMask;
uniform vec2  uRes;
uniform vec4  uView;      // x, y offset and w, h of the visible part of the art (0..1, y down)
uniform float uTime;
uniform vec3  uPtr[8];
uniform vec4  uLight[8];  // x, y (art coords), half width, unused
uniform vec3  uLightCol[8];

const float ASPECT   = 2.142857;   // art width / art height
const float ART_TOP  = 92.0;
const float ART_H    = 896.0;
const float FILE_H   = 1080.0;
const float HORIZON  = 0.40;       // art y where the far water meets the sky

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

// slow ripple rings from raindrops on a calm river
vec2 dropRipples(vec2 p, float t) {
  vec2 g = vec2(0.0);
  for (int layer = 0; layer < 2; layer++) {
    float sc = layer == 0 ? 1.0 : 2.4;
    vec2 q = p * sc + float(layer) * 17.0;
    vec2 id = floor(q);
    vec2 fr = fract(q) - 0.5;
    float h = hash(id + float(layer) * 3.1);
    float dropOn = step(0.5, hash(id + 4.4));
    vec2 off = (vec2(hash(id + 7.3), hash(id + 1.9)) - 0.5) * 0.55;
    float life = fract(t / (1.8 + h * 1.4) + h);
    vec2 d = fr - off;
    float r = length(d) + 1e-4;
    float rad = life * 0.62;
    float w = exp(-pow((r - rad) / 0.045, 2.0));
    float amp = (1.0 - life) * (1.0 - life) * dropOn;
    g += d / r * cos((r - rad) * 38.0) * w * amp * (layer == 0 ? 0.8 : 0.55);
  }
  return g;
}

vec2 waterGrad(vec2 p, float t) {
  vec2 g = vec2(0.0);
  g += vec2( 0.80,  0.60) * cos(dot(p, vec2( 0.80,  0.60)) * 2.0 + t * 0.95) * 0.34;
  g += vec2(-0.50,  0.85) * cos(dot(p, vec2(-0.50,  0.85)) * 3.5 + t * 1.30) * 0.26;
  g += vec2( 0.20, -0.98) * cos(dot(p, vec2( 0.20, -0.98)) * 6.0 - t * 1.80) * 0.16;
  g += (vec2(noise(p * 2.1 + t * 0.22), noise(p * 2.1 + 9.7 - t * 0.22)) - 0.5) * 0.44;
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
    g += dd / r * cos((r - rad) * 85.0) * w * (1.0 - age / 2.8) * 1.7;
  }
  return g;
}

void main() {
  float t = uTime;
  vec2 s = gl_FragCoord.xy / uRes;
  vec2 a = vec2(uView.x + s.x * uView.z, uView.y + (1.0 - s.y) * uView.w); // art coords, y down

  float m = texture2D(uMask, vec2(a.x, 1.0 - a.y)).r;

  // perspective: waves get smaller towards the far end of the river
  float d = max(a.y - HORIZON, 0.05);
  vec2 pw = vec2((a.x - 0.5) * ASPECT / d, 0.5 / d) * 1.6;
  vec2 g = waterGrad(pw, t) + pointerGrad(a, t);
  float amp = clamp(d * 2.6, 0.35, 1.2);
  vec2 off = g * vec2(1.0, 0.55) * 0.0052 * amp * m;

  float fileV = 1.0 - (ART_TOP + a.y * ART_H) / FILE_H;
  vec2 tuv = vec2(a.x + off.x, fileV - off.y * (ART_H / FILE_H));
  tuv.y = clamp(tuv.y, 1.0 - (ART_TOP + ART_H) / FILE_H + 0.002, 1.0 - ART_TOP / FILE_H - 0.002);
  vec3 base = texture2D(uTex, tuv).rgb;
  float lum = dot(base, vec3(0.25, 0.45, 0.30));

  // deeper, cooler water
  base = mix(base, base * vec3(0.82, 0.98, 1.06) + vec3(0.0, 0.015, 0.03), m * 0.55);

  vec3 add = vec3(0.0);

  // sky sheen, stronger where the surface tilts
  float slope = length(g) * m;
  add += vec3(0.07, 0.13, 0.22) * m * (0.3 + 0.7 * smoothstep(0.2, 1.0, slope));

  // glints and sparkles
  float glint = smoothstep(0.5, 1.1, slope) * smoothstep(0.2, 0.6, lum) * 1.3;
  float spark = smoothstep(0.88, 1.0, noise(pw * 3.1 + vec2(t * 0.35, -t * 0.5))) * smoothstep(0.2, 0.55, lum) * m;
  add += vec3(0.55, 0.9, 1.0) * (glint + spark * 0.8);

  // soft bloom on bright things (flames, urns, magic)
  vec3 bloom = vec3(0.0);
  for (int i = 0; i < 8; i++) {
    float ang = float(i) * 0.7854 + 0.28;
    vec2 dir = vec2(cos(ang), sin(ang));
    for (int j = 0; j < 2; j++) {
      float r = j == 0 ? 0.006 : 0.016;
      vec3 c = texture2D(uTex, tuv + dir * vec2(r, r * ASPECT * 0.83)).rgb;
      float l = max(dot(c, vec3(0.25, 0.45, 0.30)) - 0.42, 0.0);
      bloom += c * l * (j == 0 ? 2.0 : 2.8);
    }
  }
  bloom /= 16.0;
  add += bloom * (0.9 + 0.25 * sin(t * 1.7));

  // every light is mirrored below it, broken up by the waves
  for (int i = 0; i < 8; i++) {
    vec4 L = uLight[i];
    if (L.z <= 0.0) continue;
    float dy = a.y - L.y;
    if (dy <= 0.0) continue;
    float dx = (a.x - L.x) * ASPECT + g.x * 0.012;
    float wid = L.z * (1.0 + dy * 5.0);
    float streak = exp(-dx * dx / (wid * wid)) * exp(-dy * 5.0);
    float breakup = 0.55 + 0.45 * sin(dy * 140.0 - t * 3.0 + g.y * 6.0 + float(i) * 2.0);
    float flick = 0.75 + 0.25 * sin(t * 7.0 + float(i) * 3.1) * sin(t * 3.3 + float(i));
    add += uLightCol[i] * streak * breakup * flick * m * 0.9;
  }

  vec3 col = 1.0 - (1.0 - base) * (1.0 - clamp(add, 0.0, 1.0));
  gl_FragColor = vec4(col, 1.0);
}
`;

export default function RiverWaterThree({ src, polys, lights = [], anchorY = 0, still = false }: Props) {
  const hostRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    let disposed = false;
    let raf = 0;

    let renderer: THREE.WebGLRenderer | null = null;
    try {
      renderer = new THREE.WebGLRenderer({ alpha: false, antialias: false, powerPreference: "high-performance" });
    } catch {
      renderer = null;
    }

    // No WebGL: just draw the picture so the page is never empty.
    if (!renderer) {
      const c = document.createElement("canvas");
      c.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block;";
      host.appendChild(c);
      const img = new Image();
      const paint = () => {
        const ctx = c.getContext("2d");
        if (!ctx || !img.complete) return;
        c.width = host.clientWidth;
        c.height = host.clientHeight;
        const sc = Math.max(c.width / ART_W, c.height / ART_H);
        const dw = ART_W * sc;
        const dh = ART_H * sc;
        ctx.drawImage(img, 0, ART_TOP, ART_W, ART_H, (c.width - dw) / 2, (c.height - dh) * anchorY, dw, dh);
      };
      img.onload = paint;
      img.src = src;
      const ro = new ResizeObserver(paint);
      ro.observe(host);
      return () => {
        ro.disconnect();
        if (c.parentNode === host) host.removeChild(c);
      };
    }

    const canvas = renderer.domElement;
    canvas.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block;pointer-events:none;";
    host.appendChild(canvas);

    // River mask in art coordinates: white = water, softened edges so the bank blends in.
    const maskCanvas = document.createElement("canvas");
    maskCanvas.width = ART_W;
    maskCanvas.height = ART_H;
    const mc = maskCanvas.getContext("2d")!;
    mc.fillStyle = "#000";
    mc.fillRect(0, 0, ART_W, ART_H);
    mc.filter = "blur(2.5px)";
    mc.fillStyle = "#fff";
    polys.forEach((poly) => {
      mc.beginPath();
      poly.forEach(([x, y], i) => (i ? mc.lineTo(x, y - ART_TOP) : mc.moveTo(x, y - ART_TOP)));
      mc.closePath();
      mc.fill();
    });
    const maskTex = new THREE.CanvasTexture(maskCanvas);
    maskTex.minFilter = THREE.LinearFilter;
    maskTex.magFilter = THREE.LinearFilter;
    maskTex.generateMipmaps = false;

    // Lights that sit above the water get a reflection.
    const lightPos = Array.from({ length: 8 }, () => new THREE.Vector4(0, 0, 0, 0));
    const lightCol = Array.from({ length: 8 }, () => new THREE.Vector3(0, 0, 0));
    lights
      .filter((l) => l.y >= 540 && l.y <= 700)
      .slice(0, 8)
      .forEach((l, i) => {
        const [r, g, b] = l.rgb.split(",").map((n) => parseFloat(n) / 255);
        lightPos[i].set(l.x / ART_W, (l.y - ART_TOP) / ART_H, 0.016, 0);
        lightCol[i].set(r * 1.1, g * 1.1, b * 1.1);
      });

    const ptr = Array.from({ length: 8 }, () => new THREE.Vector3(0, 0, -100));
    const uniforms = {
      uTex: { value: null as THREE.Texture | null },
      uMask: { value: maskTex },
      uRes: { value: new THREE.Vector2(1, 1) },
      uView: { value: new THREE.Vector4(0, 0, 1, 1) },
      uTime: { value: 0 },
      uPtr: { value: ptr },
      uLight: { value: lightPos },
      uLightCol: { value: lightCol },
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
    const scene = new THREE.Scene();
    scene.add(quad);
    const camera = new THREE.Camera();

    const buf = new THREE.Vector2();
    let startTime = performance.now();
    let loaded = false;

    const render = (secs: number) => {
      uniforms.uTime.value = secs;
      renderer!.render(scene, camera);
    };

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, window.innerWidth < 640 ? 1.2 : 1.5);
      const w = Math.max(1, host.clientWidth);
      const h = Math.max(1, host.clientHeight);
      renderer!.setPixelRatio(dpr);
      renderer!.setSize(w, h, false);
      renderer!.getDrawingBufferSize(buf);
      uniforms.uRes.value.copy(buf);

      const sc = Math.max(w / ART_W, h / ART_H);
      const vw = w / (ART_W * sc);
      const vh = h / (ART_H * sc);
      uniforms.uView.value.set((1 - vw) / 2, (1 - vh) * anchorY, vw, vh);
      if (still && loaded) render(4);
    };

    const draw = (now: number) => {
      if (disposed) return;
      render((now - startTime) / 1000);
      raf = requestAnimationFrame(draw);
    };

    // ripples where the pointer moves over the water
    let ptrIdx = 0;
    let lastPointer = 0;
    const onPointer = (e: PointerEvent) => {
      if (still) return;
      const now = performance.now();
      if (e.type === "pointermove" && now - lastPointer < 100) return;
      lastPointer = now;
      const rect = host.getBoundingClientRect();
      const cx = e.clientX - rect.left;
      const cy = e.clientY - rect.top;
      if (cx < 0 || cy < 0 || cx > rect.width || cy > rect.height) return;
      const v = uniforms.uView.value;
      ptr[ptrIdx++ % 8].set(v.x + (cx / rect.width) * v.z, v.y + (cy / rect.height) * v.w, (now - startTime) / 1000);
    };

    const ro = new ResizeObserver(resize);
    ro.observe(host);
    resize();
    window.addEventListener("pointermove", onPointer, { passive: true });
    window.addEventListener("pointerdown", onPointer, { passive: true });

    const tex = new THREE.TextureLoader().load(
      src,
      () => {
        if (disposed) return;
        loaded = true;
        startTime = performance.now();
        if (still) render(4);
        else raf = requestAnimationFrame(draw);
      },
      undefined,
      (err) => console.warn("RiverWaterThree texture failed to load:", src, err)
    );
    tex.minFilter = THREE.LinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.generateMipmaps = false;
    uniforms.uTex.value = tex;

    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      ro.disconnect();
      window.removeEventListener("pointermove", onPointer);
      window.removeEventListener("pointerdown", onPointer);
      geometry.dispose();
      material.dispose();
      tex.dispose();
      maskTex.dispose();
      renderer!.dispose();
      if (canvas.parentNode === host) host.removeChild(canvas);
    };
  }, [src, polys, lights, anchorY, still]);

  return <div ref={hostRef} aria-hidden className="absolute inset-0 w-full h-full" />;
}