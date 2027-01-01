import * as THREE from "three";

/**
 * A stubby low-poly person, permanently saluting.
 *
 * Built with the origin between the boots (y = 0), {@link SALUTE_PROP_HEIGHT}
 * tall and facing down local -Z. The rocket projectile in `Effects` stands one
 * of these on top of the rocket stage, turned to face the shooter, so the
 * salute reads on camera while the prop sails downrange.
 *
 * Everything is primitives: no textures, no skinning, ~20 meshes. Geometries
 * and materials are shared between the pooled instances.
 */

export const SALUTE_PROP_HEIGHT = 0.86;

export interface SaluteProp {
  /** root of the figure: feet at y = 0, face pointing to -Z */
  group: THREE.Group;
  /** the saluting arm, pivoted at the shoulder, for a little idle motion */
  saluteArm: THREE.Group;
  /** head, for a subtle nod */
  head: THREE.Group;
  /**
   * Warm light bouncing off the uniform - the rocket flame under his boots
   * lighting him up. Materials are shared between pooled props, so this tints
   * every instance; only one projectile is ever visible at a time.
   */
  setGlow(intensity: number, color?: number): void;
}

/* -------------------------------------------------------------------- */
/* shared resources                                                      */
/* -------------------------------------------------------------------- */

const geometryCache = new Map<string, THREE.BufferGeometry>();

function capsuleGeometry(radius: number, length: number): THREE.BufferGeometry {
  const key = `cap|${radius}|${length}`;
  const hit = geometryCache.get(key);
  if (hit) return hit;
  const geo = new THREE.CapsuleGeometry(radius, Math.max(0.001, length - radius * 2), 4, 8);
  geometryCache.set(key, geo);
  return geo;
}

function boxGeometry(w: number, h: number, d: number): THREE.BufferGeometry {
  const key = `box|${w}|${h}|${d}`;
  const hit = geometryCache.get(key);
  if (hit) return hit;
  const geo = new THREE.BoxGeometry(w, h, d);
  geometryCache.set(key, geo);
  return geo;
}

function sphereGeometry(r: number): THREE.BufferGeometry {
  const key = `sph|${r}`;
  const hit = geometryCache.get(key);
  if (hit) return hit;
  const geo = new THREE.SphereGeometry(r, 12, 9);
  geometryCache.set(key, geo);
  return geo;
}

function cylinderGeometry(rTop: number, rBot: number, h: number, seg = 12): THREE.BufferGeometry {
  const key = `cyl|${rTop}|${rBot}|${h}|${seg}`;
  const hit = geometryCache.get(key);
  if (hit) return hit;
  const geo = new THREE.CylinderGeometry(rTop, rBot, h, seg);
  geometryCache.set(key, geo);
  return geo;
}

/**
 * Small procedural camouflage swatch: olive base with darker and lighter
 * blotches. 64x64, wrapped and repeated, so the uniform never looks like a
 * flat green fill even up close. Returns null if a 2D canvas is unavailable.
 */
function camoTexture(): THREE.Texture | null {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.fillStyle = "#4c5a3c";
  ctx.fillRect(0, 0, 64, 64);
  const blobs: [string, number][] = [
    ["#39472c", 10],
    ["#5f6d47", 9],
    ["#2f3a27", 7],
    ["#6b7350", 4],
  ];
  for (const [color, count] of blobs) {
    ctx.fillStyle = color;
    for (let i = 0; i < count; i++) {
      const x = Math.random() * 64;
      const y = Math.random() * 64;
      const rx = 3 + Math.random() * 7;
      const ry = 2 + Math.random() * 5;
      ctx.beginPath();
      ctx.ellipse(x, y, rx, ry, Math.random() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2.2, 2.2);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

let materialCache: Record<string, THREE.MeshStandardMaterial> | null = null;

function materials(): Record<string, THREE.MeshStandardMaterial> {
  if (materialCache) return materialCache;
  const camo = camoTexture();
  const make = (color: number, roughness: number, metalness = 0, map: THREE.Texture | null = null) => {
    const m = new THREE.MeshStandardMaterial({ color, roughness, metalness, map });
    m.envMapIntensity = 0.8;
    return m;
  };
  materialCache = {
    skin: make(0xd8a37f, 0.72),
    // camo is unmarked field dress: olive base, no insignia of any kind
    shirt: make(0xffffff, 0.88, 0, camo),
    trousers: make(0xc6cdb4, 0.92, 0, camo),
    cap: make(0xf2f5e6, 0.8, 0, camo),
    boots: make(0x2a251c, 0.6, 0.05),
    belt: make(0x3a422f, 0.78),
    buckle: make(0x9c8145, 0.4, 0.6),
    glove: make(0xeef0e4, 0.7),
    eye: make(0x14161a, 0.4),
    skinShade: make(0xc08c69, 0.75),
  };
  return materialCache;
}

/** every body material on the figure (the eyes stay dark) */
function glowMaterials(): THREE.MeshStandardMaterial[] {
  const M = materials();
  return [M.shirt, M.trousers, M.cap, M.belt, M.buckle, M.glove, M.skin, M.skinShade];
}

/* -------------------------------------------------------------------- */
/* helpers                                                               */
/* -------------------------------------------------------------------- */

/** a limb (rounded capsule) spanning two points */
function limb(a: THREE.Vector3, b: THREE.Vector3, radius: number, material: THREE.Material): THREE.Mesh {
  const delta = new THREE.Vector3().subVectors(b, a);
  const length = delta.length();
  const mesh = new THREE.Mesh(capsuleGeometry(radius, length + radius * 2), material);
  mesh.position.copy(a).add(b).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), delta.normalize());
  return mesh;
}

function part(geo: THREE.BufferGeometry, material: THREE.Material, x: number, y: number, z: number): THREE.Mesh {
  const mesh = new THREE.Mesh(geo, material);
  mesh.position.set(x, y, z);
  return mesh;
}

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/* -------------------------------------------------------------------- */
/* the figure                                                            */
/* -------------------------------------------------------------------- */

export function createSaluteProp(): SaluteProp {
  const M = materials();
  const group = new THREE.Group();
  group.name = "salute-prop";

  /* legs and boots --------------------------------------------------- */
  for (const side of [-1, 1]) {
    const hip = v(0.062 * side, 0.36, 0);
    const knee = v(0.07 * side, 0.19, 0.012);
    const ankle = v(0.072 * side, 0.05, 0);
    group.add(limb(hip, knee, 0.046, M.trousers));
    group.add(limb(knee, ankle, 0.041, M.trousers));
    group.add(part(boxGeometry(0.088, 0.062, 0.155), M.boots, 0.072 * side, 0.031, -0.018));
  }

  /* torso ------------------------------------------------------------ */
  const torso = part(boxGeometry(0.235, 0.3, 0.15), M.shirt, 0, 0.51, 0);
  group.add(torso);
  // shoulder yoke, slightly wider than the chest so the silhouette reads
  group.add(part(boxGeometry(0.3, 0.075, 0.155), M.shirt, 0, 0.618, 0));
  // belt + a hint of a buckle
  group.add(part(boxGeometry(0.24, 0.038, 0.156), M.belt, 0, 0.372, 0));
  group.add(part(boxGeometry(0.05, 0.03, 0.02), M.buckle, 0, 0.372, -0.083));
  // collar
  group.add(part(boxGeometry(0.13, 0.03, 0.13), M.shirt, 0, 0.648, 0));

  /* head ------------------------------------------------------------- */
  const head = new THREE.Group();
  head.position.set(0, 0.7, 0);
  const neck = part(cylinderGeometry(0.038, 0.042, 0.06), M.skinShade, 0, -0.028, 0);
  head.add(neck);
  head.add(part(sphereGeometry(0.084), M.skin, 0, 0.048, 0));
  // nose + eyes give the facing direction (down local -Z)
  head.add(part(sphereGeometry(0.024), M.skinShade, 0, 0.04, -0.082));
  head.add(part(sphereGeometry(0.016), M.eye, -0.033, 0.062, -0.072));
  head.add(part(sphereGeometry(0.016), M.eye, 0.033, 0.062, -0.072));
  // peaked cap
  head.add(part(cylinderGeometry(0.089, 0.089, 0.05), M.cap, 0, 0.112, 0));
  head.add(part(cylinderGeometry(0.09, 0.09, 0.012), M.cap, 0, 0.089, 0));
  const brim = part(boxGeometry(0.155, 0.014, 0.075), M.cap, 0, 0.086, -0.073);
  brim.rotation.x = -0.16;
  head.add(brim);
  group.add(head);

  /* saluting arm (figure's right, local +X) --------------------------- */
  // Elbow flung out to the side and slightly below the shoulder, forearm
  // angled up so the glove lands at the brow: that diagonal is what makes the
  // salute read from the firing line.
  const saluteArm = new THREE.Group();
  saluteArm.name = "salute-arm";
  saluteArm.position.set(0.132, 0.622, 0);
  const saluteElbow = v(0.113, -0.022, 0.04);
  const saluteWrist = v(-0.037, 0.118, -0.05);
  saluteArm.add(limb(v(0, 0, 0), saluteElbow, 0.042, M.shirt));
  saluteArm.add(limb(saluteElbow, saluteWrist, 0.034, M.shirt));
  saluteArm.add(part(sphereGeometry(0.036), M.glove, saluteWrist.x, saluteWrist.y, saluteWrist.z));
  // an epaulette so the shoulder joint does not look like a bare stub
  saluteArm.add(part(boxGeometry(0.06, 0.03, 0.09), M.cap, 0, 0.012, 0));
  group.add(saluteArm);

  /* arm at ease (figure's left, local -X) ----------------------------- */
  const otherArm = new THREE.Group();
  otherArm.position.set(-0.132, 0.605, 0);
  const otherElbow = v(-0.022, -0.14, 0.008);
  const otherWrist = v(-0.028, -0.275, 0.028);
  otherArm.add(limb(v(0, 0, 0), otherElbow, 0.042, M.shirt));
  otherArm.add(limb(otherElbow, otherWrist, 0.036, M.shirt));
  otherArm.add(part(sphereGeometry(0.034), M.glove, otherWrist.x, otherWrist.y, otherWrist.z));
  otherArm.add(part(boxGeometry(0.06, 0.03, 0.09), M.cap, 0, 0.012, 0));
  group.add(otherArm);

  group.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (mesh.isMesh) {
      mesh.castShadow = false;
      mesh.receiveShadow = false;
      mesh.frustumCulled = false;
    }
  });

  return {
    group,
    saluteArm,
    head,
    setGlow(intensity: number, color = 0xff7a1e) {
      const k = Math.max(0, intensity);
      for (const m of glowMaterials()) {
        m.emissive.setHex(color);
        m.emissiveIntensity = k;
      }
    },
  };
}
