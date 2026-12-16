import { useEffect, useRef } from "react";
import * as THREE from "three";

/*
 * Live 3D water for the river in the background picture, built with three.js.
 *
 * A real water mesh is lit by a real camera: layered traveling waves, per-pixel
 * normals, Fresnel reflection of a warm sky, and a sun glint straight ahead that
 * lines up with the light beam between the pillars. The camera skims low over the
 * water, so ripples compress toward the far end the way real water does.
 *
 * The canvas is transparent. The river outline is a soft mask in screen space, so the
 * water always blends into the photo instead of showing a hard rectangle.
 */

// Wave and noise helpers shared by the vertex and fragment shaders.
const CHUNK = /* glsl */ `
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
    mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
    f.y
  );
}

// Long swells: these also move the mesh.
float wavesLow(vec2 p, float t) {
  float h = sin(dot(p, vec2(0.80, 0.60)) * 1.6 + t * 1.1) * 0.10;
  h += sin(dot(p, vec2(-0.50, 0.85)) * 2.7 + t * 1.5) * 0.06;
  return h;
}

// Swells plus finer ripples: these shape the lighting.
float waves(vec2 p, float t) {
  float h = wavesLow(p, t);
  h += sin(dot(p, vec2(0.20, -0.98)) * 4.3 + t * 2.1) * 0.035;
  h += sin(dot(p, vec2(-0.90, 0.30)) * 7.1 + t * 2.8) * 0.018;
  return h;
}
`;

const VERT = /* glsl */ `
uniform float uTime;
varying vec3 vWorld;
${CHUNK}
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  wp.y += wavesLow(wp.xz, uTime);
  vWorld = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const FRAG = /* glsl */ `
uniform float uTime;
uniform float uTopWidth;
uniform vec2 uRes;
varying vec3 vWorld;
${CHUNK}

// Ripples drift toward the viewer on top of the swells.
float surface(vec2 p, float t) {
  vec2 q = p - vec2(0.0, t * 0.7);
  return waves(p, t) + (noise(q * 2.6) - 0.5) * 0.07 + (noise(q * 7.0 + 7.3) - 0.5) * 0.03;
}

void main() {
  // River outline in screen space: narrow at the pillars, wider toward the viewer.
  vec2 s = gl_FragCoord.xy / uRes;
  float u = s.x;
  float v = 1.0 - s.y; // 0 = far end (top)
  float d = abs(u - 0.5) * 2.0;
  float halfW = mix(uTopWidth, 1.0, pow(v, 0.8));
  float edge = 1.0 - smoothstep(halfW * 0.7 - 0.04, halfW, d);
  float mask = edge * smoothstep(0.0, 0.18, v) * (1.0 - smoothstep(0.82, 1.0, v));
  if (mask <= 0.001) { gl_FragColor = vec4(0.0); return; }

  float t = uTime;
  vec2 p = vWorld.xz;
  float dist = length(cameraPosition - vWorld);

  // Per-pixel normal from the height field. Fine detail fades with distance to avoid shimmer.
  float e = 0.03;
  float sx = (surface(p + vec2(e, 0.0), t) - surface(p - vec2(e, 0.0), t)) / (2.0 * e);
  float sz = (surface(p + vec2(0.0, e), t) - surface(p - vec2(0.0, e), t)) / (2.0 * e);
  float bump = 1.4 * mix(1.0, 0.2, smoothstep(8.0, 45.0, dist));
  vec3 n = normalize(vec3(-sx * bump, 1.0, -sz * bump));

  vec3 V = normalize(cameraPosition - vWorld);
  vec3 L = normalize(vec3(0.0, 0.16, -1.0)); // the sun, behind the pillars
  vec3 R = reflect(-V, n);

  float sunDot = max(dot(R, L), 0.0);
  float spec = pow(sunDot, 180.0) * 2.2 + pow(sunDot, 24.0) * 0.35;

  vec3 sky = mix(vec3(1.0, 0.62, 0.24), vec3(0.28, 0.50, 0.80), smoothstep(0.1, 0.75, R.y));
  float fres = 0.03 + 0.97 * pow(1.0 - max(dot(n, V), 0.0), 5.0);

  float spark = smoothstep(0.86, 1.0, noise(p * 5.0 + vec2(t * 0.5, -t * 0.7)));
  spark *= 1.0 - smoothstep(10.0, 40.0, dist);

  vec3 col = sky * (0.35 + fres) + vec3(1.0, 0.88, 0.55) * (spec + spark * 0.6);
  float a = clamp(0.12 + fres * 0.45 + spec * 0.9 + spark * 0.5, 0.0, 0.9) * mask;

  gl_FragColor = vec4(col * a, a); // premultiplied alpha
}
`;

interface WaterCanvasProps {
  /** Width of the river at its far end, as a fraction of the full width (0 to 1). */
  topWidth?: number;
  /** Set to false (e.g. reduced motion) to draw a single still frame. */
  animate?: boolean;
}

export default function WaterCanvas({ topWidth = 0.1, animate = true }: WaterCanvasProps) {
  const hostRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ alpha: true, antialias: false, powerPreference: "high-performance" });
    } catch {
      return; // no WebGL: the photo's own water still shows
    }
    renderer.setClearColor(0x000000, 0);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));

    // The canvas is created here (not by React), so a remount always gets a fresh WebGL context.
    const canvas = renderer.domElement;
    canvas.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block;";
    host.appendChild(canvas);

    const scene = new THREE.Scene();

    // Low camera skimming the water, looking toward the sun. The horizon sits just above the top edge.
    const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 200);
    camera.position.set(0, 1.5, 0);
    camera.lookAt(0, -2.06, -10);

    const uniforms = {
      uTime: { value: 0 },
      uTopWidth: { value: topWidth },
      uRes: { value: new THREE.Vector2(1, 1) },
    };
    const material = new THREE.ShaderMaterial({
      uniforms,
      vertexShader: VERT,
      fragmentShader: FRAG,
      transparent: true,
      depthWrite: false,
    });
    material.premultipliedAlpha = true;

    const geometry = new THREE.PlaneGeometry(160, 120, 128, 96);
    geometry.rotateX(-Math.PI / 2);
    const water = new THREE.Mesh(geometry, material);
    water.position.set(0, 0, -50);
    water.frustumCulled = false;
    scene.add(water);

    const size = new THREE.Vector2();
    const resize = () => {
      const w = Math.max(1, host.clientWidth);
      const h = Math.max(1, host.clientHeight);
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.getDrawingBufferSize(size);
      uniforms.uRes.value.copy(size);
    };

    const draw = (seconds: number) => {
      uniforms.uTime.value = seconds;
      renderer.render(scene, camera);
    };

    resize();
    const ro = new ResizeObserver(() => {
      resize();
      if (!animate) draw(2);
    });
    ro.observe(host);

    let raf = 0;
    if (animate) {
      const start = performance.now();
      const loop = (now: number) => {
        draw((now - start) / 1000);
        raf = requestAnimationFrame(loop);
      };
      raf = requestAnimationFrame(loop);
    } else {
      draw(2);
    }

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      geometry.dispose();
      material.dispose();
      renderer.dispose();
      if (canvas.parentNode === host) host.removeChild(canvas);
    };
  }, [topWidth, animate]);

  return <div ref={hostRef} aria-hidden className="absolute inset-0 w-full h-full pointer-events-none" />;
}