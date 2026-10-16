import { useEffect, useRef } from "react";
import * as THREE from "three";

/**
 * Sharingan-style Three.js scene.
 * Uses your existing eye PNGs + glow colours (nothing about the phases changes).
 * Adds: 3D tilt toward the cursor, layered parallax eye, orbiting chakra
 * particles, a pulsing halo, and a shockwave burst every time the phase changes.
 */

export const EYE_SCENE_SIZE = 112; // px, canvas is square

type Props = { src: string; glowColor: string; phase: number };

type SceneApi = { setPhase: (src: string, color: string, phase: number, burst: boolean) => void };

function softDot(inner = 0, color = "255,255,255") {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d")!;
  const grad = g.createRadialGradient(32, 32, inner, 32, 32, 32);
  grad.addColorStop(0, `rgba(${color},1)`);
  grad.addColorStop(0.35, `rgba(${color},0.45)`);
  grad.addColorStop(1, `rgba(${color},0)`);
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export default function EyeScene({ src, glowColor, phase }: Props) {
  const mountRef = useRef<HTMLDivElement>(null);
  const apiRef = useRef<SceneApi | null>(null);
  const firstRun = useRef(true);

  /* ── build scene once ── */
  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    const S = EYE_SCENE_SIZE;
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(S, S);
    renderer.setClearColor(0x000000, 0);
    renderer.domElement.style.cssText = "display:block;width:100%;height:100%;pointer-events:none;";
    mount.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 20);
    camera.position.z = 4;

    const color = new THREE.Color(glowColor);
    const loader = new THREE.TextureLoader();
    const textures = new Map<string, THREE.Texture>();
    const getTex = (url: string) => {
      let t = textures.get(url);
      if (!t) {
        t = loader.load(url);
        t.colorSpace = THREE.SRGBColorSpace;
        textures.set(url, t);
      }
      return t;
    };

    /* halo (behind everything) */
    const haloTex = softDot(0);
    const halo = new THREE.Mesh(
      new THREE.PlaneGeometry(2.1, 2.1),
      new THREE.MeshBasicMaterial({
        map: haloTex, color, transparent: true, opacity: 0.55,
        blending: THREE.AdditiveBlending, depthWrite: false,
      })
    );
    halo.position.z = -0.4;
    scene.add(halo);

    /* eye group: back parallax layer + main layer */
    const eyeGroup = new THREE.Group();
    scene.add(eyeGroup);

    const eyeGeo = new THREE.PlaneGeometry(1.22, 1.22);
    const backEye = new THREE.Mesh(
      eyeGeo,
      new THREE.MeshBasicMaterial({
        map: getTex(src), color, transparent: true, opacity: 0.5,
        blending: THREE.AdditiveBlending, depthWrite: false,
      })
    );
    backEye.position.z = -0.12;
    backEye.scale.setScalar(1.14);
    const mainEye = new THREE.Mesh(
      eyeGeo,
      new THREE.MeshBasicMaterial({ map: getTex(src), transparent: true, depthWrite: false })
    );
    eyeGroup.add(backEye, mainEye);

    /* thin chakra ring that counter-rotates */
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.74, 0.765, 64),
      new THREE.MeshBasicMaterial({
        color, transparent: true, opacity: 0.55, side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending, depthWrite: false,
      })
    );
    ring.position.z = 0.05;
    scene.add(ring);

    /* shockwave ring (phase change) */
    const shock = new THREE.Mesh(
      new THREE.RingGeometry(0.62, 0.68, 64),
      new THREE.MeshBasicMaterial({
        color, transparent: true, opacity: 0, side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending, depthWrite: false,
      })
    );
    scene.add(shock);

    /* orbiting particles */
    const COUNT = 110;
    const pos = new Float32Array(COUNT * 3);
    const seed = Array.from({ length: COUNT }, () => ({
      a: Math.random() * Math.PI * 2,
      r: 0.62 + Math.random() * 0.34,
      sp: (0.25 + Math.random() * 0.8) * (Math.random() < 0.5 ? 1 : -1),
      off: Math.random() * Math.PI * 2,
    }));
    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    const pMat = new THREE.PointsMaterial({
      map: softDot(0), color, size: 0.085, transparent: true, opacity: 0.9,
      blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true,
    });
    const points = new THREE.Points(pGeo, pMat);
    scene.add(points);

    /* state */
    let phaseIdx = phase;
    let burst = 0;
    let hover = 0; // eased 0..1
    let hoverTarget = 0;
    const tiltTarget = { x: 0, y: 0 };

    const onMove = (e: MouseEvent) => {
      const r = mount.getBoundingClientRect();
      const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      const dx = e.clientX - cx, dy = e.clientY - cy;
      tiltTarget.y = THREE.MathUtils.clamp(dx / 260, -1, 1) * 0.55;
      tiltTarget.x = THREE.MathUtils.clamp(dy / 260, -1, 1) * 0.55;
      hoverTarget = Math.hypot(dx, dy) < 38 ? 1 : 0;
    };
    window.addEventListener("mousemove", onMove);

    apiRef.current = {
      setPhase(url, col, p, doBurst) {
        phaseIdx = p;
        color.set(col);
        const tex = getTex(url);
        (mainEye.material as THREE.MeshBasicMaterial).map = tex;
        (backEye.material as THREE.MeshBasicMaterial).map = tex;
        (mainEye.material as THREE.MeshBasicMaterial).needsUpdate = true;
        (backEye.material as THREE.MeshBasicMaterial).needsUpdate = true;
        (halo.material as THREE.MeshBasicMaterial).color.copy(color);
        (backEye.material as THREE.MeshBasicMaterial).color.copy(color);
        (ring.material as THREE.MeshBasicMaterial).color.copy(color);
        (shock.material as THREE.MeshBasicMaterial).color.copy(color);
        pMat.color.copy(color);
        if (doBurst) burst = 1;
      },
    };
    apiRef.current.setPhase(src, glowColor, phase, false);

    /* loop */
    const clock = new THREE.Clock();
    let raf = 0;
    const tick = () => {
      raf = requestAnimationFrame(tick);
      const dt = Math.min(clock.getDelta(), 0.05);
      const t = clock.elapsedTime;
      const motion = reduceMotion ? 0.15 : 1;
      const intensity = 0.55 + phaseIdx * 0.2; // grows with each phase

      hover += (hoverTarget - hover) * Math.min(1, dt * 6);
      burst = Math.max(0, burst - dt * 1.4);

      // spin (original 8s/rev, faster on hover + burst)
      const spin = (0.785 + hover * 1.6 + burst * 5) * motion;
      eyeGroup.rotation.z -= spin * dt;
      ring.rotation.z += spin * 0.6 * dt;

      // 3D tilt + breathing wobble
      eyeGroup.rotation.x += (tiltTarget.x - eyeGroup.rotation.x) * Math.min(1, dt * 5);
      eyeGroup.rotation.y += (tiltTarget.y - eyeGroup.rotation.y) * Math.min(1, dt * 5);
      ring.rotation.x = eyeGroup.rotation.x * 1.4;
      ring.rotation.y = eyeGroup.rotation.y * 1.4;

      const pulse = 1 + Math.sin(t * 3.1) * 0.05 * motion;
      eyeGroup.scale.setScalar((1 + burst * 0.35 + hover * 0.08) * pulse);

      // halo
      halo.scale.setScalar((0.9 + intensity * 0.25 + burst * 0.5) * (1 + Math.sin(t * 2.4) * 0.06 * motion));
      (halo.material as THREE.MeshBasicMaterial).opacity = Math.min(1, 0.35 * intensity + hover * 0.25 + burst * 0.4);
      (backEye.material as THREE.MeshBasicMaterial).opacity = 0.35 + 0.1 * phaseIdx + burst * 0.3;

      // shockwave
      const sm = shock.material as THREE.MeshBasicMaterial;
      sm.opacity = burst * 0.9;
      shock.scale.setScalar(0.8 + (1 - burst) * 1.5);

      // particles
      const visible = 40 + phaseIdx * 18;
      pGeo.setDrawRange(0, visible);
      const speedBoost = (0.6 + phaseIdx * 0.25 + hover * 1.2 + burst * 3) * motion;
      const spread = 1 + burst * 0.5;
      for (let i = 0; i < COUNT; i++) {
        const s = seed[i];
        s.a += s.sp * dt * speedBoost;
        const r = (s.r + Math.sin(t * 1.3 + s.off) * 0.06) * spread;
        pos[i * 3]     = Math.cos(s.a) * r;
        pos[i * 3 + 1] = Math.sin(s.a) * r * 0.92;
        pos[i * 3 + 2] = Math.sin(s.a * 2 + s.off) * 0.35;
      }
      pGeo.attributes.position.needsUpdate = true;
      points.rotation.x = eyeGroup.rotation.x * 0.8;
      points.rotation.y = eyeGroup.rotation.y * 0.8 + t * 0.15 * motion;
      pMat.opacity = 0.55 + intensity * 0.35;

      renderer.render(scene, camera);
    };
    tick();

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("mousemove", onMove);
      apiRef.current = null;
      textures.forEach(t => t.dispose());
      haloTex.dispose();
      (pMat.map as THREE.Texture | null)?.dispose();
      [eyeGeo, halo.geometry, ring.geometry, shock.geometry, pGeo].forEach(g => g.dispose());
      [halo, backEye, mainEye, ring, shock].forEach(m => (m.material as THREE.Material).dispose());
      pMat.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === mount) mount.removeChild(renderer.domElement);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* ── react to phase changes ── */
  useEffect(() => {
    apiRef.current?.setPhase(src, glowColor, phase, !firstRun.current);
    firstRun.current = false;
  }, [src, glowColor, phase]);

  return <div ref={mountRef} style={{ width: EYE_SCENE_SIZE, height: EYE_SCENE_SIZE }} aria-hidden="true" />;
}
