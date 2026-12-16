// src/components/player/RiverWater.tsx
import { useEffect, useRef } from "react";
import * as THREE from "three";

// River outline in /bg2.jpg pixels (1920 x 1080)
const RIVER = [[975,645],[1035,645],[1065,715],[1055,785],[1100,875],[1135,975],[1140,1085],[750,1085],[805,995],[855,925],[905,850],[955,780],[990,720]];

const vertex = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

const fragment = `
precision highp float;
uniform sampler2D uImage, uMask;
uniform float uTime;
varying vec2 vUv;

const float SPEED = 0.09; // downstream flow; lower = calmer

vec2 grad(vec2 p){ float a = 6.2831 * fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); return vec2(cos(a), sin(a)); }
// smooth gradient noise, returning its slope (no blocky or blotchy artefacts)
vec2 slopeNoise(vec2 p){
  vec2 i = floor(p), f = fract(p);
  vec2 u = f*f*f*(f*(f*6.0-15.0)+10.0), du = 30.0*f*f*(f*(f-2.0)+1.0);
  vec2 ga = grad(i), gb = grad(i+vec2(1,0)), gc = grad(i+vec2(0,1)), gd = grad(i+1.0);
  float va = dot(ga,f), vb = dot(gb,f-vec2(1,0)), vc = dot(gc,f-vec2(0,1)), vd = dot(gd,f-1.0);
  return ga + u.x*(gb-ga) + u.y*(gc-ga) + u.x*u.y*(ga-gb-gc+gd)
       + du * (u.yx*(va-vb-vc+vd) + vec2(vb,vc) - va);
}
// every layer rides the same current, so the river can only move one way: top to bottom
vec2 waves(vec2 q, float near){
  vec2 s  = slopeNoise(q * vec2(11.0, 7.0)) * 0.50;
  s      += slopeNoise(q * vec2(23.0,15.0) + 7.3) * 0.30;
  s      += slopeNoise(q * vec2(47.0,31.0) + 3.1) * 0.20 * near;
  s      += slopeNoise(q * vec2(95.0,63.0) + 9.7) * 0.10 * near * near;
  return s;
}

void main(){
  float mask = texture2D(uMask, vUv).r;
  if (mask < 0.01) discard;

  vec2 px = vec2(vUv.x * 1920.0, (1.0 - vUv.y) * 1080.0);
  float d = max(px.y - 560.0, 60.0);
  vec2 world = vec2((px.x - 960.0) / d, 500.0 / d);
  float near = smoothstep(80.0, 520.0, d);

  vec2 flow = world + vec2(0.0, uTime * SPEED);
  vec2 slope = waves(flow, near) * mix(0.05, 0.11, near);
  vec3 n = normalize(vec3(-slope.x, 1.0, -slope.y));
  vec2 bend = slope * vec2(0.05, 0.09) * (0.25 + near);

  // river bed seen through clear, deeper-in-the-middle water
  float deep = smoothstep(0.55, 1.0, mask);
  vec3 bed = texture2D(uImage, vUv + bend * 0.5).rgb;
  vec3 col = bed * mix(vec3(0.70,0.76,0.78), vec3(0.34,0.45,0.52), deep);

  vec3 view = normalize(vec3(-world.x * 0.3, 0.30 + 0.55 * near, -1.0));
  float fresnel = 0.02 + 0.98 * pow(1.0 - max(dot(n, view), 0.0), 5.0);
  vec3 r = reflect(-view, n);
  vec3 sky = mix(vec3(0.66,0.45,0.55), vec3(0.20,0.25,0.42), clamp(r.y * 1.4 + (px.x - 960.0) / 600.0, 0.0, 1.0));
  col = mix(col, sky, clamp(fresnel * 1.6 + 0.08, 0.0, 0.6));

  // the banks, rocks and torches mirrored along both edges
  float side = sign(px.x - (975.0 - (px.y - 645.0) * 0.07));
  vec3 bank = texture2D(uImage, vUv + vec2(side * (0.025 + 0.05 * near), 0.035) + bend * 1.8).rgb;
  float edge = 1.0 - deep;
  col = mix(col, bank * 0.75, edge * 0.55);
  col += max(bank - 0.55, 0.0) * vec3(1.0,0.55,0.2) * edge * 0.9;

  // fine, soft glints from the low sun
  vec3 sun = normalize(vec3(-0.45, 0.35, 0.82));
  float spec = pow(max(dot(reflect(-sun, n), view), 0.0), 220.0);
  col += vec3(1.0,0.80,0.62) * spec * 0.25;

  gl_FragColor = vec4(col * mask, mask);
}`;

/** Soft-edged mask of the river, so the water blends into the banks. */
function makeMask() {
  const c = document.createElement("canvas");
  c.width = 960; c.height = 540;
  const g = c.getContext("2d")!;
  g.fillStyle = "#000";
  g.fillRect(0, 0, 960, 540);
  g.filter = "blur(5px)";
  g.fillStyle = "#fff";
  g.beginPath();
  RIVER.forEach(([x, y]) => g.lineTo(x / 2, y / 2));
  g.fill();
  return new THREE.CanvasTexture(c);
}

export default function RiverWater() {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const box = ref.current;
    if (!box) return;
    const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: false });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.domElement.style.cssText = "width:100%;height:100%;display:block";
    box.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    let ready = false;
    const image = new THREE.TextureLoader().load("/bg2.jpg", () => { ready = true; });
    const mask = makeMask();
    const material = new THREE.ShaderMaterial({
      vertexShader: vertex,
      fragmentShader: fragment,
      uniforms: { uImage: { value: image }, uMask: { value: mask }, uTime: { value: 0 } },
      blending: THREE.NoBlending,
    });
    const geometry = new THREE.PlaneGeometry(2, 2);
    scene.add(new THREE.Mesh(geometry, material));

    const resize = () => renderer.setSize(box.clientWidth, box.clientHeight, false);
    const ro = new ResizeObserver(resize);
    ro.observe(box);
    resize();

    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    renderer.setAnimationLoop(ms => {
      if (!ready) return;
      material.uniforms.uTime.value = still ? 0 : ms / 1000;
      renderer.render(scene, camera);
    });

    return () => {
      renderer.setAnimationLoop(null);
      ro.disconnect();
      geometry.dispose(); material.dispose(); image.dispose(); mask.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, []);

  return <div ref={ref} className="absolute inset-0 pointer-events-none" />;
}