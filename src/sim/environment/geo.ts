import * as THREE from "three";
import type { MaterialLibrary } from "./materials";
import { signTexture, floorTextTexture, type SignSpec } from "../textures";

export interface MeshOpts {
  cast?: boolean;
  receive?: boolean;
  name?: string;
}

/** axis aligned box mesh whose *centre* is at (x, y, z) */
export function box(
  w: number,
  h: number,
  d: number,
  mat: THREE.Material,
  x = 0,
  y = 0,
  z = 0,
  o: MeshOpts = {},
): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.castShadow = o.cast ?? false;
  m.receiveShadow = o.receive ?? true;
  if (o.name) m.name = o.name;
  return m;
}

/** vertical cylinder along Y, centred at (x, y, z) */
export function cyl(
  rTop: number,
  rBot: number,
  h: number,
  mat: THREE.Material,
  x = 0,
  y = 0,
  z = 0,
  seg = 14,
  o: MeshOpts = {},
): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, h, seg), mat);
  m.position.set(x, y, z);
  m.castShadow = o.cast ?? false;
  m.receiveShadow = o.receive ?? true;
  return m;
}

/** horizontal cylinder between two points */
export function tubeBetween(
  a: THREE.Vector3,
  b: THREE.Vector3,
  radius: number,
  mat: THREE.Material,
  seg = 10,
  o: MeshOpts = {},
): THREE.Mesh {
  const dir = new THREE.Vector3().subVectors(b, a);
  const len = dir.length();
  const m = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, len, seg), mat);
  m.position.copy(a).addScaledVector(dir, 0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
  m.castShadow = o.cast ?? false;
  m.receiveShadow = o.receive ?? true;
  return m;
}

/** rounded-corner plate, extruded along z (thickness d), centred at origin */
export function roundedPlate(w: number, h: number, d: number, r: number, mat: THREE.Material): THREE.Mesh {
  const shape = new THREE.Shape();
  const x = -w / 2;
  const y = -h / 2;
  shape.moveTo(x + r, y);
  shape.lineTo(x + w - r, y);
  shape.quadraticCurveTo(x + w, y, x + w, y + r);
  shape.lineTo(x + w, y + h - r);
  shape.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  shape.lineTo(x + r, y + h);
  shape.quadraticCurveTo(x, y + h, x, y + h - r);
  shape.lineTo(x, y + r);
  shape.quadraticCurveTo(x, y, x + r, y);
  const geo = new THREE.ExtrudeGeometry(shape, { depth: d, bevelEnabled: true, bevelSize: 0.004, bevelThickness: 0.004, bevelSegments: 1, curveSegments: 5 });
  geo.translate(0, 0, -d / 2);
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = false;
  m.receiveShadow = true;
  return m;
}

/** rounded box built from a 2D rounded rect extruded; centred at origin */
export function roundedBox(w: number, h: number, d: number, r: number, mat: THREE.Material, bevel = 0.008): THREE.Mesh {
  return roundedPlate(w, h, Math.max(0.001, d - bevel * 2), r, mat);
}

export interface SignOptions {
  w: number;
  h: number;
  spec: SignSpec;
  pos: [number, number, number];
  rot?: [number, number, number];
  emissive?: boolean;
  backplate?: THREE.Material | null;
  frame?: THREE.Material | null;
}

/** wall sign: printed panel with a thin backing plate */
export function sign(o: SignOptions): THREE.Group {
  const g = new THREE.Group();
  const tex = signTexture(o.spec);
  const mat = new THREE.MeshStandardMaterial({
    map: tex,
    roughness: 0.62,
    metalness: 0.05,
    emissive: o.emissive ? 0xffffff : 0x000000,
    emissiveIntensity: o.emissive ? 0.35 : 0,
    emissiveMap: o.emissive ? tex : null,
  });
  mat.envMapIntensity = 0.3;
  const face = new THREE.Mesh(new THREE.PlaneGeometry(o.w, o.h), mat);
  face.position.z = 0.006;
  g.add(face);

  const plateMat = o.backplate ?? null;
  if (plateMat) {
    g.add(box(o.w + 0.03, o.h + 0.03, 0.012, plateMat, 0, 0, 0, { receive: true }));
  }
  if (o.frame) {
    const t = 0.014;
    const fr = o.frame;
    g.add(box(o.w + 0.04, t, 0.03, fr, 0, o.h / 2 + t / 2, 0.004));
    g.add(box(o.w + 0.04, t, 0.03, fr, 0, -o.h / 2 - t / 2, 0.004));
    g.add(box(t, o.h + 0.04, 0.03, fr, -o.w / 2 - t / 2, 0, 0.004));
    g.add(box(t, o.h + 0.04, 0.03, fr, o.w / 2 + t / 2, 0, 0.004));
  }
  g.position.set(o.pos[0], o.pos[1], o.pos[2]);
  if (o.rot) g.rotation.set(o.rot[0], o.rot[1], o.rot[2]);
  return g;
}

/** painted floor text / markings laid flat (transparent decal) */
export function floorDecal(text: string, w: number, h: number, pos: [number, number, number], rotY = 0, color = "#e9e6dd"): THREE.Mesh {
  const mat = new THREE.MeshStandardMaterial({
    map: floorTextTexture(text, color),
    transparent: true,
    roughness: 0.7,
    metalness: 0,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  m.rotation.x = -Math.PI / 2;
  m.rotation.z = rotY;
  m.position.set(pos[0], pos[1], pos[2]);
  m.receiveShadow = false;
  return m;
}

/** small hex bolt head, cheap detail for benches, racks and rails */
export function bolt(r: number, mat: THREE.Material): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, r * 0.5, 6), mat);
  m.castShadow = false;
  m.receiveShadow = true;
  return m;
}

/** helper to lay out a grid of identical meshes in a group */
export function addTo(parent: THREE.Object3D, ...children: THREE.Object3D[]): void {
  for (const c of children) parent.add(c);
}

export function shadowAll(root: THREE.Object3D, cast = true, receive = true): void {
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.isMesh) {
      m.castShadow = cast;
      m.receiveShadow = receive;
    }
  });
}

export { MaterialLibrary };
