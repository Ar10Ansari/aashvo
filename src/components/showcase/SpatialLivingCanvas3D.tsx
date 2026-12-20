import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

export type LivingSpaceMode = 'flatmates' | 'family_stays' | 'entire_flats';
export type CameraPreset = 'isometric' | 'front' | 'aerial';

interface SpatialLivingCanvas3DProps {
  mode: LivingSpaceMode;
  preset: CameraPreset;
  onWebGLUnavailable?: () => void;
}

const PRESET_ANGLES: Record<CameraPreset, { azimuth: number; polar: number; dist: number }> = {
  isometric: { azimuth: 0.62, polar: 0.36, dist: 12.2 },
  front: { azimuth: 0.04, polar: 0.2, dist: 11.4 },
  aerial: { azimuth: 0.78, polar: 0.9, dist: 12.8 },
};

function createSoftShadowTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const grad = ctx.createRadialGradient(128, 128, 14, 128, 128, 126);
  grad.addColorStop(0, 'rgba(14, 30, 22, 0.34)');
  grad.addColorStop(0.55, 'rgba(14, 30, 22, 0.14)');
  grad.addColorStop(1, 'rgba(14, 30, 22, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  const texture = new THREE.CanvasTexture(canvas);
  texture.needsUpdate = true;
  return texture;
}

/**
 * Interactive 3D Architectural Pavilion built with procedural PBR materials,
 * beveled travertine slabs, reflective glass curtain walls, oiled cedar soffits,
 * and studio PMREM environment lighting.
 */
export const SpatialLivingCanvas3D: React.FC<SpatialLivingCanvas3DProps> = ({
  mode,
  preset,
  onWebGLUnavailable,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const modeRef = useRef<LivingSpaceMode>(mode);
  const targetRotationRef = useRef({ ...PRESET_ANGLES[preset] });
  const currentRotationRef = useRef({ ...PRESET_ANGLES[preset] });
  const hoverOffsetRef = useRef({ x: 0, y: 0 });
  const aspectRef = useRef(1.4);
  const [isGrabbing, setIsGrabbing] = useState(false);

  useEffect(() => {
    modeRef.current = mode;
  }, [mode]);

  useEffect(() => {
    targetRotationRef.current = { ...PRESET_ANGLES[preset] };
  }, [preset]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const testCanvas = document.createElement('canvas');
    const gl = testCanvas.getContext('webgl2') || testCanvas.getContext('webgl');
    if (!gl) {
      onWebGLUnavailable?.();
      return;
    }

    let renderer: THREE.WebGLRenderer;
    let pmrem: THREE.PMREMGenerator | null = null;
    let envRT: THREE.WebGLRenderTarget | null = null;
    const geometries: THREE.BufferGeometry[] = [];
    const materials: THREE.Material[] = [];
    const textures: THREE.Texture[] = [];

    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        preserveDrawingBuffer: true,
        powerPreference: 'high-performance',
      });
    } catch {
      onWebGLUnavailable?.();
      return;
    }

    const width = Math.max(container.clientWidth, 300);
    const height = Math.max(container.clientHeight, 260);
    aspectRef.current = width / height;
    const isMobile = typeof window !== 'undefined' && window.innerWidth < 768;

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isMobile ? 1.5 : 2));
    renderer.setSize(width, height);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.06;
    renderer.shadowMap.enabled = !isMobile;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.touchAction = 'pan-y';

    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();

    // Studio IBL environment so glass, bronze mullions, and water catch crisp reflections
    try {
      pmrem = new THREE.PMREMGenerator(renderer);
      const roomEnv = new RoomEnvironment();
      envRT = pmrem.fromScene(roomEnv, 0.04);
      scene.environment = envRT.texture;
      scene.environmentIntensity = 0.72;
      roomEnv.dispose();
    } catch {
      // Fallback safely to analytical lights if PMREM isn't supported in virtual GPUs
    }

    const camera = new THREE.PerspectiveCamera(34, width / height, 0.1, 100);

    // Calibrated Architectural Daylight + Interior Hearth Illumination
    const hemi = new THREE.HemisphereLight(0xfcf9f2, 0x1e382b, 0.62);
    scene.add(hemi);

    const keySun = new THREE.DirectionalLight(0xfff1dc, 1.5);
    keySun.position.set(8, 12, 7);
    if (!isMobile) {
      keySun.castShadow = true;
      keySun.shadow.mapSize.set(1024, 1024);
      keySun.shadow.camera.near = 2;
      keySun.shadow.camera.far = 28;
      const b = 5.6;
      keySun.shadow.camera.left = -b;
      keySun.shadow.camera.right = b;
      keySun.shadow.camera.top = b;
      keySun.shadow.camera.bottom = -b;
      keySun.shadow.bias = -0.0005;
    }
    scene.add(keySun);

    const coolRim = new THREE.DirectionalLight(0xd9e8df, 0.48);
    coolRim.position.set(-7, 5, -6);
    scene.add(coolRim);

    // Warm Golden Interior Light glowing outward across the deck & water basin
    const loungeGlowLight = new THREE.PointLight(0xffcb80, 2.4, 7.5, 1.8);
    loungeGlowLight.position.set(0.1, 0.45, 0.25);
    scene.add(loungeGlowLight);

    const regGeo = <T extends THREE.BufferGeometry>(g: T): T => {
      geometries.push(g);
      return g;
    };
    const regMat = <T extends THREE.Material>(m: T): T => {
      materials.push(m);
      return m;
    };

    // Architectural Material Palette
    const travertineMat = regMat(
      new THREE.MeshStandardMaterial({
        color: 0xece5d7,
        roughness: 0.76,
        metalness: 0.02,
      }),
    );
    const warmDeckMat = regMat(
      new THREE.MeshStandardMaterial({
        color: 0xd8c8ae,
        roughness: 0.68,
        metalness: 0.04,
      }),
    );
    const oiledOakMat = regMat(
      new THREE.MeshStandardMaterial({
        color: 0x9c7248,
        roughness: 0.56,
        metalness: 0.06,
      }),
    );
    const obsidianSlateMat = regMat(
      new THREE.MeshStandardMaterial({
        color: 0x162b21,
        roughness: 0.72,
        metalness: 0.06,
      }),
    );
    const deepCharcoalMat = regMat(
      new THREE.MeshStandardMaterial({
        color: 0x182620,
        roughness: 0.76,
        metalness: 0.05,
      }),
    );
    const brushedBronzeMat = regMat(
      new THREE.MeshStandardMaterial({
        color: 0xb69567,
        roughness: 0.34,
        metalness: 0.78,
      }),
    );
    const curtainGlassMat = regMat(
      new THREE.MeshPhysicalMaterial({
        color: 0x203b2f,
        transparent: true,
        opacity: 0.38,
        roughness: 0.06,
        metalness: 0.1,
        ior: 1.5,
        reflectivity: 0.85,
        clearcoat: 1.0,
        clearcoatRoughness: 0.05,
      }),
    );
    const waterBasinMat = regMat(
      new THREE.MeshPhysicalMaterial({
        color: 0x122a20,
        roughness: 0.04,
        metalness: 0.12,
        clearcoat: 1.0,
        clearcoatRoughness: 0.03,
        reflectivity: 0.95,
      }),
    );
    const boucleFabricMat = regMat(
      new THREE.MeshStandardMaterial({
        color: 0xf4efe6,
        roughness: 0.92,
        metalness: 0.0,
      }),
    );
    const warmCoveEmissive = regMat(
      new THREE.MeshStandardMaterial({
        color: 0xe6be82,
        emissive: 0xffbc68,
        emissiveIntensity: 0.48,
        roughness: 0.45,
      }),
    );
    const botanicalDarkMat = regMat(
      new THREE.MeshStandardMaterial({
        color: 0x294b3b,
        roughness: 0.82,
      }),
    );
    const botanicalSageMat = regMat(
      new THREE.MeshStandardMaterial({
        color: 0x3f6552,
        roughness: 0.78,
      }),
    );

    const pavilionGroup = new THREE.Group();
    scene.add(pavilionGroup);

    // 1. Soft Studio Contact Shadow Plane (grounds pavilion smoothly)
    const shadowTex = createSoftShadowTexture();
    if (shadowTex) {
      textures.push(shadowTex);
      const shadowPlane = new THREE.Mesh(
        regGeo(new THREE.PlaneGeometry(10.8, 7.6)),
        regMat(
          new THREE.MeshBasicMaterial({
            map: shadowTex,
            transparent: true,
            depthWrite: false,
            opacity: 0.9,
          }),
        ),
      );
      shadowPlane.rotation.x = -Math.PI / 2;
      shadowPlane.position.y = -0.98;
      pavilionGroup.add(shadowPlane);
    }

    // Whisper-light spatial perimeter ring
    const horizonRing = new THREE.Mesh(
      regGeo(new THREE.RingGeometry(4.45, 4.48, 96)),
      regMat(
        new THREE.MeshBasicMaterial({
          color: 0xb69567,
          transparent: true,
          opacity: 0.24,
          side: THREE.DoubleSide,
        }),
      ),
    );
    horizonRing.rotation.x = -Math.PI / 2;
    horizonRing.position.y = -0.96;
    pavilionGroup.add(horizonRing);

    // 2. Stepped Travertine Base Plinth + Shadow Reveal
    const subPlinth = new THREE.Mesh(regGeo(new RoundedBoxGeometry(6.5, 0.14, 4.2, 2, 0.03)), deepCharcoalMat);
    subPlinth.position.y = -0.9;
    subPlinth.receiveShadow = true;
    pavilionGroup.add(subPlinth);

    const plinthSlab = new THREE.Mesh(regGeo(new RoundedBoxGeometry(7.1, 0.2, 4.7, 3, 0.045)), travertineMat);
    plinthSlab.position.y = -0.73;
    plinthSlab.receiveShadow = true;
    plinthSlab.castShadow = true;
    pavilionGroup.add(plinthSlab);

    // 3. Calm Reflecting Infinity Water Basin + Stepping Pavers
    const waterTray = new THREE.Mesh(regGeo(new RoundedBoxGeometry(2.65, 0.06, 1.85, 2, 0.02)), waterBasinMat);
    waterTray.position.set(2.02, -0.61, 1.25);
    waterTray.receiveShadow = true;
    pavilionGroup.add(waterTray);

    [-0.45, 0.1, 0.65].forEach((offsetX) => {
      const paver = new THREE.Mesh(regGeo(new RoundedBoxGeometry(0.42, 0.08, 0.56, 2, 0.015)), warmDeckMat);
      paver.position.set(1.95 + offsetX, -0.59, 1.25);
      paver.receiveShadow = true;
      pavilionGroup.add(paver);
    });

    // Warm Oak Interior Living Floor Deck
    const oakDeck = new THREE.Mesh(regGeo(new RoundedBoxGeometry(5.6, 0.1, 3.1, 2, 0.02)), oiledOakMat);
    oakDeck.position.set(-0.2, -0.58, -0.25);
    oakDeck.receiveShadow = true;
    pavilionGroup.add(oakDeck);

    // 4. Left Stucco Suite Mass + Acoustic Slats
    const leftCore = new THREE.Mesh(regGeo(new RoundedBoxGeometry(2.15, 1.5, 2.85, 3, 0.04)), obsidianSlateMat);
    leftCore.position.set(-1.75, 0.22, -0.25);
    leftCore.castShadow = true;
    leftCore.receiveShadow = true;
    pavilionGroup.add(leftCore);

    // Recessed dark-oak window portal with crisp bronze mullions & soft warm cove strip
    const leftFrame = new THREE.Mesh(regGeo(new RoundedBoxGeometry(1.72, 1.24, 0.14, 2, 0.02)), travertineMat);
    leftFrame.position.set(-1.75, 0.2, 1.15);
    pavilionGroup.add(leftFrame);

    const leftInnerTimber = new THREE.Mesh(regGeo(new RoundedBoxGeometry(1.48, 1.06, 0.06, 1, 0.01)), oiledOakMat);
    leftInnerTimber.position.set(-1.75, 0.2, 1.11);
    pavilionGroup.add(leftInnerTimber);

    const leftInnerGlow = new THREE.Mesh(regGeo(new RoundedBoxGeometry(1.36, 0.06, 0.04, 1, 0.01)), warmCoveEmissive);
    leftInnerGlow.position.set(-1.75, 0.68, 1.15);
    pavilionGroup.add(leftInnerGlow);

    const leftGlass = new THREE.Mesh(regGeo(new RoundedBoxGeometry(1.56, 1.12, 0.04, 1, 0.01)), curtainGlassMat);
    leftGlass.position.set(-1.75, 0.2, 1.2);
    pavilionGroup.add(leftGlass);

    [-2.02, -1.48].forEach((mx) => {
      const lm = new THREE.Mesh(regGeo(new RoundedBoxGeometry(0.032, 1.12, 0.06, 1, 0.008)), brushedBronzeMat);
      lm.position.set(mx, 0.2, 1.21);
      pavilionGroup.add(lm);
    });

    // 5. Central Transparent Glass Pavilion Atrium + Furnished Lounge Inside
    const atriumGroup = new THREE.Group();
    atriumGroup.position.set(0.35, 0, -0.15);
    pavilionGroup.add(atriumGroup);

    // Back oak acoustic slat wall inside atrium
    for (let i = -5; i <= 5; i++) {
      const slat = new THREE.Mesh(regGeo(new RoundedBoxGeometry(0.06, 1.42, 0.12, 1, 0.01)), oiledOakMat);
      slat.position.set(i * 0.16, 0.18, -1.25);
      slat.castShadow = true;
      atriumGroup.add(slat);
    }

    // Bouclé L-Sofa + Walnut Coffee Plinth inside transparent glass pavilion
    const sofaBase = new THREE.Mesh(regGeo(new RoundedBoxGeometry(1.35, 0.22, 0.56, 2, 0.04)), boucleFabricMat);
    sofaBase.position.set(-0.05, -0.4, -0.42);
    const sofaBack = new THREE.Mesh(regGeo(new RoundedBoxGeometry(1.35, 0.34, 0.16, 2, 0.04)), boucleFabricMat);
    sofaBack.position.set(-0.05, -0.22, -0.64);
    const coffeeTable = new THREE.Mesh(regGeo(new RoundedBoxGeometry(0.76, 0.08, 0.44, 2, 0.02)), oiledOakMat);
    coffeeTable.position.set(0.05, -0.38, 0.18);
    // Warm pendant globe lamp hanging from central atrium ceiling
    const pendantCord = new THREE.Mesh(regGeo(new THREE.CylinderGeometry(0.01, 0.01, 0.45, 8)), brushedBronzeMat);
    pendantCord.position.set(0.05, 0.72, 0.18);
    const pendantOrb = new THREE.Mesh(regGeo(new THREE.SphereGeometry(0.11, 20, 20)), warmCoveEmissive);
    pendantOrb.position.set(0.05, 0.47, 0.18);
    atriumGroup.add(sofaBase, sofaBack, coffeeTable, pendantCord, pendantOrb);

    // Front & Side Architectural Curtain Glass Panels + Anodized Bronze Mullions
    const frontGlassLeft = new THREE.Mesh(regGeo(new RoundedBoxGeometry(0.95, 1.44, 0.03, 1, 0.005)), curtainGlassMat);
    frontGlassLeft.position.set(-0.46, 0.18, 0.92);
    const frontGlassRight = new THREE.Mesh(regGeo(new RoundedBoxGeometry(0.95, 1.44, 0.03, 1, 0.005)), curtainGlassMat);
    frontGlassRight.position.set(0.56, 0.18, 0.92);
    atriumGroup.add(frontGlassLeft, frontGlassRight);

    [-0.95, 0.05, 1.05].forEach((mx) => {
      const mullion = new THREE.Mesh(regGeo(new RoundedBoxGeometry(0.04, 1.46, 0.06, 1, 0.01)), brushedBronzeMat);
      mullion.position.set(mx, 0.18, 0.92);
      atriumGroup.add(mullion);
    });

    // 6. Right Sliding Wing (Adapts cleanly across Living Modes!)
    const rightWingGroup = new THREE.Group();
    rightWingGroup.position.set(2.1, 0.22, -0.2);
    pavilionGroup.add(rightWingGroup);

    const rightWingVolume = new THREE.Mesh(regGeo(new RoundedBoxGeometry(1.75, 1.48, 2.35, 3, 0.04)), warmDeckMat);
    rightWingVolume.castShadow = true;
    rightWingVolume.receiveShadow = true;
    rightWingGroup.add(rightWingVolume);

    const rightOakInset = new THREE.Mesh(regGeo(new RoundedBoxGeometry(1.16, 1.06, 0.04, 1, 0.01)), oiledOakMat);
    rightOakInset.position.set(0, 0, 1.17);
    rightWingGroup.add(rightOakInset);

    const rightGlazing = new THREE.Mesh(regGeo(new RoundedBoxGeometry(1.22, 1.12, 0.04, 1, 0.01)), curtainGlassMat);
    rightGlazing.position.set(0, 0, 1.2);
    rightWingGroup.add(rightGlazing);

    const rightMullion = new THREE.Mesh(regGeo(new RoundedBoxGeometry(0.032, 1.12, 0.05, 1, 0.008)), brushedBronzeMat);
    rightMullion.position.set(0, 0, 1.21);
    rightWingGroup.add(rightMullion);

    // Brise-soleil Cedar Vertical Louvers on Right Wing
    for (let i = -4; i <= 4; i++) {
      const fin = new THREE.Mesh(regGeo(new RoundedBoxGeometry(0.035, 1.42, 0.14, 1, 0.008)), oiledOakMat);
      fin.position.set(0.9, 0, i * 0.24);
      fin.castShadow = true;
      rightWingGroup.add(fin);
    }

    // 7. Signature Cantilevered Lower Roof + Oiled Oak Soffit + Recessed Cove Glow
    const mainRoof = new THREE.Mesh(regGeo(new RoundedBoxGeometry(6.85, 0.14, 4.0, 3, 0.03)), deepCharcoalMat);
    mainRoof.position.set(0.15, 1.0, -0.08);
    mainRoof.castShadow = true;
    pavilionGroup.add(mainRoof);

    const mainSoffit = new THREE.Mesh(regGeo(new RoundedBoxGeometry(6.55, 0.04, 3.72, 2, 0.015)), oiledOakMat);
    mainSoffit.position.set(0.15, 0.91, -0.08);
    pavilionGroup.add(mainSoffit);

    const fasciaTrim = new THREE.Mesh(regGeo(new RoundedBoxGeometry(6.88, 0.025, 4.03, 1, 0.008)), brushedBronzeMat);
    fasciaTrim.position.set(0.15, 1.07, -0.08);
    pavilionGroup.add(fasciaTrim);

    const coveLightBar = new THREE.Mesh(regGeo(new RoundedBoxGeometry(2.2, 0.02, 0.05, 1, 0.005)), warmCoveEmissive);
    coveLightBar.position.set(0.35, 0.89, 1.2);
    pavilionGroup.add(coveLightBar);

    // 8. Upper Penthouse / Mezzanine Suite Volume (Morphs smoothly on mode toggle!)
    const upperGroup = new THREE.Group();
    upperGroup.position.set(-0.35, 1.56, -0.35);
    pavilionGroup.add(upperGroup);

    const upperMass = new THREE.Mesh(regGeo(new RoundedBoxGeometry(3.45, 0.98, 2.35, 3, 0.04)), obsidianSlateMat);
    upperMass.castShadow = true;
    upperGroup.add(upperMass);

    const upperInteriorPanel = new THREE.Mesh(regGeo(new RoundedBoxGeometry(2.42, 0.6, 0.05, 1, 0.01)), oiledOakMat);
    upperInteriorPanel.position.set(-0.18, 0.0, 1.11);
    upperGroup.add(upperInteriorPanel);

    const upperWarmGlow = new THREE.Mesh(regGeo(new RoundedBoxGeometry(2.26, 0.05, 0.04, 1, 0.01)), warmCoveEmissive);
    upperWarmGlow.position.set(-0.18, 0.27, 1.14);
    upperGroup.add(upperWarmGlow);

    const upperWindow = new THREE.Mesh(regGeo(new RoundedBoxGeometry(2.55, 0.68, 0.04, 1, 0.01)), curtainGlassMat);
    upperWindow.position.set(-0.18, 0.0, 1.19);
    upperGroup.add(upperWindow);

    [-1.02, -0.18, 0.66].forEach((mx) => {
      const um = new THREE.Mesh(regGeo(new RoundedBoxGeometry(0.03, 0.68, 0.05, 1, 0.008)), brushedBronzeMat);
      um.position.set(mx, 0.0, 1.2);
      upperGroup.add(um);
    });

    // Frosted Glass Balcony Balustrade outside Mezzanine
    const balustrade = new THREE.Mesh(regGeo(new RoundedBoxGeometry(3.35, 0.32, 0.03, 1, 0.008)), curtainGlassMat);
    balustrade.position.set(-0.05, -0.32, 1.56);
    upperGroup.add(balustrade);

    const upperRoof = new THREE.Mesh(regGeo(new RoundedBoxGeometry(3.95, 0.11, 2.75, 3, 0.025)), deepCharcoalMat);
    upperRoof.position.set(-0.05, 0.55, 0.05);
    upperRoof.castShadow = true;
    upperGroup.add(upperRoof);

    const upperSoffit = new THREE.Mesh(regGeo(new RoundedBoxGeometry(3.75, 0.035, 2.55, 2, 0.01)), oiledOakMat);
    upperSoffit.position.set(-0.05, 0.48, 0.05);
    upperGroup.add(upperSoffit);

    // 9. Sculptural Olive / Ficus Courtyard Planters (organic soft canopies, NO cone pines!)
    const addSculptedPlanter = (x: number, y: number, z: number, scale = 1) => {
      const pot = new THREE.Mesh(
        regGeo(new RoundedBoxGeometry(0.68 * scale, 0.24 * scale, 0.68 * scale, 2, 0.03)),
        deepCharcoalMat,
      );
      pot.position.set(x, y, z);
      const stem = new THREE.Mesh(
        regGeo(new THREE.CylinderGeometry(0.03 * scale, 0.045 * scale, 0.55 * scale, 8)),
        oiledOakMat,
      );
      stem.position.set(x, y + 0.34 * scale, z);

      const canopyA = new THREE.Mesh(regGeo(new THREE.IcosahedronGeometry(0.32 * scale, 2)), botanicalDarkMat);
      canopyA.position.set(x, y + 0.66 * scale, z);
      canopyA.scale.set(1.15, 0.88, 1.1);
      canopyA.castShadow = true;

      const canopyB = new THREE.Mesh(regGeo(new THREE.IcosahedronGeometry(0.24 * scale, 2)), botanicalSageMat);
      canopyB.position.set(x + 0.16 * scale, y + 0.78 * scale, z - 0.1 * scale);
      canopyB.scale.set(1.1, 0.85, 1.05);
      canopyB.castShadow = true;

      pavilionGroup.add(pot, stem, canopyA, canopyB);
    };

    addSculptedPlanter(-3.12, -0.52, 1.65, 1.0);
    addSculptedPlanter(-2.78, -0.54, 1.98, 0.68);
    addSculptedPlanter(3.05, -0.52, -1.55, 0.92);

    // Pointer Interaction (smooth damped orbital exploration + gentle hover tilt)
    let pointerDown = false;
    let lastX = 0;
    let lastY = 0;

    const onPointerDown = (e: PointerEvent) => {
      pointerDown = true;
      lastX = e.clientX;
      lastY = e.clientY;
      setIsGrabbing(true);
      renderer.domElement.setPointerCapture?.(e.pointerId);
    };

    const onPointerMove = (e: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0 && !pointerDown) {
        hoverOffsetRef.current.x = ((e.clientX - rect.left) / rect.width - 0.5) * 0.08;
        hoverOffsetRef.current.y = ((e.clientY - rect.top) / rect.height - 0.5) * 0.04;
      }
      if (!pointerDown) return;
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      lastX = e.clientX;
      lastY = e.clientY;
      targetRotationRef.current.azimuth -= dx * 0.0075;
      targetRotationRef.current.polar = Math.max(
        0.18,
        Math.min(1.18, targetRotationRef.current.polar + dy * 0.0045),
      );
    };

    const onPointerUp = (e: PointerEvent) => {
      pointerDown = false;
      setIsGrabbing(false);
      renderer.domElement.releasePointerCapture?.(e.pointerId);
    };

    const onPointerLeave = () => {
      hoverOffsetRef.current = { x: 0, y: 0 };
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerleave', onPointerLeave);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);

    const resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.max(entry.contentRect.width, 280);
        const h = Math.max(entry.contentRect.height, 240);
        aspectRef.current = w / h;
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
        renderer.render(scene, camera);
      }
    });
    resizeObserver.observe(container);

    let isVisible = true;
    let rafId = 0;
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const animate = () => {
      if (!isVisible) return;
      rafId = requestAnimationFrame(animate);

      // Living-mode smooth structural adaptation
      const m = modeRef.current;
      const targetUpperScale = m === 'family_stays' ? 1.14 : m === 'entire_flats' ? 0.88 : 1.0;
      const targetUpperY = m === 'entire_flats' ? 1.66 : 1.56;
      const targetRightX = m === 'flatmates' ? 2.1 : m === 'family_stays' ? 1.68 : 2.26;
      const targetRightScaleZ = m === 'family_stays' ? 1.12 : 1.0;

      upperGroup.scale.x += (targetUpperScale - upperGroup.scale.x) * 0.075;
      upperGroup.position.y += (targetUpperY - upperGroup.position.y) * 0.075;
      rightWingGroup.position.x += (targetRightX - rightWingGroup.position.x) * 0.075;
      rightWingGroup.scale.z += (targetRightScaleZ - rightWingGroup.scale.z) * 0.075;

      // Subtle museum idle orbit when not interacting
      if (!pointerDown && !reducedMotion) {
        targetRotationRef.current.azimuth += 0.0014;
      }

      const cur = currentRotationRef.current;
      const tgt = targetRotationRef.current;
      const hx = reducedMotion ? 0 : hoverOffsetRef.current.x;
      const hy = reducedMotion ? 0 : hoverOffsetRef.current.y;
      const aspectFit = aspectRef.current < 1.38 ? Math.min(1.52, 1.38 / Math.max(aspectRef.current, 0.72)) : 1.0;
      const desiredDist = tgt.dist * aspectFit;

      cur.azimuth += (tgt.azimuth + hx - cur.azimuth) * 0.08;
      cur.polar += (Math.max(0.16, Math.min(1.18, tgt.polar + hy)) - cur.polar) * 0.08;
      cur.dist += (desiredDist - cur.dist) * 0.08;

      camera.position.x = cur.dist * Math.sin(cur.azimuth) * Math.cos(cur.polar);
      camera.position.y = cur.dist * Math.sin(cur.polar) + 0.35;
      camera.position.z = cur.dist * Math.cos(cur.azimuth) * Math.cos(cur.polar);
      camera.lookAt(0, 0.18, 0);

      renderer.render(scene, camera);
    };

    const visibilityObserver = new IntersectionObserver(
      (entries) => {
        const intersecting = entries[0]?.isIntersecting ?? true;
        if (intersecting && !isVisible) {
          isVisible = true;
          animate();
        } else if (!intersecting && isVisible) {
          isVisible = false;
          cancelAnimationFrame(rafId);
        }
      },
      { threshold: 0.05 },
    );
    visibilityObserver.observe(container);

    animate();

    return () => {
      isVisible = false;
      cancelAnimationFrame(rafId);
      visibilityObserver.disconnect();
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerleave', onPointerLeave);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      textures.forEach((t) => t.dispose());
      envRT?.dispose();
      pmrem?.dispose();
      renderer.dispose();
    };
  }, [onWebGLUnavailable]);

  return (
    <div
      ref={containerRef}
      className={`w-full h-full min-h-[300px] sm:min-h-[380px] lg:min-h-[440px] ${
        isGrabbing ? 'cursor-grabbing' : 'cursor-grab'
      }`}
      aria-label="Interactive 3D architectural living pavilion"
    />
  );
};

export default SpatialLivingCanvas3D;
