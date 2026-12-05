import * as THREE from 'three';
import { STUDIO_MATERIALS } from '../data/studioTemplates';
import { StudioComponent, StudioMaterialId, StudioShapeId } from '../types';

export function buildProceduralMaterial(
  matId: StudioMaterialId,
  hexColor: string,
  isSoftwareGl: boolean
): THREE.Material {
  const preset = STUDIO_MATERIALS.find((m) => m.id === matId) || STUDIO_MATERIALS[0];
  const color = new THREE.Color(hexColor || preset.defaultHex);

  if (matId === 'glass') {
    return new THREE.MeshPhysicalMaterial({
      color,
      roughness: preset.roughness,
      metalness: preset.metalness,
      clearcoat: 1.0,
      transmission: isSoftwareGl ? 0 : 0.78,
      transparent: true,
      opacity: isSoftwareGl ? 0.45 : 0.92,
      ior: 1.52,
      thickness: 0.4,
    });
  }

  return new THREE.MeshPhysicalMaterial({
    color,
    roughness: preset.roughness,
    metalness: preset.metalness,
    clearcoat: preset.clearcoat ?? 0.15,
    clearcoatRoughness: 0.25,
    anisotropy: matId === 'titanium' || matId === 'brushed_alu' ? 0.65 : 0,
  });
}

export function buildShapeGroup(shape: StudioShapeId, material: THREE.Material): THREE.Group {
  const group = new THREE.Group();

  if (shape === 'fuselage') {
    // Sleek supersonic fuselage: nose cone + main chined body + aft nozzle shroud
    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.28, 1.35, 24), material);
    nose.rotation.x = -Math.PI / 2;
    nose.position.z = -1.72;
    nose.scale.set(1.05, 1, 0.72);

    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 2.2, 24), material);
    body.rotation.x = Math.PI / 2;
    body.position.z = 0.02;
    body.scale.set(1.22, 1, 0.72);

    const aft = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.28, 0.85, 24), material);
    aft.rotation.x = Math.PI / 2;
    aft.position.z = 1.5;
    aft.scale.set(1.15, 1, 0.76);

    group.add(nose, body, aft);
  } else if (shape === 'wing') {
    // Extruded swept delta wing pair
    const wingShape = new THREE.Shape();
    wingShape.moveTo(0, -0.75);
    wingShape.lineTo(1.75, 0.52);
    wingShape.lineTo(1.75, 0.84);
    wingShape.lineTo(0, 0.72);
    wingShape.lineTo(-1.75, 0.84);
    wingShape.lineTo(-1.75, 0.52);
    wingShape.closePath();

    const geo = new THREE.ExtrudeGeometry(wingShape, {
      depth: 0.06,
      bevelEnabled: true,
      bevelThickness: 0.015,
      bevelSize: 0.015,
      bevelSegments: 2,
    });
    geo.rotateX(Math.PI / 2);
    geo.translate(0, 0.03, 0);
    const mesh = new THREE.Mesh(geo, material);
    group.add(mesh);
  } else if (shape === 'tailfin') {
    const finShape = new THREE.Shape();
    finShape.moveTo(0, 0);
    finShape.lineTo(0.85, 0);
    finShape.lineTo(1.05, 0.95);
    finShape.lineTo(0.65, 0.95);
    finShape.closePath();

    const geo = new THREE.ExtrudeGeometry(finShape, {
      depth: 0.05,
      bevelEnabled: true,
      bevelThickness: 0.012,
      bevelSize: 0.012,
      bevelSegments: 2,
    });
    geo.rotateY(-Math.PI / 2);
    geo.translate(0.025, -0.35, -0.45);
    group.add(new THREE.Mesh(geo, material));
  } else if (shape === 'turbine') {
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.34, 24), material);
    group.add(hub);
    const bladeGeo = new THREE.BoxGeometry(0.32, 0.04, 0.14);
    for (let i = 0; i < 12; i++) {
      const blade = new THREE.Mesh(bladeGeo, material);
      const ang = (i / 12) * Math.PI * 2;
      blade.position.set(Math.cos(ang) * 0.28, 0, Math.sin(ang) * 0.28);
      blade.rotation.y = -ang;
      blade.rotation.x = 0.45;
      group.add(blade);
    }
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.035, 10, 36), material);
    ring.rotation.x = Math.PI / 2;
    group.add(ring);
  } else if (shape === 'gear') {
    const disk = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.14, 24), material);
    group.add(disk);
    const toothGeo = new THREE.BoxGeometry(0.08, 0.14, 0.1);
    for (let i = 0; i < 14; i++) {
      const tooth = new THREE.Mesh(toothGeo, material);
      const ang = (i / 14) * Math.PI * 2;
      tooth.position.set(Math.cos(ang) * 0.39, 0, Math.sin(ang) * 0.39);
      tooth.rotation.y = -ang;
      group.add(tooth);
    }
  } else if (shape === 'housing') {
    // 240-degree cutaway cylinder shroud
    const shroud = new THREE.Mesh(
      new THREE.CylinderGeometry(0.55, 0.55, 1.5, 32, 1, true, 0.4, Math.PI * 1.45),
      material
    );
    shroud.rotation.x = Math.PI / 2;
    if (material instanceof THREE.MeshPhysicalMaterial) {
      material.side = THREE.DoubleSide;
    }
    const flangeFront = new THREE.Mesh(
      new THREE.TorusGeometry(0.55, 0.04, 10, 32, Math.PI * 1.45),
      material
    );
    flangeFront.position.z = -0.75;
    flangeFront.rotation.z = -Math.PI * 0.5 + 0.4;
    const flangeBack = flangeFront.clone();
    flangeBack.position.z = 0.75;
    group.add(shroud, flangeFront, flangeBack);
  } else if (shape === 'cylinder') {
    group.add(new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 1, 28), material));
  } else if (shape === 'box') {
    group.add(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), material));
  } else if (shape === 'cone') {
    group.add(new THREE.Mesh(new THREE.ConeGeometry(0.5, 1, 28), material));
  } else if (shape === 'torus') {
    group.add(new THREE.Mesh(new THREE.TorusGeometry(0.85, 0.08, 16, 64), material));
  } else if (shape === 'sphere') {
    group.add(new THREE.Mesh(new THREE.SphereGeometry(0.5, 28, 28), material));
  } else if (shape === 'capsule') {
    group.add(new THREE.Mesh(new THREE.CapsuleGeometry(0.42, 0.85, 12, 24), material));
  }

  group.traverse((child) => {
    if ((child as THREE.Mesh).isMesh) {
      child.castShadow = true;
      child.receiveShadow = true;
    }
  });

  return group;
}

export function createComponentMesh(comp: StudioComponent, isSoftwareGl: boolean): THREE.Group {
  const mat = buildProceduralMaterial(comp.material, comp.color, isSoftwareGl);
  const group = buildShapeGroup(comp.shape, mat);
  group.name = comp.id;
  group.userData.componentId = comp.id;
  group.traverse((c) => {
    c.userData.componentId = comp.id;
  });
  group.position.set(...comp.position);
  group.rotation.set(...comp.rotation);
  group.scale.set(...comp.scale);
  group.visible = comp.visible;
  return group;
}
