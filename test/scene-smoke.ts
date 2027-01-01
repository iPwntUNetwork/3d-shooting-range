import "../test/dom-stub.mjs";
import * as THREE from "three";
import { ROOM } from "../src/sim/config";
import { MaterialLibrary } from "../src/sim/environment/materials";
import { Room } from "../src/sim/environment/Room";
import { Lane } from "../src/sim/environment/Lane";
import { EquipmentRack } from "../src/sim/environment/EquipmentRack";
import { Character } from "../src/sim/character/Character";
import { Effects } from "../src/sim/effects/Effects";
import { builtInWeapons } from "../src/sim/weapons/modules";
import type { WeaponBuildContext, WeaponMaterialOpts } from "../src/sim/weapons/types";

const t0 = Date.now();
const mats = new MaterialLibrary(0.6);
const room = new Room(mats);
const lanes = ROOM.laneCenters.map((x, i) => new Lane(i, x, mats));
const rack = new EquipmentRack(mats);
const character = new Character(mats);
const effects = new Effects({
  raycast: () => ({ point: new THREE.Vector3(0, 1.4, -10), normal: new THREE.Vector3(0, 0, 1), object: null, distance: 10 }),
});

const scene = new THREE.Scene();
scene.add(room.group, rack.group, character.root, effects.group);
lanes.forEach((l) => scene.add(l.group));

/* ---------------- weapons ---------------- */
const ctx: WeaponBuildContext = {
  materials: mats,
  own: (_key: string, o: WeaponMaterialOpts) => {
    const m = new THREE.MeshStandardMaterial({
      color: o.color ?? 0xffffff,
      roughness: o.roughness ?? 0.5,
      metalness: o.metalness ?? 0,
      map: o.map ?? null,
      bumpMap: o.bumpMap ?? null,
      bumpScale: o.bumpScale ?? 0.01,
      emissive: o.emissive ?? 0x000000,
      emissiveIntensity: o.emissiveIntensity ?? 0,
    });
    m.envMapIntensity = o.envMapIntensity ?? 0.9;
    return m;
  },
  texture: (_key: string, factory: () => THREE.Texture) => factory(),
};

const weaponReports: string[] = [];
for (const mod of builtInWeapons) {
  const model = mod.build(ctx) as THREE.Group;
  scene.add(model);
  model.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(model);
  const size = box.getSize(new THREE.Vector3());
  const muzzle = model.getObjectByName("muzzle");
  const runtime = mod.createRuntime ? mod.createRuntime(model, ctx) : null;
  runtime?.update?.(0.016, model, {
    sinceShot: 0.05,
    ammo: 1,
    capacity: 2,
    triggerHeld: true,
    reloadProgress: 0,
    attached: true,
    stowed: false,
  });
  weaponReports.push(
    `${mod.metadata.id} v${mod.metadata.version}: children=${model.children.length} size=${size.x.toFixed(3)}x${size.y.toFixed(3)}x${size.z.toFixed(3)} muzzle=${!!muzzle} ${
      muzzle ? JSON.stringify(muzzle.position.toArray().map((n) => +n.toFixed(3))) : "MISSING"
    } runtime=${!!runtime} boundsY=${box.min.y.toFixed(3)}..${box.max.y.toFixed(3)} boundsZ=${box.min.z.toFixed(3)}..${box.max.z.toFixed(3)}`,
  );
  if (mod === builtInWeapons[2]) {
    // check the launcher nodes we rely on
    weaponReports.push(`  launcher backblast node: ${!!model.getObjectByName("backblast")}`);
  }
}

/* ---------------- character animation ---------------- */
let nanFound = 0;
for (let i = 0; i < 240; i++) {
  character.update(0.016, { speed: i < 120 ? 1.55 : 0, aiming: i > 60, aimPitch: i % 2 ? 0.3 : -0.3 });
  if (!Number.isFinite(character.handMount.matrixWorld.elements[12])) nanFound++;
}
character.root.updateMatrixWorld(true);
const handWorld = character.handMount.getWorldPosition(new THREE.Vector3());

/* ---------------- lanes ---------------- */
const lane0 = lanes[0];
const travel: string[] = [];
for (let i = 0; i < 5; i++) {
  lane0.advanceTarget(1);
  for (let k = 0; k < 700; k++) lane0.update(0.016);
  const paper = lane0.group.getObjectByName("target-paper");
  const wp = paper ? paper.getWorldPosition(new THREE.Vector3()) : new THREE.Vector3();
  travel.push(`preset${lane0.presetIndex}: d=${lane0.distance}m railZ=${wp.z.toFixed(2)} paperY=${wp.y.toFixed(2)} moving=${lane0.isMoving}`);
}
console.log("TARGET TRAVEL:: " + travel.join(" | "));
const laneReport = lanes.map((l, i) => `lane${i + 1}: x=${l.centerX} distance=${l.distance} preset=${l.presetIndex}`).join(" | ");

/* ---------------- effects ---------------- */
const hitObject = lane0.group.getObjectByName("target-paper");
let firstHit: THREE.Object3D | null = hitObject;
if (!firstHit) {
  lane0.group.traverse((o) => {
    if (!firstHit && (o as THREE.Mesh).isMesh) firstHit = o;
  });
}
const hitObj = firstHit as unknown as THREE.Object3D;
scene.updateMatrixWorld(true);
const worldPoint = hitObj.getWorldPosition(new THREE.Vector3());
effects.muzzleFlash({
  position: new THREE.Vector3(0.5, 1.3, 0.9),
  direction: new THREE.Vector3(0, 0, -1),
  scale: 0.8,
  color: 0xffc46b,
  light: 3,
});
effects.tracer(new THREE.Vector3(0.5, 1.3, 0.9), worldPoint, 0xffb347);
effects.smoke(new THREE.Vector3(0.5, 1.3, 0.9), new THREE.Vector3(0, 0, -1), 0.7);
effects.ejectCasing(new THREE.Vector3(0.6, 1.3, 0.9), new THREE.Vector3(0, 0, -1), "rifle");
effects.impact({ point: worldPoint.clone(), normal: new THREE.Vector3(0, 0, 1), object: hitObj, distance: 5 }, new THREE.Vector3(0, 0, -1), 0.01);
effects.launchProjectile(new THREE.Vector3(0.5, 1.4, 0.5), new THREE.Vector3(0, 0, -1), { speed: 52, range: 30, trailColor: 0x999999 });
for (let i = 0; i < 90; i++) effects.update(0.016);
const decalChildren = (hitObj.children || []).filter((c) => (c as THREE.Mesh).isMesh).length;

/* ---------------- stats ---------------- */
scene.updateMatrixWorld(true);
let meshes = 0;
let sprites = 0;
let lights = 0;
let tris = 0;
let bad = 0;
scene.traverse((o) => {
  const m = o as THREE.Mesh;
  if ((o as THREE.Sprite).isSprite) sprites++;
  else if ((o as THREE.Light).isLight) lights++;
  else if (m.isMesh) {
    meshes++;
    const g = m.geometry as THREE.BufferGeometry;
    const idx = g.getIndex();
    const pos = g.getAttribute("position");
    tris += (idx ? idx.count : pos ? pos.count : 0) / 3;
  }
  for (const e of o.matrixWorld.elements) if (!Number.isFinite(e)) bad++;
});

/* collider sanity: is the spawn point free? */
const cols = [...lanes.flatMap((l) => l.colliders), ...rack.colliders];
const r = ROOM.player.radius;
const spawn = { x: ROOM.playerStart.x, z: ROOM.playerStart.z };
const spawnBlocked = cols.some((c) => spawn.x > c.minX - r && spawn.x < c.maxX + r && spawn.z > c.minZ - r && spawn.z < c.maxZ + r);
const collideAt = (x: number, z: number) => cols.some((c) => x > c.minX - r && x < c.maxX + r && z > c.minZ - r && z < c.maxZ + r);

const charBox = new THREE.Box3().setFromObject(character.root);
const roomBox = new THREE.Box3().setFromObject(room.group);
const laneBoxes = lanes.map((l) => new THREE.Box3().setFromObject(l.group));
const rackBox = new THREE.Box3().setFromObject(rack.group);
const fmt = (b: THREE.Box3) => `[${b.min.toArray().map((n) => n.toFixed(2)).join(", ")}] .. [${b.max.toArray().map((n) => n.toFixed(2)).join(", ")}]`;
const out = [
  "=== SMOKE TEST ===",
  `character box: ${fmt(charBox)}`,
  `room box: ${fmt(roomBox)}`,
  `rack box: ${fmt(rackBox)}`,
  ...laneBoxes.map((b, i) => `lane${i + 1} box: ${fmt(b)}`),
  `build time: ${Date.now() - t0} ms`,
  `meshes=${meshes} sprites=${sprites} lights=${lights} triangles=${Math.round(tris)} matricesWithNaN=${bad}`,
  `character hand world: ${handWorld.toArray().map((n) => n.toFixed(2)).join(", ")} animNaN=${nanFound}`,
  `target paper found: ${!!hitObject}, decals attached after impact: ${decalChildren}`,
  laneReport,
  `rack slots: ${rack.slots.length} first=${JSON.stringify(rack.slots[0].position.toArray().map((n) => +n.toFixed(2)))}`,
  `spawn blocked: ${spawnBlocked}`,
  `stall centre free: ${!collideAt(0, 0.9)}  behind bench free(x=0,z=0.87): ${!collideAt(0, 0.87)}  rack approach free: ${!collideAt(0, 7.8)}  lane2 centre front: ${!collideAt(0, 2.2)}`,
  `stand at lane1 stall: ${!collideAt(-2.05, 0.9)}  walk to lane3: ${!collideAt(2.05, 1.4)}`,
  `panel interact point lane1: ${JSON.stringify(lane0.controlPosition.toArray().map((n) => +n.toFixed(2)))}`,
  ...weaponReports,
  `total weapons: ${builtInWeapons.length}`,
];
console.log(out.join("\n"));
