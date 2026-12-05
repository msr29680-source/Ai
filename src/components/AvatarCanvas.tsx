import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

interface AvatarCanvasProps {
  amplitudeRef: React.MutableRefObject<number>;
  emotion: string;
  avatarTheme: string;
  avatarOutfit: string;
  avatarBackground: string;
  isSpeaking: boolean;
}

const THEME_PALETTE: Record<string, { rim: number; accent: number; glow: number }> = {
  'Obsidian Violet': { rim: 0x8b5cf6, accent: 0x60a5fa, glow: 0x4c1d95 },
  'Sapphire Studio': { rim: 0x3b82f6, accent: 0x38bdf8, glow: 0x1e3a8a },
  'Warm Amber': { rim: 0xf59e0b, accent: 0xfbbf24, glow: 0x78350f },
};

const OUTFIT_COLORS: Record<string, { jacket: number; inner: number; trim: number }> = {
  'Tailored Blazer': { jacket: 0x162238, inner: 0x2c3347, trim: 0x8b5cf6 },
  'Flight Jacket': { jacket: 0x1f2937, inner: 0x0f172a, trim: 0x3b82f6 },
  'Lab Coat': { jacket: 0xdbe4f0, inner: 0x1e293b, trim: 0x06b6d4 },
};

const BG_COLORS: Record<string, number> = {
  'Deep Observatory': 0x060913,
  'Aerospace Hangar': 0x091120,
  'Neural Studio': 0x0d091a,
};

export function AvatarCanvas({
  amplitudeRef,
  emotion,
  avatarTheme,
  avatarOutfit,
  avatarBackground,
  isSpeaking,
}: AvatarCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const propsRef = useRef({ emotion, avatarTheme, avatarOutfit, avatarBackground, isSpeaking });

  useEffect(() => {
    propsRef.current = { emotion, avatarTheme, avatarOutfit, avatarBackground, isSpeaking };
  }, [emotion, avatarTheme, avatarOutfit, avatarBackground, isSpeaking]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const isSoftwareGl = (() => {
      const gl = document.createElement('canvas').getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    const width = container.clientWidth || 800;
    const height = container.clientHeight || 540;

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const bgHex = BG_COLORS[propsRef.current.avatarBackground] ?? 0x060913;
    scene.background = new THREE.Color(bgHex);
    scene.fog = new THREE.FogExp2(bgHex, 0.08);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(34, width / height, 0.1, 40);
    camera.position.set(0, 0.22, 2.35);
    camera.lookAt(0, 0.14, 0);

    // Three-point studio rig
    const hemi = new THREE.HemisphereLight(0xc7d2fe, 0x0f172a, 0.85);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff1e6, 2.1);
    keyLight.position.set(1.8, 2.2, 2.6);
    keyLight.castShadow = !isSoftwareGl;
    scene.add(keyLight);

    const themeColors = THEME_PALETTE[propsRef.current.avatarTheme] ?? THEME_PALETTE['Obsidian Violet'];
    const rimLight = new THREE.DirectionalLight(themeColors.rim, 1.9);
    rimLight.position.set(-2.2, 1.5, -1.8);
    scene.add(rimLight);

    const fillLight = new THREE.PointLight(themeColors.accent, 1.2, 8);
    fillLight.position.set(1.4, -0.4, 1.8);
    scene.add(fillLight);

    // Subtle holographic horizon rings behind NOVA
    const haloGroup = new THREE.Group();
    haloGroup.position.set(0, 0.2, -1.2);
    const ringMat = new THREE.MeshBasicMaterial({
      color: themeColors.accent,
      transparent: true,
      opacity: 0.18,
      wireframe: false,
    });
    const haloRing1 = new THREE.Mesh(new THREE.TorusGeometry(1.15, 0.008, 12, 96), ringMat);
    const haloRing2 = new THREE.Mesh(new THREE.TorusGeometry(0.86, 0.006, 12, 96), ringMat.clone());
    (haloRing2.material as THREE.MeshBasicMaterial).color.setHex(themeColors.rim);
    haloGroup.add(haloRing1, haloRing2);
    scene.add(haloGroup);

    // --- Sculpted Adult Female Virtual AI Avatar ---
    const avatarRoot = new THREE.Group();
    scene.add(avatarRoot);

    const skinMat = new THREE.MeshPhysicalMaterial({
      color: 0xd9a78b,
      roughness: 0.46,
      metalness: 0.02,
      clearcoat: 0.14,
      clearcoatRoughness: 0.55,
      sheen: 0.35,
      sheenRoughness: 0.6,
      sheenColor: new THREE.Color(0xffd6c2),
    });

    const hairMat = new THREE.MeshPhysicalMaterial({
      color: 0x13141c,
      roughness: 0.36,
      metalness: 0.12,
      anisotropy: 0.65,
      clearcoat: 0.25,
      clearcoatRoughness: 0.4,
    });

    const outfitColors = OUTFIT_COLORS[propsRef.current.avatarOutfit] ?? OUTFIT_COLORS['Tailored Blazer'];
    const jacketMat = new THREE.MeshStandardMaterial({
      color: outfitColors.jacket,
      roughness: 0.62,
      metalness: 0.08,
    });
    const innerMat = new THREE.MeshStandardMaterial({
      color: outfitColors.inner,
      roughness: 0.78,
      metalness: 0.04,
    });
    const trimMat = new THREE.MeshStandardMaterial({
      color: outfitColors.trim,
      roughness: 0.28,
      metalness: 0.72,
      emissive: outfitColors.trim,
      emissiveIntensity: 0.25,
    });

    // Torso & Shoulders
    const torsoGroup = new THREE.Group();
    torsoGroup.position.set(0, -0.58, 0);
    avatarRoot.add(torsoGroup);

    const chest = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.24, 0.62, 32), innerMat);
    chest.scale.set(1.25, 1, 0.72);
    torsoGroup.add(chest);

    const leftShoulder = new THREE.Mesh(new THREE.SphereGeometry(0.16, 24, 24), jacketMat);
    leftShoulder.position.set(-0.34, 0.2, -0.01);
    leftShoulder.scale.set(1.15, 0.88, 0.9);
    const rightShoulder = leftShoulder.clone();
    rightShoulder.position.x = 0.34;

    const leftLapel = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.48, 0.06), jacketMat);
    leftLapel.position.set(-0.15, 0.06, 0.17);
    leftLapel.rotation.z = -0.18;
    leftLapel.rotation.y = 0.22;
    const rightLapel = leftLapel.clone();
    rightLapel.position.x = 0.15;
    rightLapel.rotation.z = 0.18;
    rightLapel.rotation.y = -0.22;

    const collarAccent = new THREE.Mesh(new THREE.TorusGeometry(0.155, 0.012, 12, 48, Math.PI * 1.15), trimMat);
    collarAccent.position.set(0, 0.29, 0.02);
    collarAccent.rotation.x = Math.PI * 0.46;
    collarAccent.rotation.z = -Math.PI * 0.08;

    torsoGroup.add(leftShoulder, rightShoulder, leftLapel, rightLapel, collarAccent);

    // Neck
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.105, 0.26, 28), skinMat);
    neck.position.set(0, -0.2, 0.01);
    avatarRoot.add(neck);

    // Head Pivot
    const headGroup = new THREE.Group();
    headGroup.position.set(0, 0.18, 0.02);
    avatarRoot.add(headGroup);

    // Cranium + Cheek / Chin contour
    const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.245, 36, 36), skinMat);
    cranium.scale.set(0.88, 1.06, 0.96);
    cranium.position.set(0, 0.06, 0);
    headGroup.add(cranium);

    const jawBase = new THREE.Mesh(new THREE.SphereGeometry(0.165, 32, 24), skinMat);
    jawBase.scale.set(0.86, 0.95, 0.88);
    jawBase.position.set(0, -0.07, 0.045);
    headGroup.add(jawBase);

    // Nose
    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.026, 0.085, 16), skinMat);
    nose.position.set(0, 0.02, 0.235);
    nose.rotation.x = 0.35;
    headGroup.add(nose);

    // Eyes (Left & Right) with Sclera, Iris, Pupil, and Eyelids for blinking
    const scleraMat = new THREE.MeshPhysicalMaterial({
      color: 0xf8fafc,
      roughness: 0.12,
      clearcoat: 1.0,
    });
    const irisMat = new THREE.MeshStandardMaterial({
      color: 0x3b2618,
      roughness: 0.25,
      metalness: 0.1,
    });
    const pupilMat = new THREE.MeshBasicMaterial({ color: 0x050508 });

    const createEye = (side: -1 | 1) => {
      const eyeSocket = new THREE.Group();
      eyeSocket.position.set(side * 0.078, 0.065, 0.195);

      const eyeball = new THREE.Group();
      const sclera = new THREE.Mesh(new THREE.SphereGeometry(0.032, 24, 24), scleraMat);
      const iris = new THREE.Mesh(new THREE.SphereGeometry(0.018, 20, 20), irisMat);
      iris.position.set(0, 0, 0.021);
      iris.scale.set(1, 1, 0.4);
      const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.009, 16, 16), pupilMat);
      pupil.position.set(0, 0, 0.027);
      pupil.scale.set(1, 1, 0.3);
      eyeball.add(sclera, iris, pupil);

      const upperLid = new THREE.Mesh(
        new THREE.SphereGeometry(0.035, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.52),
        skinMat
      );
      upperLid.rotation.x = -0.55;

      const brow = new THREE.Mesh(new THREE.CapsuleGeometry(0.007, 0.056, 6, 12), hairMat);
      brow.rotation.z = Math.PI / 2 - side * 0.09;
      brow.position.set(0, 0.052, 0.025);

      eyeSocket.add(eyeball, upperLid, brow);
      return { eyeSocket, eyeball, upperLid, brow };
    };

    const leftEye = createEye(-1);
    const rightEye = createEye(1);
    headGroup.add(leftEye.eyeSocket, rightEye.eyeSocket);

    // Articulated Lips & Mouth for natural speech sync
    const lipMat = new THREE.MeshPhysicalMaterial({
      color: 0xb96868,
      roughness: 0.35,
      clearcoat: 0.35,
    });
    const mouthCavMat = new THREE.MeshBasicMaterial({ color: 0x260f14 });

    const mouthGroup = new THREE.Group();
    mouthGroup.position.set(0, -0.078, 0.205);
    headGroup.add(mouthGroup);

    const mouthInner = new THREE.Mesh(new THREE.SphereGeometry(0.036, 16, 12), mouthCavMat);
    mouthInner.scale.set(1.25, 0.25, 0.5);
    mouthInner.position.set(0, 0, -0.008);

    const upperLip = new THREE.Mesh(new THREE.CapsuleGeometry(0.01, 0.048, 8, 12), lipMat);
    upperLip.rotation.z = Math.PI / 2;
    upperLip.position.set(0, 0.011, 0.004);

    const lowerLip = new THREE.Mesh(new THREE.CapsuleGeometry(0.011, 0.044, 8, 12), lipMat);
    lowerLip.rotation.z = Math.PI / 2;
    lowerLip.position.set(0, -0.012, 0.002);

    mouthGroup.add(mouthInner, upperLip, lowerLip);

    // Sculpted Hair (Crown + Flowing Side Waves)
    const hairCrown = new THREE.Mesh(
      new THREE.SphereGeometry(0.262, 32, 32, 0, Math.PI * 2, 0, Math.PI * 0.62),
      hairMat
    );
    hairCrown.scale.set(0.92, 1.06, 1.02);
    hairCrown.position.set(0, 0.08, -0.015);
    hairCrown.rotation.x = -0.22;
    headGroup.add(hairCrown);

    const hairBack = new THREE.Mesh(new THREE.CapsuleGeometry(0.19, 0.28, 12, 24), hairMat);
    hairBack.position.set(0, -0.04, -0.14);
    hairBack.scale.set(1.18, 1, 0.72);
    headGroup.add(hairBack);

    const leftHairLock = new THREE.Mesh(new THREE.CapsuleGeometry(0.068, 0.26, 10, 18), hairMat);
    leftHairLock.position.set(-0.21, -0.02, -0.01);
    leftHairLock.rotation.z = 0.16;
    const rightHairLock = leftHairLock.clone();
    rightHairLock.position.x = 0.21;
    rightHairLock.rotation.z = -0.16;
    headGroup.add(leftHairLock, rightHairLock);

    // Subtle Ear Accent (AI holographic earpiece indicator)
    const earPiece = new THREE.Mesh(new THREE.TorusGeometry(0.024, 0.005, 8, 24), trimMat);
    earPiece.position.set(0.215, 0.03, 0.02);
    earPiece.rotation.y = Math.PI / 2;
    headGroup.add(earPiece);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Animation State (zero allocations inside tick)
    const clock = new THREE.Clock();
    let frameId = 0;
    let blinkTimer = 2.8;
    let blinkPhase = 0;
    let gazeTimer = 2.0;
    let targetGazeX = 0;
    let targetGazeY = 0;
    let gazeX = 0;
    let gazeY = 0;
    let mouthOpen = 0;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    const tick = () => {
      const dt = Math.min(clock.getDelta(), 0.1);
      const elapsed = clock.getElapsedTime();
      const { emotion: curEmotion, avatarTheme: curTheme, avatarOutfit: curOutfit, avatarBackground: curBg, isSpeaking: speaking } =
        propsRef.current;

      // Sync theme / outfit / bg colors smoothly if changed
      const tPal = THEME_PALETTE[curTheme] ?? THEME_PALETTE['Obsidian Violet'];
      rimLight.color.setHex(tPal.rim);
      fillLight.color.setHex(tPal.accent);
      const oCol = OUTFIT_COLORS[curOutfit] ?? OUTFIT_COLORS['Tailored Blazer'];
      jacketMat.color.setHex(oCol.jacket);
      innerMat.color.setHex(oCol.inner);
      trimMat.color.setHex(oCol.trim);
      trimMat.emissive.setHex(oCol.trim);
      const nextBg = BG_COLORS[curBg] ?? 0x060913;
      if ((scene.background as THREE.Color).getHex() !== nextBg) {
        (scene.background as THREE.Color).setHex(nextBg);
        if (scene.fog) scene.fog.color.setHex(nextBg);
      }

      // Natural breathing & head gestures
      const breath = Math.sin(elapsed * 1.45) * 0.008;
      torsoGroup.position.y = -0.58 + breath;
      const speakBoost = speaking ? 1.5 : 1.0;
      const targetHeadRotY = Math.sin(elapsed * 0.55) * 0.05 * speakBoost + gazeX * 0.25;
      const targetHeadRotX =
        Math.sin(elapsed * 0.9) * 0.025 +
        (curEmotion === 'curious' ? -0.05 : curEmotion === 'happy' || curEmotion === 'warm' ? 0.02 : 0);
      const targetHeadRotZ =
        Math.sin(elapsed * 0.42) * 0.02 + (curEmotion === 'curious' ? 0.06 : curEmotion === 'affectionate' ? -0.05 : 0);

      headGroup.rotation.y = THREE.MathUtils.damp(headGroup.rotation.y, targetHeadRotY, 4.5, dt);
      headGroup.rotation.x = THREE.MathUtils.damp(headGroup.rotation.x, targetHeadRotX, 4.5, dt);
      headGroup.rotation.z = THREE.MathUtils.damp(headGroup.rotation.z, targetHeadRotZ, 4.5, dt);

      // Blinking every 3–5 seconds
      blinkTimer -= dt;
      if (blinkTimer <= 0 && blinkPhase === 0) {
        blinkPhase = 0.001;
      }
      let lidAngle = -0.55;
      if (blinkPhase > 0) {
        blinkPhase += dt * 7.5;
        const closeFactor = Math.sin(Math.min(blinkPhase, Math.PI));
        lidAngle = THREE.MathUtils.lerp(-0.55, 0.42, closeFactor);
        if (blinkPhase >= Math.PI) {
          blinkPhase = 0;
          blinkTimer = 2.8 + Math.random() * 2.2;
        }
      }
      leftEye.upperLid.rotation.x = lidAngle;
      rightEye.upperLid.rotation.x = lidAngle;

      // Saccadic eye movement
      gazeTimer -= dt;
      if (gazeTimer <= 0) {
        targetGazeX = (Math.random() - 0.5) * 0.16;
        targetGazeY = (Math.random() - 0.5) * 0.08;
        gazeTimer = 1.6 + Math.random() * 2.4;
      }
      gazeX = THREE.MathUtils.damp(gazeX, targetGazeX, 8, dt);
      gazeY = THREE.MathUtils.damp(gazeY, targetGazeY, 8, dt);
      leftEye.eyeball.rotation.y = gazeX;
      leftEye.eyeball.rotation.x = gazeY;
      rightEye.eyeball.rotation.y = gazeX;
      rightEye.eyeball.rotation.x = gazeY;

      // Eyebrow expression
      const browLift = curEmotion === 'curious' || curEmotion === 'happy' ? 0.008 : curEmotion === 'analytical' ? -0.004 : 0.002;
      leftEye.brow.position.y = THREE.MathUtils.damp(leftEye.brow.position.y, 0.052 + browLift, 6, dt);
      rightEye.brow.position.y = THREE.MathUtils.damp(rightEye.brow.position.y, 0.052 + browLift, 6, dt);

      // Lip sync from real-time audio amplitude
      const amp = Math.max(0, Math.min(1, amplitudeRef.current));
      mouthOpen = THREE.MathUtils.damp(mouthOpen, amp, 18, dt);
      lowerLip.position.y = -0.012 - mouthOpen * 0.024;
      upperLip.position.y = 0.011 + mouthOpen * 0.006;
      mouthInner.scale.y = 0.22 + mouthOpen * 1.15;
      jawBase.position.y = -0.07 - mouthOpen * 0.012;

      // Gentle halo rotation
      haloRing1.rotation.z = elapsed * 0.08;
      haloRing2.rotation.z = -elapsed * 0.11;

      renderer.render(scene, camera);
      if (isSoftwareGl) afterDraw(tick);
      else frameId = requestAnimationFrame(tick);
    };

    tick();

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth || 800;
      const h = container.clientHeight || 540;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    return () => {
      window.removeEventListener('resize', onResize);
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      envTex.dispose();
      renderer.dispose();
    };
  }, [amplitudeRef]);

  return <div ref={containerRef} className="w-full h-full relative select-none" />;
}
