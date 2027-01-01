import * as THREE from "three";
import { ROOM } from "../config";
import type { MaterialLibrary } from "./materials";
import { box, cyl, sign } from "./geo";
import { plusCircleTexture } from "../textures";
import type { BoxCollider } from "./types";

export interface RackSlot {
  index: number;
  /** empty object that a weapon model is parented to when stowed */
  mount: THREE.Object3D;
  /** world position used for proximity checks */
  position: THREE.Vector3;
}

/** transform that stands a weapon upright against the pegboard */
function uprightBasis(): THREE.Quaternion {
  const m = new THREE.Matrix4().makeBasis(
    new THREE.Vector3(0, 0, 1),
    new THREE.Vector3(-1, 0, 0),
    new THREE.Vector3(0, -1, 0),
  );
  return new THREE.Quaternion().setFromRotationMatrix(m);
}

/**
 * Staging-area equipment wall: pegboard rack with stowage hooks for weapons,
 * shelves of protective equipment, a cabinet, and a stainless work table
 * against the side wall.
 */
export class EquipmentRack {
  group = new THREE.Group();
  slots: RackSlot[] = [];
  /** interaction point in front of the rack */
  interactionPoint = new THREE.Vector3(0, 1.3, ROOM.staging.rackZ - 0.85);
  colliders: BoxCollider[] = [];

  constructor(private mats: MaterialLibrary) {
    this.group.name = "EquipmentRack";
    this.buildRack();
    this.buildWorkTable();
    this.buildWallShelving();
  }

  private buildRack() {
    const g = this.group;
    const wallZ = ROOM.backZ;
    const rackW = 2.76;
    const boardZ = wallZ - 0.34;
    const steel = this.mats.steel();
    const frame = this.mats.powderCoat("rack-frame", 0x2a2e33, 0.42);
    const peg = this.mats.pegboard();

    // pegboard back panel + steel surround
    g.add(box(rackW, 1.62, 0.035, peg, 0, 1.66, boardZ, { receive: true }));
    g.add(box(rackW + 0.06, 0.07, 0.05, frame, 0, 2.5, boardZ));
    g.add(box(rackW + 0.06, 0.07, 0.05, frame, 0, 0.82, boardZ));
    for (const sx of [-1, 1]) {
      g.add(box(0.07, 1.75, 0.09, frame, sx * (rackW / 2 + 0.02), 1.66, boardZ + 0.02, { cast: true }));
    }

    // base cabinet
    const cabMat = this.mats.powderCoat("cabinet", 0x33383d, 0.5);
    g.add(box(rackW, 0.76, 0.42, cabMat, 0, 0.41, wallZ - 0.22, { cast: true }));
    g.add(box(rackW + 0.04, 0.05, 0.46, this.mats.steel(), 0, 0.815, wallZ - 0.23, { cast: true }));
    for (const sx of [-1, 1]) {
      // doors with handles
      g.add(box(rackW / 2 - 0.06, 0.64, 0.02, this.mats.powderCoat("cabinet-door", 0x3c4247, 0.48), sx * (rackW / 4 - 0.01), 0.4, wallZ - 0.44, { cast: true }));
      g.add(box(0.03, 0.12, 0.03, steel, sx * 0.07, 0.5, wallZ - 0.465));
    }

    // hanging rail for weapons
    const railY = 1.62;
    const railZ = boardZ - 0.07;
    g.add(box(rackW - 0.2, 0.055, 0.05, steel, 0, railY + 0.18, railZ, { cast: true }));

    const slotCount = 6;
    const spacing = 0.46;
    const quat = uprightBasis();
    for (let i = 0; i < slotCount; i++) {
      const x = (i - (slotCount - 1) / 2) * spacing;
      // two cradle hooks per slot
      for (const sx of [-0.11, 0.11]) {
        g.add(box(0.028, 0.1, 0.09, steel, x + sx, railY + 0.12, railZ - 0.03, { cast: true }));
        g.add(box(0.028, 0.028, 0.14, steel, x + sx, railY + 0.17, railZ - 0.07));
      }
      // rubber-tipped saddle for the weapon to sit against
      g.add(box(0.09, 0.03, 0.03, this.mats.rubber(1), x, railY + 0.02, railZ - 0.05));

      const mount = new THREE.Object3D();
      mount.name = `rackSlot${i}`;
      mount.position.set(x, railY + 0.02, railZ - 0.12);
      mount.quaternion.copy(quat);
      g.add(mount);
      this.slots.push({ index: i, mount, position: new THREE.Vector3(x, railY + 0.1, railZ - 0.3) });
    }

    // little ID tags under each slot
    for (let i = 0; i < slotCount; i++) {
      const x = (i - (slotCount - 1) / 2) * spacing;
      g.add(box(0.13, 0.035, 0.005, this.mats.plastic("tag", 0xd9d5c9, 0.6), x, railY - 0.06, boardZ - 0.03));
    }

    // top shelf with protective equipment
    const shelfY = 2.52;
    g.add(box(rackW, 0.04, 0.4, this.mats.steel(), 0, shelfY, wallZ - 0.26, { cast: true }));
    for (const sx of [-1, 1]) {
      g.add(box(0.035, 0.26, 0.035, frame, sx * (rackW / 2 - 0.1), shelfY - 0.15, wallZ - 0.1));
    }
    // earmuff display on the shelf
    const cupMat = this.mats.pbr("earcup", { color: 0xd2571c, roughness: 0.55, metalness: 0.1 });
    const bandMat = this.mats.powderCoat("earband", 0x22252a, 0.5);
    for (let i = 0; i < 3; i++) {
      const muffs = new THREE.Group();
      const band = new THREE.Mesh(new THREE.TorusGeometry(0.098, 0.011, 6, 16, Math.PI), bandMat);
      muffs.add(band);
      for (const sx of [-1, 1]) {
        const cup = new THREE.Mesh(new THREE.SphereGeometry(0.058, 14, 10), cupMat);
        cup.scale.set(1, 1, 0.55);
        cup.position.set(sx * 0.1, -0.06, 0);
        cup.castShadow = true;
        muffs.add(cup);
      }
      muffs.position.set(-1.0 + i * 0.3, shelfY + 0.11, wallZ - 0.28);
      muffs.rotation.y = 0.1;
      g.add(muffs);
    }
    // safety glasses rack
    for (let i = 0; i < 3; i++) {
      const glasses = new THREE.Group();
      const lens = this.mats.glass();
      for (const sx of [-1, 1]) {
        const l = new THREE.Mesh(new THREE.PlaneGeometry(0.07, 0.05), lens);
        l.position.set(sx * 0.04, 0, 0);
        l.rotation.y = sx * -0.25;
        glasses.add(l);
      }
      glasses.add(box(0.15, 0.009, 0.009, this.mats.plastic("glasses-frame", 0x1a1c1e, 0.4), 0, 0.022, 0));
      glasses.position.set(0.2 + i * 0.14, shelfY + 0.05, wallZ - 0.3);
      glasses.rotation.y = 0.25;
      g.add(glasses);
    }
    // ammo cans + plastic storage bins
    const canMat = this.mats.pbr("ammo-can", { color: 0x4b5540, roughness: 0.55, metalness: 0.55, envMapIntensity: 0.6 });
    for (let i = 0; i < 3; i++) {
      const can = new THREE.Group();
      can.add(box(0.3, 0.19, 0.17, canMat, 0, 0.095, 0, { cast: true }));
      can.add(box(0.32, 0.022, 0.19, canMat, 0, 0.2, 0, { cast: true }));
      can.add(box(0.11, 0.018, 0.035, this.mats.powderCoat("can-handle", 0x2a2c2e, 0.5), 0, 0.225, 0));
      can.position.set(0.78 + (i % 2) * 0.36, shelfY + 0.02, wallZ - 0.28 - Math.floor(i / 2) * 0.02);
      can.rotation.y = 0.06 * i;
      g.add(can);
    }
    const binMat = this.mats.plastic("bin", 0x2f3a42, 0.6);
    g.add(box(0.36, 0.2, 0.26, binMat, -0.55, shelfY + 0.12, wallZ - 0.4, { cast: true }));

    // large red plus emblem inside a circle on the empty side of the pegboard
    const emblemMat = new THREE.MeshStandardMaterial({
      map: plusCircleTexture(),
      transparent: true,
      roughness: 0.62,
      metalness: 0.05,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    emblemMat.envMapIntensity = 0.3;
    const emblem = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 0.56), emblemMat);
    emblem.position.set(0.75, 1.95, boardZ - 0.021);
    emblem.rotation.y = Math.PI;
    g.add(emblem);

    // sign above the rack
    g.add(
      sign({
        w: 1.15,
        h: 0.22,
        pos: [0.86, 2.94, wallZ - 0.06],
        rot: [0, Math.PI, 0],
        spec: {
          w: 1024,
          h: 190,
          bg: "#d8a324",
          fg: "#16181a",
          lines: [{ text: "STOW ALL FIREARMS ON THE RACK", size: 60, weight: "800" }],
        },
      }),
    );

    this.colliders.push({ minX: -rackW / 2, maxX: rackW / 2, minZ: wallZ - 0.47, maxZ: wallZ });
  }

  private buildWorkTable() {
    const g = this.group;
    const steel = this.mats.steel();
    const frame = this.mats.powderCoat("table-frame", 0x2c3034, 0.42);
    const tx = ROOM.halfWidth - 0.36;
    const tz = 4.7;
    const topY = 0.92;
    // stainless top + frame
    g.add(box(0.68, 0.045, 1.9, steel, tx, topY, tz, { cast: true }));
    g.add(box(0.7, 0.03, 1.92, frame, tx, topY - 0.04, tz));
    for (const sz of [-1, 1]) {
      for (const sx of [-1, 1]) {
        g.add(box(0.05, topY - 0.06, 0.05, frame, tx + sx * 0.28, (topY - 0.06) / 2, tz + sz * 0.86, { cast: true }));
      }
      g.add(box(0.62, 0.045, 0.045, frame, tx, 0.16, tz + sz * 0.86));
    }
    g.add(box(0.48, 0.03, 1.7, frame, tx, 0.3, tz, { cast: true }));

    // hard rifle case
    const caseMat = this.mats.plastic("hard-case", 0x1e2124, 0.62);
    const rifleCase = new THREE.Group();
    rifleCase.add(box(0.34, 0.13, 1.05, caseMat, 0, 0.065, 0, { cast: true }));
    rifleCase.add(box(0.35, 0.022, 1.06, caseMat, 0, 0.132, 0, { cast: true }));
    for (const z of [-0.32, 0, 0.32]) {
      rifleCase.add(box(0.012, 0.05, 0.075, this.mats.steel(), 0.17, 0.1, z));
    }
    rifleCase.add(box(0.06, 0.035, 0.13, frame, 0.175, 0.085, 0.0));
    rifleCase.position.set(tx - 0.02, topY + 0.024, tz + 0.1);
    rifleCase.rotation.y = 0.04;
    g.add(rifleCase);

    // cleaning mat + supplies
    const mat = this.mats.pbr("cleaning-mat", { color: 0x2a3b33, roughness: 0.9 });
    g.add(box(0.42, 0.006, 0.55, mat, tx - 0.04, topY + 0.025, tz - 0.68, { cast: false }));
    g.add(cyl(0.035, 0.035, 0.13, this.mats.pbr("solvent", { color: 0xd8d4c6, roughness: 0.4, metalness: 0.1 }), tx + 0.16, topY + 0.09, tz - 0.86, 14, { cast: true }));
    g.add(cyl(0.022, 0.022, 0.035, this.mats.plastic("solvent-cap", 0x1c1e20, 0.5), tx + 0.16, topY + 0.175, tz - 0.86, 12));
    g.add(cyl(0.024, 0.024, 0.3, this.mats.steel(), tx - 0.2, topY + 0.05, tz - 0.86, 12, { cast: true }));

    // small parts tray
    g.add(box(0.2, 0.03, 0.14, this.mats.plastic("tray", 0x40505a, 0.6), tx - 0.18, topY + 0.04, tz - 0.55, { cast: true }));

    this.colliders.push({ minX: tx - 0.36, maxX: ROOM.halfWidth, minZ: tz - 0.98, maxZ: tz + 0.98 });
  }

  private buildWallShelving() {
    const g = this.group;
    const steel = this.mats.steel();
    const x = -ROOM.halfWidth + 0.2;
    const z = 6.6;
    // shelf unit with folded targets, spotting scope case, oil bottles
    const shelfY = 1.5;
    for (const sy of [shelfY, shelfY - 0.45]) {
      g.add(box(0.38, 0.035, 1.2, steel, x, sy, z, { cast: true }));
    }
    for (const sz of [-1, 1]) {
      g.add(box(0.4, 0.04, 0.05, this.mats.powderCoat("shelf-bracket", 0x33383d, 0.5), x, shelfY + 0.02, z + sz * 0.55));
    }
    // stack of folded paper targets
    for (let i = 0; i < 5; i++) {
      g.add(box(0.28, 0.012, 0.4, this.mats.pbr("target-stack", { color: 0xdfdacc, roughness: 0.9 }), x, shelfY + 0.045 + i * 0.013, z - 0.2, { cast: i === 4 }));
    }
    // spotting scope case
    g.add(box(0.14, 0.16, 0.34, this.mats.plastic("scope-case", 0x24282c, 0.65), x, shelfY + 0.1, z + 0.36, { cast: true }));
    // oil bottles
    for (let i = 0; i < 3; i++) {
      g.add(cyl(0.026, 0.03, 0.11, this.mats.plastic("oil", 0xba8c22, 0.5), x, shelfY - 0.4, z - 0.4 + i * 0.09, 12, { cast: true }));
    }
    this.colliders.push({ minX: -ROOM.halfWidth, maxX: x + 0.22, minZ: z - 0.62, maxZ: z + 0.62 });
  }
}
