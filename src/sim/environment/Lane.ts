import * as THREE from "three";
import { ROOM } from "../config";
import type { MaterialLibrary } from "./materials";
import { box, cyl, sign } from "./geo";
import { ledTexture } from "../textures";
import type { BoxCollider } from "./types";

const RAIL_END_Z = ROOM.downrangeZ + 2.0;
const RAIL_LEN = ROOM.rail.startZ - RAIL_END_Z;
const RAIL_MID = (ROOM.rail.startZ + RAIL_END_Z) / 2;

/**
 * One shooting lane. Fully self contained: stall dividers, bench, overhead
 * target rail, motorised target carrier with a paper target, and a local
 * target control station. Lanes never reference each other.
 */
export class Lane {
  group = new THREE.Group();
  /** mount point for a weapon placed on the bench */
  benchMount = new THREE.Object3D();
  /** interaction point for the target control station */
  controlPosition = new THREE.Vector3();
  /** raycast targets belonging to this lane (paper, backer card) */
  targetSurfaces: THREE.Object3D[] = [];
  colliders: BoxCollider[] = [];

  presetIndex = 0;
  /** false once a rocket has blown the paper target apart */
  targetDestroyed = false;
  private carrier: THREE.Group;
  private targetParts: THREE.Object3D[] = [];
  /** original raycast handlers, parked while the target is destroyed */
  private raycastBackup = new Map<THREE.Object3D, THREE.Object3D["raycast"]>();
  private paper!: THREE.Mesh;
  private readonly paperSize = new THREE.Vector2(ROOM.target.width, ROOM.target.height);
  private scraps: {
    mesh: THREE.Mesh;
    vel: THREE.Vector3;
    spin: THREE.Vector3;
    life: number;
    maxLife: number;
    size: number;
  }[] = [];
  private carrierZ: number;
  private targetZ: number;
  private sway = 0;
  private ledMesh!: THREE.Mesh;
  private ledMat!: THREE.MeshBasicMaterial;
  private moving = false;

  constructor(
    public readonly index: number,
    public readonly centerX: number,
    private mats: MaterialLibrary,
  ) {
    this.group.name = `Lane${index + 1}`;
    this.targetZ = -ROOM.targetPresets[0];
    this.carrierZ = this.targetZ;

    this.buildDivider(centerX - ROOM.laneWidth / 2, index === ROOM.laneCenters.length - 1 ? ROOM.laneWidth / 2 : null);
    this.buildBench();
    this.buildRail();
    this.carrier = this.buildCarrier();
    this.group.add(this.carrier);
    this.buildScraps();
    this.buildLaneSign();
    this.buildStallEquipment();
    this.buildControlStation();

    this.carrier.position.set(centerX, ROOM.rail.y, this.carrierZ);
  }

  /* ---------------------------------------------------------------- */
  /* stall dividers                                                    */
  /* ---------------------------------------------------------------- */

  private buildDivider(leftX: number, extraRightOffset: number | null) {
    const g = this.group;
    const xs = [leftX];
    if (extraRightOffset !== null) xs.push(this.centerX + extraRightOffset);
    const span = ROOM.divider.backZ - ROOM.divider.frontZ;
    const midZ = (ROOM.divider.backZ + ROOM.divider.frontZ) / 2;
    const H = ROOM.divider.height;
    const frame = this.mats.powderCoat("divider-frame", 0x272b2f, 0.42);
    const steel = this.mats.steel();
    const panelMat = this.mats.acousticSmall();
    const lowerMat = this.mats.pbr("divider-lower", { color: 0x5b6066, roughness: 0.55, metalness: 0.3 });
    const t = ROOM.dividerThickness;

    for (const x of xs) {
      const d = new THREE.Group();
      // end posts
      d.add(box(t + 0.025, H, 0.1, frame, 0, H / 2, ROOM.divider.frontZ, { cast: true }));
      d.add(box(t + 0.025, H, 0.1, frame, 0, H / 2, ROOM.divider.backZ, { cast: true }));
      // lower solid panel
      d.add(box(t, 1.08, span - 0.1, lowerMat, 0, 0.56, midZ, { cast: true }));
      // upper acoustic panel inside a steel frame
      d.add(box(t - 0.015, 0.82, span - 0.16, panelMat, 0, 1.63, midZ));
      d.add(box(t + 0.004, 0.04, span - 0.1, steel, 0, 1.21, midZ));
      d.add(box(t + 0.004, 0.04, span - 0.1, steel, 0, 2.045, midZ));
      // kick plate
      d.add(box(t + 0.012, 0.1, span - 0.16, steel, 0, 0.055, midZ));
      // top cap
      d.add(box(t + 0.05, 0.045, span + 0.04, steel, 0, H + 0.02, midZ, { cast: true }));
      // cable duct on the lane side
      d.add(box(t + 0.03, 0.06, span - 0.3, frame, 0, 2.0, midZ));

      d.position.x = x;
      g.add(d);

      this.colliders.push({
        minX: x - (t + 0.025) / 2,
        maxX: x + (t + 0.025) / 2,
        minZ: ROOM.divider.frontZ - 0.05,
        maxZ: ROOM.divider.backZ + 0.05,
      });
    }
  }

  /* ---------------------------------------------------------------- */
  /* bench                                                             */
  /* ---------------------------------------------------------------- */

  private buildBench() {
    const g = this.group;
    const B = ROOM.bench;
    const b = new THREE.Group();
    const wood = this.mats.wood(1.6, 0.8);
    const frame = this.mats.powderCoat("bench-frame", 0x2b2f33, 0.4);
    const steel = this.mats.steel();
    const rubberMat = this.mats.rubber(2);
    const midZ = (B.frontZ + B.backZ) / 2;
    const depth = B.backZ - B.frontZ;

    // top with a softened front edge
    b.add(box(B.width, 0.055, depth, wood, 0, B.topY - 0.0275, midZ, { cast: true }));
    const nose = new THREE.Mesh(new THREE.CylinderGeometry(0.0275, 0.0275, B.width, 12), wood);
    nose.rotation.z = Math.PI / 2;
    nose.position.set(0, B.topY - 0.0275, B.frontZ);
    nose.castShadow = true;
    nose.receiveShadow = true;
    b.add(nose);
    // dark edge banding
    b.add(box(B.width + 0.004, 0.012, 0.03, frame, 0, B.topY - 0.06, B.backZ - 0.014));
    // shooting mat + tray lip
    b.add(box(1.18, 0.012, 0.52, rubberMat, -0.12, B.topY + 0.006, midZ + 0.06, { cast: false }));
    // steel frame: legs, stretchers, feet
    for (const sx of [-1, 1]) {
      const x = sx * (B.width / 2 - 0.09);
      b.add(box(0.065, B.topY - 0.06, 0.065, frame, x, (B.topY - 0.06) / 2, B.frontZ + 0.1, { cast: true }));
      b.add(box(0.065, B.topY - 0.06, 0.065, frame, x, (B.topY - 0.06) / 2, B.backZ - 0.1, { cast: true }));
      b.add(box(0.09, 0.02, depth - 0.14, frame, x, 0.02, midZ));
      // foot pads
      b.add(box(0.115, 0.02, 0.1, this.mats.plastic("foot-pad", 0x141516), x, 0.01, B.frontZ + 0.1));
      b.add(box(0.115, 0.02, 0.1, this.mats.plastic("foot-pad", 0x141516), x, 0.01, B.backZ - 0.1));
      // diagonal brace
      const brace = box(0.035, 0.9, 0.035, frame, x, 0.5, midZ);
      brace.rotation.x = 0.62;
      b.add(brace);
    }
    // front & rear stretchers + lower shelf
    b.add(box(B.width - 0.2, 0.055, 0.055, frame, 0, 0.7, B.frontZ + 0.1));
    b.add(box(B.width - 0.2, 0.055, 0.055, frame, 0, 0.7, B.backZ - 0.1));
    b.add(box(B.width - 0.26, 0.03, depth - 0.2, steel, 0, 0.44, midZ, { cast: true }));

    // storage on the lower shelf: ammo can + cleaning kit
    const canMat = this.mats.pbr("ammo-can", { color: 0x4b5540, roughness: 0.55, metalness: 0.55, envMapIntensity: 0.6 });
    const can = new THREE.Group();
    can.add(box(0.3, 0.19, 0.16, canMat, 0, 0.095, 0, { cast: true }));
    can.add(box(0.32, 0.022, 0.18, canMat, 0, 0.2, 0, { cast: true }));
    can.add(box(0.11, 0.018, 0.035, this.mats.powderCoat("can-handle", 0x2a2c2e, 0.5), 0, 0.225, 0));
    can.position.set(0.55, 0.455, midZ - 0.02);
    can.rotation.y = 0.22;
    b.add(can);
    const kit = box(0.34, 0.07, 0.2, this.mats.plastic("kit-case", 0x2c3236, 0.7), -0.5, 0.49, midZ);
    kit.rotation.y = -0.12;
    b.add(kit);
    b.add(box(0.1, 0.014, 0.03, this.mats.steel(), -0.5, 0.53, midZ));

    // bench rest at the front edge
    const rest = new THREE.Group();
    rest.add(box(0.22, 0.045, 0.2, this.mats.plastic("rest-base", 0x1d1f21, 0.7), 0, 0.022, 0, { cast: true }));
    rest.add(cyl(0.024, 0.024, 0.09, this.mats.steel(), 0, 0.09, 0, 12, { cast: true }));
    rest.add(box(0.24, 0.05, 0.11, this.mats.pbr("rest-saddle", { color: 0x3b3f2f, roughness: 0.85 }), 0, 0.16, 0, { cast: true }));
    rest.position.set(0.62, B.topY + 0.012, B.frontZ + 0.28);
    b.add(rest);

    // sling hooks under the top
    for (const x of [-0.72, 0.72]) {
      b.add(box(0.03, 0.06, 0.02, steel, x, B.topY - 0.09, B.backZ - 0.06));
    }

    b.position.x = this.centerX;
    g.add(b);

    // weapon resting spot on the bench (right hand side, lying flat)
    this.benchMount.position.set(this.centerX + 0.3, B.topY + 0.05, midZ + 0.08);
    this.benchMount.rotation.set(0, Math.PI / 2, -Math.PI / 2);
    this.group.add(this.benchMount);

    this.colliders.push({
      minX: this.centerX - B.width / 2,
      maxX: this.centerX + B.width / 2,
      minZ: B.frontZ - 0.03,
      maxZ: B.backZ + 0.03,
    });
  }

  /* ---------------------------------------------------------------- */
  /* overhead target rail                                              */
  /* ---------------------------------------------------------------- */

  private buildRail() {
    const g = this.group;
    const rail = new THREE.Group();
    const mat = this.mats.powderCoat("rail-steel", 0x2c3136, 0.42);
    const steel = this.mats.steel();
    // I-beam: web + flanges
    rail.add(box(0.045, 0.11, RAIL_LEN, mat, 0, 0, 0, { cast: false }));
    rail.add(box(0.155, 0.024, RAIL_LEN, mat, 0, 0.068, 0, { cast: false }));
    rail.add(box(0.155, 0.024, RAIL_LEN, mat, 0, -0.068, 0, { cast: false }));
    // end stops
    rail.add(box(0.18, 0.14, 0.05, steel, 0, 0, RAIL_LEN / 2 + 0.02));
    rail.add(box(0.18, 0.14, 0.05, steel, 0, 0, -RAIL_LEN / 2 - 0.02));
    rail.position.set(this.centerX, ROOM.rail.y, RAIL_MID);
    g.add(rail);

    // hangers up to the ceiling beams
    for (let z = ROOM.rail.startZ - 1.2; z > RAIL_END_Z + 0.5; z -= 3.1) {
      g.add(box(0.04, 0.62, 0.04, mat, this.centerX, ROOM.rail.y + 0.4, z));
      g.add(box(0.16, 0.03, 0.05, mat, this.centerX, ROOM.rail.y + 0.7, z));
    }
  }

  private buildCarrier(): THREE.Group {
    const c = new THREE.Group();
    const steel = this.mats.steel();
    const dark = this.mats.powderCoat("carrier", 0x1f2225, 0.45);
    const orange = this.mats.pbr("carrier-accent", { color: 0xd2751f, roughness: 0.45, metalness: 0.3 });

    // bogie: two wheels clamped around the bottom flange
    for (const wz of [-0.11, 0.11]) {
      const wheel = cyl(0.038, 0.038, 0.03, dark, 0, 0.004, wz, 14, { cast: false });
      wheel.rotation.z = Math.PI / 2;
      c.add(wheel);
      const hub = cyl(0.012, 0.012, 0.05, steel, 0, 0.004, wz, 8);
      hub.rotation.z = Math.PI / 2;
      c.add(hub);
    }
    c.add(box(0.19, 0.05, 0.3, dark, 0, -0.062, 0, { cast: true }));
    c.add(box(0.14, 0.03, 0.06, orange, 0, -0.03, 0.19));
    // motor housing
    c.add(box(0.1, 0.08, 0.1, dark, 0.07, -0.13, 0.09, { cast: true }));

    // hanger rod + target clamp
    const topLocal = -0.11;
    const clampLocal = ROOM.target.hangerY - ROOM.rail.y;
    c.add(box(0.028, topLocal - clampLocal, 0.028, steel, 0, (topLocal + clampLocal) / 2, 0, { cast: true }));
    c.add(box(0.3, 0.05, 0.035, steel, 0, clampLocal, 0, { cast: true }));
    for (const sx of [-0.11, 0.11]) {
      c.add(box(0.035, 0.075, 0.03, dark, sx, clampLocal - 0.035, 0));
    }

    // target assembly (origin at the top edge of the paper)
    const tw = ROOM.target.width;
    const th = ROOM.target.height;
    const paperTop = ROOM.target.topY - ROOM.rail.y;

    const backerMat = this.mats.pbr("target-backer", { color: 0x8d7a5f, roughness: 0.92 });
    const backer = box(tw + 0.09, th + 0.12, 0.007, backerMat, 0, paperTop - th / 2 - 0.02, -0.012, { cast: true });
    c.add(backer);

    const paper = new THREE.Mesh(new THREE.PlaneGeometry(tw, th), this.mats.paperTarget());
    paper.position.set(0, paperTop - th / 2, 0.002);
    paper.receiveShadow = true;
    paper.name = "target-paper";
    c.add(paper);

    // backing foam so holes read as holes
    const core = box(tw - 0.02, th - 0.02, 0.002, this.mats.plastic("target-core", 0x191a1b, 0.95), 0, paperTop - th / 2, -0.006);
    c.add(core);

    this.targetSurfaces.push(paper, backer);
    this.targetParts = [paper, backer, core];
    this.paper = paper;
    this.paperSize.set(tw, th);
    return c;
  }

  private buildLaneSign() {
    const g = this.group;
    // hanging lane number plate at the front of the rail
    const s = sign({
      w: 0.5,
      h: 0.26,
      pos: [this.centerX, 2.36, ROOM.rail.startZ + 0.06],
      rot: [0, 0, 0],
      frame: this.mats.powderCoat("lane-sign-frame", 0x191b1d, 0.5),
      spec: {
        w: 512,
        h: 266,
        bg: "#15181b",
        fg: "#f0ece1",
        lines: [
          { text: `LANE ${this.index + 1}`, size: 120, weight: "800", color: "#f0ece1" },
          { text: "25 M  •  BAY A", size: 46, weight: "600", color: "#d8a324", spacing: 1.05 },
        ],
      },
    });
    g.add(s);
    g.add(box(0.02, 0.16, 0.02, this.mats.steel(), this.centerX - 0.17, 2.55, ROOM.rail.startZ + 0.06));
    g.add(box(0.02, 0.16, 0.02, this.mats.steel(), this.centerX + 0.17, 2.55, ROOM.rail.startZ + 0.06));
  }

  /* ---------------------------------------------------------------- */
  /* safety equipment at the stall                                     */
  /* ---------------------------------------------------------------- */

  private buildStallEquipment() {
    const g = this.group;
    const B = ROOM.bench;

    // earmuffs hanging on the inside of the left divider
    const muffs = new THREE.Group();
    const cupMat = this.mats.pbr("earcup", { color: 0xd2571c, roughness: 0.55, metalness: 0.1 });
    const bandMat = this.mats.powderCoat("earband", 0x22252a, 0.5);
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.098, 0.011, 6, 16, Math.PI), bandMat);
    muffs.add(band);
    for (const sx of [-1, 1]) {
      const cup = new THREE.Mesh(new THREE.SphereGeometry(0.058, 14, 10), cupMat);
      cup.scale.set(0.55, 1, 1);
      cup.position.set(sx * 0.1, -0.06, 0);
      cup.castShadow = true;
      muffs.add(cup);
    }
    muffs.position.set(this.centerX - ROOM.laneWidth / 2 + 0.075, 1.68, 0.18);
    muffs.rotation.y = Math.PI / 2;
    g.add(muffs);
    g.add(box(0.035, 0.035, 0.006, this.mats.steel(), this.centerX - ROOM.laneWidth / 2 + 0.06, 1.79, 0.18));

    // safety glasses resting on the bench shelf
    const glasses = new THREE.Group();
    const lens = this.mats.glass();
    const frameMat = this.mats.plastic("glasses-frame", 0x1a1c1e, 0.4);
    for (const sx of [-1, 1]) {
      const lensMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.07, 0.05), lens);
      lensMesh.position.set(sx * 0.04, 0, 0);
      lensMesh.rotation.y = sx * -0.25;
      glasses.add(lensMesh);
      const arm = box(0.008, 0.008, 0.11, frameMat, sx * 0.075, 0.005, -0.055);
      glasses.add(arm);
    }
    glasses.add(box(0.15, 0.008, 0.008, frameMat, 0, 0.022, 0.004));
    glasses.position.set(this.centerX - 0.62, B.topY + 0.022, B.backZ - 0.12);
    glasses.rotation.y = 0.3;
    g.add(glasses);

    // foam ear plugs box
    g.add(box(0.11, 0.05, 0.07, this.mats.pbr("plugs-box", { color: 0xdd5f2a, roughness: 0.7 }), this.centerX - 0.46, B.topY + 0.037, B.backZ - 0.13, { cast: true }));
  }

  /* ---------------------------------------------------------------- */
  /* target control station                                            */
  /* ---------------------------------------------------------------- */

  private buildControlStation() {
    const g = this.group;
    const px = this.centerX - ROOM.laneWidth / 2 + 0.07;
    const py = 1.42;
    const pz = 0.36;
    const body = new THREE.Group();
    const housing = this.mats.plastic("panel-housing", 0x2b3035, 0.45);
    body.add(box(0.075, 0.24, 0.16, housing, 0, 0, 0, { cast: true }));
    // face plate towards the stall
    const face = new THREE.Mesh(new THREE.PlaneGeometry(0.14, 0.21), this.mats.pbr("panel-face", { color: 0x3a4046, roughness: 0.4, metalness: 0.35 }));
    face.rotation.y = Math.PI / 2;
    face.position.set(0.039, 0, 0);
    body.add(face);

    this.ledMat = new THREE.MeshBasicMaterial({ map: ledTexture("3.0 M") });
    this.ledMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.1, 0.042), this.ledMat);
    this.ledMesh.rotation.y = Math.PI / 2;
    this.ledMesh.position.set(0.041, 0.065, 0);
    body.add(this.ledMesh);

    // two momentary buttons: forward / back
    const btnMat = this.mats.plastic("panel-btn", 0xd8d5cc, 0.5);
    const up = cyl(0.017, 0.017, 0.014, btnMat, 0.047, -0.02, 0.035, 12);
    up.rotation.z = Math.PI / 2;
    body.add(up);
    const down = cyl(0.017, 0.017, 0.014, btnMat, 0.047, -0.02, -0.035, 12);
    down.rotation.z = Math.PI / 2;
    body.add(down);
    const label = new THREE.Mesh(
      new THREE.PlaneGeometry(0.11, 0.016),
      this.mats.pbr("panel-label", { color: 0x9aa0a6, roughness: 0.6 }),
    );
    label.rotation.y = Math.PI / 2;
    label.position.set(0.041, -0.07, 0);
    body.add(label);

    body.position.set(px, py, pz);
    g.add(body);

    this.controlPosition.set(px + 0.3, py, pz);
  }

  /* ---------------------------------------------------------------- */
  /* behaviour                                                         */
  /* ---------------------------------------------------------------- */

  /* ---------------------------------------------------------------- */
  /* target destruction                                                */
  /* ---------------------------------------------------------------- */

  private buildScraps(): void {
    const mat = this.mats.paperTarget();
    for (let i = 0; i < 22; i++) {
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat);
      mesh.visible = false;
      mesh.frustumCulled = false;
      this.group.add(mesh);
      this.scraps.push({ mesh, vel: new THREE.Vector3(), spin: new THREE.Vector3(), life: 0, maxLife: 1, size: 0.1 });
    }
  }

  /** does this object (or a parent) belong to the lane's paper target? */
  ownsTargetSurface(object: THREE.Object3D | null): boolean {
    let o: THREE.Object3D | null = object;
    while (o) {
      if (this.targetSurfaces.includes(o)) return true;
      o = o.parent;
    }
    return false;
  }

  /**
   * Blow the paper target apart: the paper, backer and core vanish and the
   * sheet is replaced by scraps flung downrange. Returns false if the target
   * was already destroyed.
   */
  destroyTarget(): boolean {
    if (this.targetDestroyed) return false;
    this.targetDestroyed = true;
    for (const part of this.targetParts) {
      part.visible = false;
      // three's raycaster ignores visibility, so park the handlers - shots
      // should sail through the empty carrier to the trap, not hit paper that
      // is no longer there.
      this.raycastBackup.set(part, part.raycast);
      part.raycast = () => {};
    }

    const origin = new THREE.Vector3();
    this.paper.getWorldPosition(origin);
    const facing = new THREE.Vector3();
    this.paper.getWorldDirection(facing); // +Z, i.e. toward the firing line
    const downrange = facing.clone().negate();
    const right = new THREE.Vector3(1, 0, 0);
    const up = new THREE.Vector3(0, 1, 0);
    const halfW = this.paperSize.x / 2;
    const halfH = this.paperSize.y / 2;

    for (const scrap of this.scraps) {
      const offset = new THREE.Vector3(
        (Math.random() * 2 - 1) * halfW,
        (Math.random() * 2 - 1) * halfH,
        (Math.random() - 0.5) * 0.01,
      );
      scrap.mesh.position.copy(origin).add(offset);
      scrap.mesh.quaternion.copy(this.paper.getWorldQuaternion(new THREE.Quaternion()));
      scrap.mesh.rotation.z += Math.random() * Math.PI * 2;

      scrap.vel
        .copy(downrange)
        .multiplyScalar(1.1 + Math.random() * 2.6)
        .addScaledVector(right, (Math.random() - 0.5) * 1.8)
        .addScaledVector(up, (Math.random() - 0.2) * 1.4);
      scrap.spin.set((Math.random() - 0.5) * 12, (Math.random() - 0.5) * 12, (Math.random() - 0.5) * 12);
      scrap.maxLife = 1.5 + Math.random() * 1.3;
      scrap.life = scrap.maxLife;
      scrap.size = 0.05 + Math.random() * 0.13;
      scrap.mesh.scale.setScalar(scrap.size);
      scrap.mesh.visible = true;
    }
    return true;
  }

  /** mount a fresh paper target (called when the carrier moves) */
  restoreTarget(): void {
    if (this.targetDestroyed) {
      this.targetDestroyed = false;
      for (const part of this.targetParts) {
        part.visible = true;
        const original = this.raycastBackup.get(part);
        if (original) part.raycast = original;
      }
      this.raycastBackup.clear();
    }
    for (const scrap of this.scraps) {
      scrap.life = 0;
      scrap.mesh.visible = false;
    }
  }

  get distance(): number {
    return -this.targetZ;
  }

  /** the paper itself, or null once a rocket has shredded it */
  get paperMesh(): THREE.Mesh | null {
    return this.targetDestroyed ? null : this.paper;
  }

  /** move the carrier to the next preset distance */
  advanceTarget(direction = 1): void {
    this.restoreTarget();
    const n = ROOM.targetPresets.length;
    this.presetIndex = (this.presetIndex + direction + n) % n;
    this.targetZ = -ROOM.targetPresets[this.presetIndex];
    this.moving = true;
    const txt = `${ROOM.targetPresets[this.presetIndex].toFixed(1)} M`;
    const tex = ledTexture(txt);
    this.ledMat.map?.dispose();
    this.ledMat.map = tex;
    this.ledMat.needsUpdate = true;
  }

  /** true while the carrier is travelling along the rail */
  get isMoving(): boolean {
    return this.moving;
  }

  update(dt: number): void {
    const speed = 2.2;
    const diff = this.targetZ - this.carrierZ;
    if (Math.abs(diff) > 0.004) {
      const step = Math.sign(diff) * Math.min(Math.abs(diff), speed * dt);
      this.carrierZ += step;
      // gentle sway of the hanging target as the carriage accelerates
      this.sway = Math.min(0.035, this.sway + dt * 0.12);
    } else {
      this.carrierZ = this.targetZ;
      this.moving = false;
      this.sway = Math.max(0, this.sway - dt * 0.25);
    }
    this.carrier.position.z = this.carrierZ;

    // paper scraps from a destroyed target
    for (const scrap of this.scraps) {
      if (scrap.life <= 0) continue;
      scrap.life -= dt;
      if (scrap.life <= 0) {
        scrap.mesh.visible = false;
        continue;
      }
      scrap.vel.y -= 6.2 * dt;
      scrap.vel.multiplyScalar(Math.max(0, 1 - 1.15 * dt));
      scrap.mesh.position.addScaledVector(scrap.vel, dt);
      scrap.mesh.rotation.x += scrap.spin.x * dt;
      scrap.mesh.rotation.y += scrap.spin.y * dt;
      scrap.mesh.rotation.z += scrap.spin.z * dt;
      scrap.mesh.scale.setScalar(scrap.size * Math.min(1, (scrap.life / scrap.maxLife) * 2.5));
    }
    // subtle pendulum motion, only visible while running
    this.carrier.rotation.x = Math.sin(performance.now() * 0.004 + this.index) * this.sway;
  }
}
