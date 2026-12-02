import { useMemo, useRef } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import * as THREE from 'three';

interface SceneProps {
  pointerTilt: { x: number; y: number };
  reduceMotion: boolean;
}

function CeramicLatteAssembly({ pointerTilt, reduceMotion }: SceneProps) {
  const groupRef = useRef<THREE.Group>(null);
  const bean1Ref = useRef<THREE.Group>(null);
  const bean2Ref = useRef<THREE.Group>(null);
  const bean3Ref = useRef<THREE.Group>(null);

  // Realistic stoneware coffee cup silhouette via LatheGeometry
  const cupOuterGeo = useMemo(() => {
    const pts = [
      new THREE.Vector2(0.0, -0.58),
      new THREE.Vector2(0.42, -0.58),
      new THREE.Vector2(0.46, -0.53),
      new THREE.Vector2(0.62, -0.25),
      new THREE.Vector2(0.76, 0.14),
      new THREE.Vector2(0.82, 0.48),
      new THREE.Vector2(0.83, 0.56),
      new THREE.Vector2(0.79, 0.59),
      new THREE.Vector2(0.74, 0.56),
      new THREE.Vector2(0.71, 0.44),
      new THREE.Vector2(0.54, -0.28),
      new THREE.Vector2(0.0, -0.46),
    ];
    return new THREE.LatheGeometry(pts, 48);
  }, []);

  // Matching shallow ceramic saucer
  const saucerGeo = useMemo(() => {
    const pts = [
      new THREE.Vector2(0.0, -0.71),
      new THREE.Vector2(0.56, -0.71),
      new THREE.Vector2(0.92, -0.68),
      new THREE.Vector2(1.22, -0.57),
      new THREE.Vector2(1.25, -0.54),
      new THREE.Vector2(1.21, -0.52),
      new THREE.Vector2(0.90, -0.62),
      new THREE.Vector2(0.54, -0.65),
      new THREE.Vector2(0.0, -0.65),
    ];
    return new THREE.LatheGeometry(pts, 48);
  }, []);

  useFrame((state) => {
    const t = state.clock.getElapsedTime();
    if (groupRef.current) {
      if (reduceMotion) {
        groupRef.current.position.y = 0.08;
        groupRef.current.rotation.set(0.32, -0.35, 0.02);
      } else {
        groupRef.current.position.y = 0.08 + Math.sin(t * 1.15) * 0.065;
        const targetRotY = -0.32 + Math.sin(t * 0.48) * 0.28 + pointerTilt.x * 0.35;
        const targetRotX = 0.34 + Math.cos(t * 0.42) * 0.04 + pointerTilt.y * 0.2;
        groupRef.current.rotation.y = THREE.MathUtils.lerp(groupRef.current.rotation.y, targetRotY, 0.06);
        groupRef.current.rotation.x = THREE.MathUtils.lerp(groupRef.current.rotation.x, targetRotX, 0.06);
        groupRef.current.rotation.z = Math.sin(t * 0.65) * 0.025;
      }
    }

    if (!reduceMotion) {
      if (bean1Ref.current) {
        bean1Ref.current.position.y = 0.65 + Math.sin(t * 1.4 + 0.5) * 0.08;
        bean1Ref.current.rotation.y = t * 0.45;
      }
      if (bean2Ref.current) {
        bean2Ref.current.position.y = -0.25 + Math.cos(t * 1.2 + 1.4) * 0.07;
        bean2Ref.current.rotation.y = -t * 0.38;
      }
      if (bean3Ref.current) {
        bean3Ref.current.position.y = 0.42 + Math.sin(t * 1.3 + 2.5) * 0.06;
        bean3Ref.current.rotation.z = Math.sin(t * 0.7) * 0.2 + 0.5;
      }
    }
  });

  return (
    <group>
      <group ref={groupRef} rotation={[0.34, -0.32, 0.02]} position={[0, 0.08, 0]}>
        {/* Ceramic Cup Body */}
        <mesh geometry={cupOuterGeo} castShadow receiveShadow>
          <meshPhysicalMaterial
            color="#F5EDE3"
            roughness={0.22}
            metalness={0.02}
            clearcoat={0.85}
            clearcoatRoughness={0.14}
            reflectivity={0.65}
          />
        </mesh>

        {/* Warm Caramel Glaze Rim Accent */}
        <mesh position={[0, 0.575, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.785, 0.022, 16, 48]} />
          <meshPhysicalMaterial color="#C89F7A" roughness={0.3} clearcoat={0.6} />
        </mesh>

        {/* Ergonomic Cup Handle */}
        <mesh position={[0.78, 0.08, 0]} rotation={[0, 0, -Math.PI * 0.48]} castShadow>
          <torusGeometry args={[0.31, 0.068, 20, 40, Math.PI * 1.12]} />
          <meshPhysicalMaterial
            color="#F5EDE3"
            roughness={0.22}
            clearcoat={0.85}
            clearcoatRoughness={0.14}
          />
        </mesh>

        {/* Espresso & Crema Base Surface */}
        <mesh position={[0, 0.41, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[0.71, 48]} />
          <meshStandardMaterial color="#8B4D24" roughness={0.26} metalness={0.04} />
        </mesh>

        {/* Microfoam Latte Ring */}
        <mesh position={[0, 0.414, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.16, 0.52, 48]} />
          <meshStandardMaterial color="#E6C8A7" roughness={0.55} />
        </mesh>

        {/* Center Foam Rosette Core */}
        <mesh position={[0, 0.417, 0.05]} rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[0.21, 36]} />
          <meshStandardMaterial color="#FAF3EC" roughness={0.6} />
        </mesh>

        {/* Ceramic Saucer */}
        <mesh geometry={saucerGeo} castShadow receiveShadow>
          <meshPhysicalMaterial
            color="#EFE4D7"
            roughness={0.25}
            metalness={0.02}
            clearcoat={0.8}
            clearcoatRoughness={0.16}
          />
        </mesh>
      </group>

      {/* Orbiting Roasted Coffee Beans */}
      <group ref={bean1Ref} position={[-1.25, 0.65, -0.25]} rotation={[0.4, 0.3, -0.5]}>
        <CoffeeBeanMesh scale={0.18} />
      </group>
      <group ref={bean2Ref} position={[1.3, -0.25, 0.18]} rotation={[-0.3, -0.4, 0.6]}>
        <CoffeeBeanMesh scale={0.15} />
      </group>
      <group ref={bean3Ref} position={[1.05, 0.42, -0.5]} rotation={[0.2, 0.8, 0.4]}>
        <CoffeeBeanMesh scale={0.13} />
      </group>

      {/* Soft Contact Shadow Plane */}
      <mesh position={[0, -0.84, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <circleGeometry args={[1.45, 48]} />
        <shadowMaterial opacity={0.16} />
      </mesh>
    </group>
  );
}

function CoffeeBeanMesh({ scale = 0.16 }: { scale?: number }) {
  return (
    <group scale={scale}>
      <mesh scale={[0.78, 1.15, 0.58]} castShadow>
        <sphereGeometry args={[1, 24, 24]} />
        <meshPhysicalMaterial
          color="#4E2813"
          roughness={0.34}
          clearcoat={0.42}
          clearcoatRoughness={0.28}
        />
      </mesh>
      {/* Subtle crease */}
      <mesh position={[0, 0, 0.46]} scale={[0.1, 0.96, 0.16]}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color="#230F05" roughness={0.8} />
      </mesh>
    </group>
  );
}

export default function CoffeeCupScene({ pointerTilt, reduceMotion }: SceneProps) {
  return (
    <Canvas
      shadows
      dpr={[1, 1.75]}
      camera={{ position: [0, 0.45, 4.15], fov: 35 }}
      gl={{ antialias: true, alpha: true, powerPreference: 'high-performance' }}
      style={{ background: 'transparent' }}
    >
      <ambientLight intensity={0.95} color="#FFF6EC" />
      <hemisphereLight args={['#FFF8F0', '#C99B72', 0.65]} />
      <directionalLight
        position={[3.2, 4.5, 3.5]}
        intensity={1.55}
        color="#FFF5EA"
        castShadow
        shadow-mapSize-width={512}
        shadow-mapSize-height={512}
        shadow-bias={-0.0005}
      />
      <directionalLight position={[-3.5, 1.5, -2.5]} intensity={0.65} color="#E6B88A" />
      <pointLight position={[0, 2.2, 2.2]} intensity={0.55} color="#FFE7CC" />

      <CeramicLatteAssembly pointerTilt={pointerTilt} reduceMotion={reduceMotion} />
    </Canvas>
  );
}
