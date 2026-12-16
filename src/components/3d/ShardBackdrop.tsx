// src/components/3d/ShardBackdrop.tsx
// Seasons wallpaper: the picture stays whole, charges up at an impact point, shatters, hangs, then re-forms.
// One mesh, one texture, all motion in the shaders. Plain CSS picture is the fallback / the dim "void" behind the pieces.
import { useEffect, useRef } from "react";
import * as THREE from "three";

const FOV = 35, CAM_Z = 10, OVERSCAN = 1.25, COLS = 12, ROWS = 7;
const HOLD = 6, CHARGE = 1.2, BURST = 0.35, HANG = 1.3, REFORM = 1.9; // seconds

const VERT = /* glsl */ `
attribute vec4 aShard; attribute vec3 aBary;
uniform vec2 uPlane, uOrigin, uMouse; uniform float uTime, uDepth, uBreak;
varying vec2 vUv, vNdc; varying vec3 vN, vP, vB; varying float vE;
mat3 rx(float a){float c=cos(a),s=sin(a);return mat3(1.,0.,0.,0.,c,s,0.,-s,c);}
mat3 ry(float a){float c=cos(a),s=sin(a);return mat3(c,0.,-s,0.,1.,0.,s,0.,c);}
mat3 rz(float a){float c=cos(a),s=sin(a);return mat3(c,s,0.,-s,c,0.,0.,0.,1.);}
void main(){
  float r1=aShard.z, r2=aShard.w, t=uTime;
  // the break spreads out from the impact point; on the way back the impact point closes last
  float dn=length((aShard.xy-uOrigin)*uPlane)/uPlane.y*.5;
  float b=clamp(uBreak*1.6-dn*.6,0.,1.); float e=b*b*(3.-2.*b); // e=0: perfectly flat, whole picture
  vec2 local=(position.xy-aShard.xy)*(1.-.02*e)*uPlane;
  mat3 R=rz(e*(r1-.5)*(r2-.3)*2.)
        *ry(e*((r1-.5)*2.4+cos(t*.8+r2*21.)*.18)-e*uMouse.x*.1*(r2-.5)*2.)
        *rx(e*((r2-.5)*2.4+sin(t*.9+r1*25.)*.18)+e*uMouse.y*.1*(r1-.5)*2.);
  vec2 cen=aShard.xy*uPlane;
  vec2 dir=normalize(cen-uOrigin*uPlane+vec2(r1-.5,r2-.5)*.8+.0001);
  vec2 push=dir*e*(.25+r1*.9)*uPlane.y*.16+vec2(0.,-e*(.1+r2*.5)*uPlane.y*.05)
           +e*vec2(sin(t*.5+r1*30.),cos(t*.45+r2*27.))*.08;
  vec3 wp=vec3(cen+push,0.)+R*vec3(local,0.);
  wp.z+=e*((r1-.5)*uDepth*2.+(.3+r2)*uDepth*2.2);
  vUv=position.xy+.5; vN=R*vec3(0.,0.,1.); vP=wp; vB=aBary; vE=e;
  vec4 clip=projectionMatrix*viewMatrix*vec4(wp,1.); vNdc=clip.xy/clip.w; gl_Position=clip;
}`;

const FRAG = /* glsl */ `
precision highp float;
uniform sampler2D uTex; uniform vec2 uOrigin, uPlane; uniform vec3 uCam;
uniform float uCharge, uRing, uFlash;
varying vec2 vUv, vNdc; varying vec3 vN, vP, vB; varying float vE;
void main(){
  vec3 N=normalize(vN);
  vec3 col=texture2D(uTex,vUv+N.xy*.012).rgb;
  // whole = full colour. Loose pieces turn dark, like black crystal.
  float lum=dot(col,vec3(.299,.587,.114));
  col=mix(col,vec3(lum)*vec3(.62,.52,.85)*1.15,vE*.55)*(1.-vE*.25);
  // loose pieces get a dark navy edge, the same colour as the lead lines in the picture
  float lead=1.-smoothstep(0.,.07,min(vB.x,min(vB.y,vB.z)));
  col=mix(col,vec3(.015,.03,.07),lead*vE);
  // cold glints on loose pieces
  vec3 V=normalize(uCam-vP); vec3 L=normalize(vec3(.6,.7,.9));
  col+=vec3(.75,.6,1.)*(pow(max(dot(N,normalize(L+V)),0.),26.)*.45+pow(1.-max(dot(N,V),0.),3.)*.5)*vE;
  // charging glow, shock ring and flash, all centred on the impact point (no lines drawn on the picture)
  float dn=length((vUv-.5-uOrigin)*uPlane)/uPlane.y*.5;
  col+=vec3(.7,.5,1.)*uCharge*.3*exp(-dn*5.);
  col+=vec3(.8,.7,1.)*exp(-pow((dn-uRing)*12.,2.))*.3*clamp(1.4-uRing,0.,1.);
  col+=vec3(.75,.45,1.)*uFlash*.3*exp(-dn*2.);
  // vignette + slight dim so the tables stay readable
  float r=length(vNdc*.5*vec2(1.,.9));
  gl_FragColor=vec4(col*mix(.45,1.,1.-smoothstep(.25,.85,r))*.9,1.);
}`;

function buildShards() {
  let s = 19;
  const rand = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
  const p: [number, number][][] = [];
  for (let j = 0; j <= ROWS; j++) {
    p.push([]);
    for (let i = 0; i <= COLS; i++) {
      const x = i / COLS + (i && i < COLS ? (rand() - 0.5) * (0.9 / COLS) : 0);
      const y = j / ROWS + (j && j < ROWS ? (rand() - 0.5) * (0.9 / ROWS) : 0);
      p[j].push([x - 0.5, y - 0.5]);
    }
  }
  const tris: [number, number][][] = [];
  for (let j = 0; j < ROWS; j++)
    for (let i = 0; i < COLS; i++) {
      const a = p[j][i], b = p[j][i + 1], c = p[j + 1][i], d = p[j + 1][i + 1];
      if (rand() < 0.5) tris.push([a, b, d], [a, d, c]); else tris.push([a, b, c], [b, d, c]);
    }
  const n = tris.length * 3;
  const pos = new Float32Array(n * 3), shard = new Float32Array(n * 4), bary = new Float32Array(n * 3);
  tris.forEach((t, k) => {
    const cx = (t[0][0] + t[1][0] + t[2][0]) / 3, cy = (t[0][1] + t[1][1] + t[2][1]) / 3, r1 = rand(), r2 = rand();
    for (let v = 0; v < 3; v++) {
      const o = k * 3 + v;
      pos.set([t[v][0], t[v][1], 0], o * 3);
      shard.set([cx, cy, r1, r2], o * 4);
      bary.set([v === 0 ? 1 : 0, v === 1 ? 1 : 0, v === 2 ? 1 : 0], o * 3);
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setAttribute("aShard", new THREE.BufferAttribute(shard, 4));
  g.setAttribute("aBary", new THREE.BufferAttribute(bary, 3));
  return g;
}

const easeOut = (x: number) => 1 - Math.pow(1 - x, 3);
const easeInOut = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);

export default function ShardBackdrop({ src = "/bg_19.jpg" }: { src?: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fallbackRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let renderer: THREE.WebGLRenderer;
    try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true }); } catch { return; }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.setClearColor(0x000000, 0); // gaps show the dim CSS picture behind

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 50);
    const mouse = new THREE.Vector2(), mouseTarget = new THREE.Vector2();
    const u = {
      uTex: { value: null as THREE.Texture | null }, uTime: { value: 0 }, uPlane: { value: new THREE.Vector2(10, 6) },
      uDepth: { value: 0.4 }, uBreak: { value: 0 }, uCharge: { value: 0 }, uRing: { value: -1 }, uFlash: { value: 0 },
      uOrigin: { value: new THREE.Vector2() }, uMouse: { value: mouse }, uCam: { value: camera.position },
    };
    const geo = buildShards();
    const mat = new THREE.ShaderMaterial({ uniforms: u, vertexShader: VERT, fragmentShader: FRAG, side: THREE.DoubleSide });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false;
    scene.add(mesh);

    let imgAspect = 16 / 9, loaded = false, raf = 0;
    const layout = () => {
      const w = canvas.clientWidth || 1, h = canvas.clientHeight || 1;
      renderer.setSize(w, h, false);
      camera.aspect = w / h; camera.updateProjectionMatrix();
      const hv = 2 * CAM_Z * Math.tan(THREE.MathUtils.degToRad(FOV / 2)), wv = hv * camera.aspect;
      const [pw, ph] = camera.aspect > imgAspect ? [wv * OVERSCAN, (wv * OVERSCAN) / imgAspect] : [hv * OVERSCAN * imgAspect, hv * OVERSCAN];
      u.uPlane.value.set(pw, ph); u.uDepth.value = ph * 0.055;
    };

    // loop: hold -> charge -> burst -> hang -> reform
    let phase = "hold", start = -1, shock = 0, ringStart = -9;
    const go = (p: string, t: number) => { phase = p; start = t; };
    const rig = (t: number, ms: number) => {
      if (start < 0) start = t;
      const el = t - start;
      let brk = 0, charge = 0;
      if (phase === "hold" && el > HOLD) { u.uOrigin.value.set((Math.random() - 0.5) * 0.6, (Math.random() - 0.5) * 0.4); go("charge", t); }
      else if (phase === "charge") { charge = Math.min(el / CHARGE, 1); if (el > CHARGE) { go("burst", t); shock = 1; u.uFlash.value = 1; ringStart = t; } }
      else if (phase === "burst") { brk = easeOut(Math.min(el / BURST, 1)); if (el > BURST) go("hang", t); }
      else if (phase === "hang") { brk = 1; if (el > HANG) go("reform", t); }
      else if (phase === "reform") { brk = 1 - easeInOut(Math.min(el / REFORM, 1)); if (el > REFORM) { go("hold", t); shock = 0.3; u.uFlash.value = 0.6; } }
      shock *= Math.exp(-ms / 700);
      u.uFlash.value *= Math.exp(-ms / 350);
      const trem = charge * charge;
      const sh = (a: number, b: number) => (Math.sin(t * a) + Math.sin(t * b + 1)) * 0.5 * (0.08 * shock + 0.02 * trem);
      const sway = (a: number, b: number, c: number) => Math.sin(t * a) + 0.6 * Math.sin(t * b + 1.3) + 0.3 * Math.sin(t * c + 2.1);
      camera.position.set(
        mouse.x * 0.22 + sway(1.3, 2.7, 5.1) * 0.016 + sh(37, 53) + Math.sin(t * 0.08) * 0.12,
        mouse.y * 0.14 + sway(1.1, 3.1, 4.3) * 0.016 + sh(43, 61) + Math.cos(t * 0.06) * 0.07,
        CAM_Z + Math.sin(t * 0.1) * 0.15 - shock * 0.15 - brk * 0.08,
      );
      camera.lookAt(0, 0, 0);
      camera.rotateZ(Math.sin(t * 0.9) * 0.0015 + Math.sin(t * 41) * 0.007 * shock);
      u.uTime.value = t; u.uBreak.value = brk; u.uCharge.value = charge;
      u.uRing.value = t - ringStart < 1.3 ? (t - ringStart) * 1.2 : -1;
    };

    let last = performance.now();
    const frame = (now: number) => {
      const ms = Math.min(Math.max(now - last, 0), 50); last = now;
      mouse.lerp(mouseTarget, 0.04);
      rig(now / 1000, ms);
      renderer.render(scene, camera);
      raf = requestAnimationFrame(frame);
    };
    const onPointer = (e: PointerEvent) => mouseTarget.set((e.clientX / innerWidth) * 2 - 1, -((e.clientY / innerHeight) * 2 - 1));
    const onVis = () => { cancelAnimationFrame(raf); if (!document.hidden && loaded && !reduce) { last = performance.now(); raf = requestAnimationFrame(frame); } };
    const still = () => { camera.position.set(0, 0, CAM_Z); camera.lookAt(0, 0, 0); renderer.render(scene, camera); };

    const ro = new ResizeObserver(() => { layout(); if (loaded && reduce) still(); });
    ro.observe(canvas);
    new THREE.TextureLoader().load(src, (tex) => {
      tex.minFilter = THREE.LinearFilter; tex.generateMipmaps = false;
      tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
      u.uTex.value = tex;
      const img = tex.image as { width: number; height: number };
      imgAspect = img.width / img.height;
      layout(); loaded = true; canvas.style.opacity = "1";
      if (fallbackRef.current) fallbackRef.current.style.opacity = "0";
      if (reduce) still();
      else {
        addEventListener("pointermove", onPointer, { passive: true });
        document.addEventListener("visibilitychange", onVis);
        last = performance.now(); start = -1; raf = requestAnimationFrame(frame);
      }
    });
    layout();

    return () => {
      cancelAnimationFrame(raf); ro.disconnect();
      removeEventListener("pointermove", onPointer); document.removeEventListener("visibilitychange", onVis);
      u.uTex.value?.dispose(); geo.dispose(); mat.dispose(); renderer.dispose();
    };
  }, [src]);

  return (
    <div className="absolute inset-0 overflow-hidden bg-[#040208]">
      <div ref={fallbackRef} className="absolute inset-0 bg-cover bg-center transition-opacity duration-700" style={{ backgroundImage: `url('${src}')`, filter: "brightness(.3) saturate(.6)" }} />
      <canvas ref={canvasRef} aria-hidden className="absolute inset-0 w-full h-full pointer-events-none transition-opacity duration-700" style={{ opacity: 0 }} />
    </div>
  );
}