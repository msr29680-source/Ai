import React, { useEffect, useImperativeHandle, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { TransformControls } from 'three/addons/controls/TransformControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { OBJExporter } from 'three/addons/exporters/OBJExporter.js';
import { STLExporter } from 'three/addons/exporters/STLExporter.js';
import { createComponentMesh } from '../lib/studioGeometry';
import { StudioComponent } from '../types';

export type CameraPreset = 'perspective' | 'front' | 'side' | 'top';
export type GizmoMode = 'translate' | 'rotate' | 'scale';

export interface StudioViewportHandle {
  exportGLB: (filename: string) => void;
  exportGLTF: (filename: string) => void;
  exportOBJ: (filename: string) => void;
  exportSTL: (filename: string) => void;
  exportPNG: (filename: string) => void;
}

interface StudioViewportProps {
  components: StudioComponent[];
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  onTransformChange: (
    id: string,
    patch: { position: [number, number, number]; rotation: [number, number, number]; scale: [number, number, number] }
  ) => void;
  cameraPreset: CameraPreset;
  cameraPresetVersion: number;
  gizmoMode: GizmoMode;
  explodeFactor: number;
  onDropPart: (partId: string) => void;
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const StudioViewport = React.forwardRef<StudioViewportHandle, StudioViewportProps>(
  (
    {
      components,
      selectedId,
      onSelect,
      onTransformChange,
      cameraPreset,
      cameraPresetVersion,
      gizmoMode,
      explodeFactor,
      onDropPart,
    },
    ref
  ) => {
    const mountRef = useRef<HTMLDivElement | null>(null);
    const sceneRef = useRef<THREE.Scene | null>(null);
    const modelGroupRef = useRef<THREE.Group | null>(null);
    const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
    const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
    const orbitRef = useRef<OrbitControls | null>(null);
    const transformRef = useRef<TransformControls | null>(null);
    const isSoftwareGlRef = useRef(false);
    const requestRenderRef = useRef<() => void>(() => {});
    const cameraTargetPosRef = useRef<THREE.Vector3 | null>(null);

    const onSelectRef = useRef(onSelect);
    const onTransformRef = useRef(onTransformChange);
    const componentsRef = useRef(components);
    const explodeRef = useRef(explodeFactor);

    useEffect(() => {
      onSelectRef.current = onSelect;
    }, [onSelect]);
    useEffect(() => {
      onTransformRef.current = onTransformChange;
    }, [onTransformChange]);
    useEffect(() => {
      componentsRef.current = components;
    }, [components]);
    useEffect(() => {
      explodeRef.current = explodeFactor;
    }, [explodeFactor]);

    useImperativeHandle(ref, () => ({
      exportGLB: (filename: string) => {
        const group = modelGroupRef.current;
        if (!group) return;
        const exporter = new GLTFExporter();
        exporter.parse(
          group,
          (result) => {
            if (result instanceof ArrayBuffer) {
              downloadBlob(new Blob([result], { type: 'model/gltf-binary' }), `${filename}.glb`);
            }
          },
          (err) => console.error('GLB export error:', err),
          { binary: true }
        );
      },
      exportGLTF: (filename: string) => {
        const group = modelGroupRef.current;
        if (!group) return;
        const exporter = new GLTFExporter();
        exporter.parse(
          group,
          (result) => {
            const text = JSON.stringify(result, null, 2);
            downloadBlob(new Blob([text], { type: 'model/gltf+json' }), `${filename}.gltf`);
          },
          (err) => console.error('glTF export error:', err),
          { binary: false }
        );
      },
      exportOBJ: (filename: string) => {
        const group = modelGroupRef.current;
        if (!group) return;
        const exporter = new OBJExporter();
        const objText = exporter.parse(group);
        downloadBlob(new Blob([objText], { type: 'text/plain' }), `${filename}.obj`);
      },
      exportSTL: (filename: string) => {
        const group = modelGroupRef.current;
        if (!group) return;
        const exporter = new STLExporter();
        const stlText = exporter.parse(group, { binary: false });
        downloadBlob(new Blob([stlText], { type: 'application/sla' }), `${filename}.stl`);
      },
      exportPNG: (filename: string) => {
        const renderer = rendererRef.current;
        const scene = sceneRef.current;
        const camera = cameraRef.current;
        if (!renderer || !scene || !camera) return;
        renderer.render(scene, camera);
        const dataUrl = renderer.domElement.toDataURL('image/png');
        const a = document.createElement('a');
        a.href = dataUrl;
        a.download = `${filename}.png`;
        a.click();
      },
    }));

    // Initialize Three.js WebGL Viewport once
    useEffect(() => {
      const container = mountRef.current;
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
      isSoftwareGlRef.current = isSoftwareGl;

      const width = container.clientWidth || 800;
      const height = container.clientHeight || 560;

      const renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
        preserveDrawingBuffer: true,
      });
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.1;
      renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
      renderer.setSize(width, height);
      renderer.shadowMap.enabled = !isSoftwareGl;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      rendererRef.current = renderer;

      container.innerHTML = '';
      container.appendChild(renderer.domElement);

      const scene = new THREE.Scene();
      scene.background = new THREE.Color(0x070b17);
      scene.fog = new THREE.FogExp2(0x070b17, 0.035);
      sceneRef.current = scene;

      const pmrem = new THREE.PMREMGenerator(renderer);
      const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
      scene.environment = envTex;
      pmrem.dispose();

      const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 120);
      camera.position.set(4.5, 3.0, 5.2);
      cameraRef.current = camera;

      // Studio lighting
      const hemi = new THREE.HemisphereLight(0xc7d2fe, 0x0f172a, 0.85);
      scene.add(hemi);

      const key = new THREE.DirectionalLight(0xfff4e6, 2.0);
      key.position.set(5, 8, 6);
      key.castShadow = !isSoftwareGl;
      key.shadow.bias = -0.0005;
      key.shadow.normalBias = 0.02;
      scene.add(key);

      const rim = new THREE.DirectionalLight(0x8b5cf6, 1.4);
      rim.position.set(-6, 4, -5);
      scene.add(rim);

      // CAD Ground Grid & Shadow Receiver
      const grid = new THREE.GridHelper(24, 24, 0x3b82f6, 0x1e293b);
      (grid.material as THREE.Material).transparent = true;
      (grid.material as THREE.Material).opacity = 0.45;
      scene.add(grid);

      const floor = new THREE.Mesh(
        new THREE.PlaneGeometry(24, 24),
        new THREE.ShadowMaterial({ opacity: 0.35 })
      );
      floor.rotation.x = -Math.PI / 2;
      floor.position.y = -0.01;
      floor.receiveShadow = true;
      scene.add(floor);

      const modelGroup = new THREE.Group();
      scene.add(modelGroup);
      modelGroupRef.current = modelGroup;

      const orbit = new OrbitControls(camera, renderer.domElement);
      orbit.enableDamping = !isSoftwareGl;
      orbit.dampingFactor = 0.08;
      orbit.target.set(0, 0.75, 0);
      orbit.minDistance = 1.5;
      orbit.maxDistance = 30;
      orbitRef.current = orbit;

      const transform = new TransformControls(camera, renderer.domElement);
      transform.setSize(0.75);
      scene.add(transform.getHelper());
      transformRef.current = transform;

      let frameId = 0;
      let renderBusy = false;
      let renderDirty = false;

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

      const requestRender = () => {
        if (renderBusy) {
          renderDirty = true;
          return;
        }
        renderBusy = true;
        frameId = requestAnimationFrame(() => {
          renderDirty = false;
          if (cameraTargetPosRef.current) {
            camera.position.lerp(cameraTargetPosRef.current, 0.18);
            if (camera.position.distanceTo(cameraTargetPosRef.current) < 0.03) {
              camera.position.copy(cameraTargetPosRef.current);
              cameraTargetPosRef.current = null;
            } else {
              renderDirty = true;
            }
          }
          orbit.update();
          renderer.render(scene, camera);
          const done = () => {
            renderBusy = false;
            if (renderDirty) requestRender();
          };
          if (isSoftwareGl) afterDraw(done);
          else done();
        });
      };
      requestRenderRef.current = requestRender;

      orbit.addEventListener('start', () => {
        cameraTargetPosRef.current = null;
      });
      orbit.addEventListener('change', requestRender);

      transform.addEventListener('dragging-changed', (event) => {
        orbit.enabled = !event.value;
        if (!event.value && transform.object) {
          const obj = transform.object;
          const id = obj.userData.componentId as string | undefined;
          if (id) {
            onTransformRef.current(id, {
              position: [
                Number(obj.position.x.toFixed(3)),
                Number(obj.position.y.toFixed(3)),
                Number(obj.position.z.toFixed(3)),
              ],
              rotation: [
                Number(obj.rotation.x.toFixed(3)),
                Number(obj.rotation.y.toFixed(3)),
                Number(obj.rotation.z.toFixed(3)),
              ],
              scale: [
                Number(obj.scale.x.toFixed(3)),
                Number(obj.scale.y.toFixed(3)),
                Number(obj.scale.z.toFixed(3)),
              ],
            });
          }
        }
      });
      transform.addEventListener('change', requestRender);

      // Raycasting click-to-select
      const raycaster = new THREE.Raycaster();
      const pointer = new THREE.Vector2();
      let downPos = { x: 0, y: 0 };

      const onPointerDown = (e: PointerEvent) => {
        downPos = { x: e.clientX, y: e.clientY };
      };

      const onPointerUp = (e: PointerEvent) => {
        const dist = Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y);
        if (dist > 5 || transform.dragging) return;
        const rect = renderer.domElement.getBoundingClientRect();
        pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
        raycaster.setFromCamera(pointer, camera);
        const hits = raycaster.intersectObjects(modelGroup.children, true);
        if (hits.length > 0) {
          const cid = hits[0].object.userData.componentId as string | undefined;
          if (cid) onSelectRef.current(cid);
        } else {
          onSelectRef.current(null);
        }
      };

      renderer.domElement.addEventListener('pointerdown', onPointerDown);
      renderer.domElement.addEventListener('pointerup', onPointerUp);

      const onResize = () => {
        if (!container) return;
        const w = container.clientWidth || 800;
        const h = container.clientHeight || 560;
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
        requestRender();
      };
      const resizeObserver = new ResizeObserver(onResize);
      resizeObserver.observe(container);

      requestRender();

      return () => {
        resizeObserver.disconnect();
        renderer.domElement.removeEventListener('pointerdown', onPointerDown);
        renderer.domElement.removeEventListener('pointerup', onPointerUp);
        cancelAnimationFrame(frameId);
        clearTimeout(frameId);
        transform.dispose();
        orbit.dispose();
        envTex.dispose();
        renderer.dispose();
      };
    }, []);

    // Rebuild meshes when components, selection, gizmoMode, or explodeFactor change
    useEffect(() => {
      const group = modelGroupRef.current;
      const transform = transformRef.current;
      if (!group || !transform) return;

      transform.detach();
      while (group.children.length > 0) {
        const child = group.children[0];
        group.remove(child);
      }

      // Compute centroid for radial exploded view
      const cx =
        components.length > 0
          ? components.reduce((sum, c) => sum + c.position[0], 0) / components.length
          : 0;
      const cy =
        components.length > 0
          ? components.reduce((sum, c) => sum + c.position[1], 0) / components.length
          : 0.7;
      const cz =
        components.length > 0
          ? components.reduce((sum, c) => sum + c.position[2], 0) / components.length
          : 0;

      let selectedMesh: THREE.Group | null = null;

      for (const comp of components) {
        const meshGroup = createComponentMesh(comp, isSoftwareGlRef.current);
        if (explodeFactor > 0) {
          const dx = comp.position[0] - cx;
          const dy = comp.position[1] - cy;
          const dz = comp.position[2] - cz;
          meshGroup.position.set(
            comp.position[0] + dx * explodeFactor * 1.4,
            comp.position[1] + dy * explodeFactor * 1.4 + explodeFactor * 0.25,
            comp.position[2] + dz * explodeFactor * 1.4
          );
        }
        group.add(meshGroup);
        if (comp.id === selectedId && comp.visible) {
          selectedMesh = meshGroup;
        }
      }

      if (selectedMesh && explodeFactor === 0) {
        transform.setMode(gizmoMode);
        transform.attach(selectedMesh);
      }

      requestRenderRef.current();
    }, [components, selectedId, gizmoMode, explodeFactor]);

    // Smooth camera preset transitions
    useEffect(() => {
      if (cameraPresetVersion === 0) return;
      const targetPos = new THREE.Vector3(4.5, 3.0, 5.2);
      if (cameraPreset === 'front') targetPos.set(0, 0.9, -6.2);
      else if (cameraPreset === 'side') targetPos.set(6.4, 0.95, 0);
      else if (cameraPreset === 'top') targetPos.set(0.01, 7.2, 0.01);
      cameraTargetPosRef.current = targetPos;
      if (orbitRef.current) orbitRef.current.target.set(0, 0.75, 0);
      requestRenderRef.current();
    }, [cameraPreset, cameraPresetVersion]);

    return (
      <div
        ref={mountRef}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          const partId = e.dataTransfer.getData('text/nova-part-id');
          if (partId) onDropPart(partId);
        }}
        className="w-full h-full relative bg-[#070b17] select-none"
      />
    );
  }
);
StudioViewport.displayName = 'StudioViewport';
