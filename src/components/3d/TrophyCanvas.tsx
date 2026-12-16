import { Canvas, useFrame } from "@react-three/fiber";
import { Center, Environment, OrbitControls, useGLTF } from "@react-three/drei";
import { Component, Suspense, useMemo, useRef, type ReactNode } from "react";
import { Box3, Vector3, type Group, type Mesh, type MeshStandardMaterial } from "three";

const MODEL = "/models/aegis.glb";

/** A missing model or HDR file hides just that piece instead of crashing the page. */
class AssetBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

function AegisModel() {
  const { scene } = useGLTF(MODEL);
  const groupRef = useRef<Group>(null);

  // Gold look, plus a scale that makes any model 2 units at its widest.
  const scale = useMemo(() => {
    scene.traverse((child) => {
      const mesh = child as Mesh;
      if (!mesh.isMesh) return;
      const material = mesh.material as MeshStandardMaterial;
      material.metalness = 1;
      material.roughness = 0.18;
      material.envMapIntensity = 1.35;
    });
    const size = new Box3().setFromObject(scene).getSize(new Vector3());
    return 2 / Math.max(size.x, size.y, size.z);
  }, [scene]);

  // Slow float, no spinning (the user can drag to rotate).
  useFrame(({ clock }) => {
    if (groupRef.current) groupRef.current.position.y = Math.sin(clock.getElapsedTime() * 0.5) * 0.08;
  });

  return (
    <group ref={groupRef}>
      <group scale={scale} rotation={[-0.01, -1.37, 0]}>
        {/* Center puts the model's middle at 0,0,0 wherever its pivot is */}
        <Center>
          <primitive object={scene} />
        </Center>
      </group>
    </group>
  );
}

export default function TrophyCanvas() {
  return (
    <div className="w-full h-full">
      {/* Camera looks at the centre, so the model is centred at every screen size.
          resize.offsetSize ignores CSS transforms when measuring the canvas. */}
      <Canvas camera={{ position: [1.1, -0.3, 3.83], fov: 35 }} gl={{ antialias: true }} resize={{ offsetSize: true }}>
        <ambientLight intensity={0.18} />
        <directionalLight position={[0, 2, 3]} intensity={3.2} />
        <directionalLight position={[-3, -2, -4]} intensity={1.8} />
        <pointLight position={[0, 0, -3]} intensity={1.2} />

        <AssetBoundary>
          <Suspense fallback={null}>
            <AegisModel />
          </Suspense>
        </AssetBoundary>
        <AssetBoundary>
          <Suspense fallback={null}>
            {/* gold / chrome HDR reflections */}
            <Environment preset="studio" resolution={256} />
          </Suspense>
        </AssetBoundary>

        <OrbitControls enablePan={false} enableZoom={false} enableDamping dampingFactor={0.05} />
      </Canvas>
    </div>
  );
}

useGLTF.preload(MODEL);