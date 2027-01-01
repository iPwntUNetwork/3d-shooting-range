import * as THREE from "three";
import { ROOM } from "../config";
import type { MaterialLibrary } from "./materials";
import { box, cyl, floorDecal, sign, tubeBetween } from "./geo";
import type { BoxCollider } from "./types";

const HW = ROOM.halfWidth;
const LEN = ROOM.backZ - ROOM.downrangeZ;
const MIDZ = (ROOM.backZ + ROOM.downrangeZ) / 2;
const H = ROOM.height;

/** angled plate spanning the width, running from a point (y,z) to another */
function slopePlate(w: number, thick: number, ay: number, az: number, by: number, bz: number, mat: THREE.Material): THREE.Mesh {
  const dy = by - ay;
  const dz = bz - az;
  const len = Math.hypot(dy, dz);
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, thick, len), mat);
  m.position.set(0, (ay + by) / 2, (az + bz) / 2);
  m.rotation.x = Math.atan2(-dy, dz);
  m.receiveShadow = true;
  return m;
}

export class Room {
  group = new THREE.Group();
  bulletSurfaces: THREE.Object3D[] = [];
  acousticPanels: THREE.Mesh[] = [];

  constructor(private mats: MaterialLibrary) {
    this.group.name = "Room";
    this.buildShell();
    this.buildBackstop();
    this.buildCeilingStructure();
    this.buildBaffles();
    this.buildDucts();
    this.buildWallPanels();
    this.buildLighting();
    this.buildFixtures();
    this.buildSignage();
    this.buildDoor();
    this.buildSmallProps();
  }

  /* -------------------------------------------------------------- */

  private buildShell() {
    const g = this.group;

    // floor slab
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(HW * 2, LEN), this.mats.floor(HW * 2, LEN));
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(0, 0, MIDZ);
    floor.receiveShadow = true;
    floor.name = "floor";
    g.add(floor);
    this.bulletSurfaces.push(floor);

    // skirting along the walls
    const skirt = this.mats.powderCoat("skirt", 0x1d1f21, 0.6);
    g.add(box(0.04, 0.14, LEN, skirt, -HW + 0.02, 0.07, MIDZ));
    g.add(box(0.04, 0.14, LEN, skirt, HW - 0.02, 0.07, MIDZ));
    g.add(box(HW * 2, 0.14, 0.04, skirt, 0, 0.07, ROOM.backZ - 0.02));

    // walls
    const wallMat = this.mats.wall(LEN, H, "wall");
    const left = new THREE.Mesh(new THREE.PlaneGeometry(LEN, H), wallMat);
    left.rotation.y = Math.PI / 2;
    left.position.set(-HW, H / 2, MIDZ);
    left.receiveShadow = true;
    g.add(left);
    const right = new THREE.Mesh(new THREE.PlaneGeometry(LEN, H), wallMat);
    right.rotation.y = -Math.PI / 2;
    right.position.set(HW, H / 2, MIDZ);
    right.receiveShadow = true;
    g.add(right);
    this.bulletSurfaces.push(left, right);

    const back = new THREE.Mesh(new THREE.PlaneGeometry(HW * 2, H), this.mats.wall(HW * 2, H, "wall-back"));
    back.rotation.y = Math.PI;
    back.position.set(0, H / 2, ROOM.backZ);
    back.receiveShadow = true;
    g.add(back);
    this.bulletSurfaces.push(back);

    // two-tone paint band in the staging area (dado)
    const dadoMat = this.mats.pbr("dado", { color: 0x2f3a41, roughness: 0.72, metalness: 0.05 });
    const dadoH = 1.15;
    const dadoLen = ROOM.backZ - 0.9;
    const dadoMidZ = 0.9 + dadoLen / 2;
    const dadoL = new THREE.Mesh(new THREE.PlaneGeometry(dadoLen, dadoH), dadoMat);
    dadoL.rotation.y = Math.PI / 2;
    dadoL.position.set(-HW + 0.004, dadoH / 2, dadoMidZ);
    dadoL.receiveShadow = true;
    g.add(dadoL);
    const dadoR = dadoL.clone();
    dadoR.rotation.y = -Math.PI / 2;
    dadoR.position.x = HW - 0.004;
    g.add(dadoR);
    const dadoB = new THREE.Mesh(new THREE.PlaneGeometry(HW * 2, dadoH), dadoMat);
    dadoB.rotation.y = Math.PI;
    dadoB.position.set(0, dadoH / 2, ROOM.backZ - 0.012);
    dadoB.receiveShadow = true;
    g.add(dadoB);
    // pin stripe above the dado
    const stripe = this.mats.pbr("dado-stripe", { color: 0xd8a324, roughness: 0.6 });
    g.add(box(0.012, 0.045, dadoLen, stripe, -HW + 0.008, dadoH + 0.03, dadoMidZ));
    g.add(box(0.012, 0.045, dadoLen, stripe, HW - 0.008, dadoH + 0.03, dadoMidZ));
    g.add(box(HW * 2, 0.045, 0.012, stripe, 0, dadoH + 0.03, ROOM.backZ - 0.014));

    // ceiling deck
    const ceil = new THREE.Mesh(new THREE.PlaneGeometry(HW * 2, LEN), this.mats.ceiling());
    ceil.rotation.x = Math.PI / 2;
    ceil.position.set(0, H, MIDZ);
    ceil.receiveShadow = true;
    g.add(ceil);
    this.bulletSurfaces.push(ceil);
  }

  private buildBackstop() {
    const g = this.group;
    const plate = this.mats.steelRaw();
    const rubber = this.mats.rubber(6);

    // sloped deceleration plate rising toward the back
    g.add(slopePlate(HW * 2, 0.06, 0.06, -23.4, 1.55, -24.86, plate));
    // vertical back plate
    g.add(box(HW * 2, 2.0, 0.06, plate, 0, 1.5, -24.9));
    // top deflector coming down toward the backstop
    g.add(slopePlate(HW * 2, 0.06, 3.4, -22.6, 2.5, -24.86, plate));
    // rubber granule bed + side returns
    g.add(box(HW * 2 - 0.1, 0.34, 4.2, rubber, 0, 0.17, -23.0, { cast: false }));
    for (const s of [-1, 1]) {
      g.add(box(0.08, 2.2, 2.4, plate, s * (HW - 0.06), 1.1, -23.7));
      // angled side wing plates
      const wing = slopePlate(2.2, 0.05, 0, 0, 0, 0, plate);
      wing.geometry.dispose();
      wing.geometry = new THREE.BoxGeometry(0.06, 1.7, 2.2);
      wing.rotation.set(0, 0, 0);
      wing.position.set(s * (HW - 0.12), 0.9, -22.7);
      wing.rotation.y = 0;
      g.add(wing);
    }
    // hazard band along the top edge of the deceleration plate
    const haz = this.mats.hazard(8, 1);
    const band = slopePlate(HW * 2, 0.075, 1.62, -24.93, 1.5, -24.86, haz);
    g.add(band);
    // painted approval line on the floor of the rubber bed
    g.add(box(HW * 2 - 0.2, 0.006, 0.09, this.mats.pbr("yellow-paint", { color: 0xd8a324, roughness: 0.7 }), 0, 0.342, -21.0));
  }

  private buildCeilingStructure() {
    const g = this.group;
    const beamMat = this.mats.powderCoat("roof-beam", 0x30353a, 0.55);
    for (let z = ROOM.downrangeZ + 1.6; z < ROOM.backZ; z += 3.4) {
      // I-beam across the width
      g.add(box(HW * 2, 0.16, 0.06, beamMat, 0, H - 0.2, z));
      g.add(box(HW * 2, 0.03, 0.14, beamMat, 0, H - 0.12, z));
      g.add(box(HW * 2, 0.03, 0.14, beamMat, 0, H - 0.29, z));
    }
    // cable tray along the right wall
    const tray = this.mats.powderCoat("tray", 0x4a4f54, 0.5);
    g.add(box(0.28, 0.05, LEN - 1, tray, HW - 0.55, H - 0.42, MIDZ));
    for (let z = ROOM.downrangeZ + 2; z < ROOM.backZ; z += 2.6) {
      g.add(box(0.03, 0.34, 0.03, tray, HW - 0.42, H - 0.58, z));
    }
    // conduit runs
    const conduit = this.mats.powderCoat("conduit", 0x6d7378, 0.45);
    g.add(tubeBetween(new THREE.Vector3(-HW + 0.09, 2.62, ROOM.downrangeZ + 1), new THREE.Vector3(-HW + 0.09, 2.62, ROOM.backZ - 0.1), 0.022, conduit, 8));
    g.add(tubeBetween(new THREE.Vector3(HW - 0.09, 2.75, ROOM.downrangeZ + 1), new THREE.Vector3(HW - 0.09, 2.75, ROOM.backZ - 0.1), 0.016, conduit, 8));
  }

  private buildBaffles() {
    const g = this.group;
    const steel = this.mats.powderCoat("baffle", 0x24272a, 0.55);
    const rubber = this.mats.rubber(3);
    for (let z = -2.6; z > ROOM.downrangeZ + 1.0; z -= 3.1) {
      const baffle = new THREE.Group();
      const plate = box(HW * 2 - 0.1, 0.035, 0.78, steel, 0, 0, 0, { cast: false });
      const face = box(HW * 2 - 0.14, 0.02, 0.68, rubber, 0, 0.03, 0, { cast: false });
      baffle.add(plate, face);
      baffle.position.set(0, ROOM.baffleY + 0.14, z);
      baffle.rotation.x = -0.62;
      g.add(baffle);
      // hanger brackets
      for (const s of [-1, 1]) {
        g.add(box(0.04, 0.3, 0.04, steel, s * (HW - 0.4), ROOM.baffleY + 0.32, z));
      }
    }
  }

  /** acoustic absorption panels on the downrange side walls */
  private buildWallPanels() {
    const g = this.group;
    const fabric = this.mats.acousticSmall();
    const frame = this.mats.powderCoat("panel-frame", 0x1b1d1f, 0.55);
    const pw = 1.5;
    const ph = 1.1;
    for (const s of [-1, 1]) {
      for (let z = -2.2; z > ROOM.downrangeZ + 2.6; z -= 1.72) {
        // skip the bay where the wall duct / light runs
        const p = new THREE.Group();
        p.add(box(0.055, ph, pw, fabric, 0, 0, 0, { cast: false }));
        p.add(box(0.07, 0.03, pw + 0.04, frame, 0, ph / 2 + 0.015, 0));
        p.add(box(0.07, 0.03, pw + 0.04, frame, 0, -ph / 2 - 0.015, 0));
        p.position.set(s * (HW - 0.035), 2.0, z);
        g.add(p);
        this.acousticPanels.push(p.children[0] as THREE.Mesh);
      }
      // horizontal acoustic band lower down the wall
      for (let z = -2.2; z > ROOM.downrangeZ + 2.6; z -= 3.44) {
        const band = box(0.045, 0.34, pw + 0.22, fabric, s * (HW - 0.03), 0.95, z, { cast: false });
        g.add(band);
      }
    }
  }

  private buildDucts() {
    const g = this.group;
    const galv = this.mats.pbr("duct", { color: 0xa8adb1, metalness: 1, roughness: 0.42, envMapIntensity: 0.8 });
    const x = -HW + 0.72;
    // spiral supply duct
    const duct = tubeBetween(new THREE.Vector3(x, 2.76, ROOM.downrangeZ + 1.2), new THREE.Vector3(x, 2.76, ROOM.backZ - 0.4), 0.2, galv, 16, { cast: false });
    g.add(duct);
    // seams / hangers
    const strap = this.mats.powderCoat("strap", 0x3a3f44, 0.5);
    for (let z = ROOM.downrangeZ + 2.2; z < ROOM.backZ; z += 3.4) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.205, 0.012, 6, 16), strap);
      ring.rotation.x = Math.PI / 2;
      ring.position.set(x, 2.76, z);
      g.add(ring);
      g.add(box(0.02, 0.42, 0.02, strap, x, 3.0, z));
    }
    // supply diffusers
    for (let z = -6; z > ROOM.downrangeZ + 2; z -= 6.2) {
      const boot = box(0.34, 0.2, 0.5, galv, x + 0.26, 2.62, z);
      g.add(boot);
      g.add(box(0.36, 0.02, 0.52, this.mats.powderCoat("grille", 0x2a2e31, 0.5), x + 0.26, 2.51, z));
    }
    // rectangular return trunk over the staging area
    const trunk = box(0.55, 0.4, 5.4, galv, HW - 0.95, H - 0.66, 3.4, { cast: false });
    g.add(trunk);
    for (let z = 1.4; z < 6.2; z += 1.5) {
      g.add(box(0.5, 0.03, 0.02, this.mats.powderCoat("trunk-seam", 0x383d42, 0.5), HW - 0.95, H - 0.46, z));
    }
  }

  private buildLighting() {
    const g = this.group;
    // ambient bounce
    const hemi = new THREE.HemisphereLight(0xbcd0e0, 0x33302b, 0.85);
    g.add(hemi);

    // practical fill lights along the facility (no shadow casting: cheap)
    const fillPositions: [number, number, number, number][] = [
      [0, 2.95, 5.6, 22],
      [0, 2.95, 1.6, 18],
      [0, 2.9, -6.5, 20],
      [0, 2.9, -14.5, 18],
      [0, 2.8, -21.5, 15],
    ];
    for (const [x, y, z, intensity] of fillPositions) {
      const l = new THREE.PointLight(0xfff0da, intensity, 17, 2);
      l.position.set(x, y, z);
      g.add(l);
    }
    // a cool bounce at the backstop so the trap reads clearly
    const cool = new THREE.PointLight(0xbfd8ff, 9, 14, 2);
    cool.position.set(0, 2.4, -23.4);
    g.add(cool);
  }

  private buildFixtures() {
    const g = this.group;
    const housing = this.mats.powderCoat("fixture-housing", 0xd7dadd, 0.4);
    const lens = this.mats.emissive("fixture-lens", 0xfff4e2, 2.4);
    const rows = [-2.05, 0, 2.05];
    const zs = [-1.6, -6.4, -11.2, -16, -20.8];
    for (const x of rows) {
      for (const z of zs) {
        const f = new THREE.Group();
        f.add(box(0.2, 0.085, 1.5, housing, 0, 0, 0, { cast: false }));
        const face = new THREE.Mesh(new THREE.PlaneGeometry(0.17, 1.44), lens);
        face.rotation.x = Math.PI / 2;
        face.position.y = -0.044;
        f.add(face);
        f.position.set(x, 2.78, z);
        g.add(f);
        // suspension rods
        const rod = this.mats.powderCoat("rod", 0x8a9096, 0.4);
        g.add(box(0.012, 0.5, 0.012, rod, x, 3.1, z - 0.6));
        g.add(box(0.012, 0.5, 0.012, rod, x, 3.1, z + 0.6));
      }
    }
    // staging area fixtures (warm, high output)
    for (const z of [2.6, 5.6, 8.0]) {
      for (const x of [-1.7, 1.7]) {
        const f = new THREE.Group();
        f.add(box(0.34, 0.1, 1.2, housing, 0, 0, 0, { cast: false }));
        const face = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 1.14), lens);
        face.rotation.x = Math.PI / 2;
        face.position.y = -0.052;
        f.add(face);
        f.position.set(x, 2.8, z);
        g.add(f);
      }
    }
  }

  private buildSignage() {
    const g = this.group;
    const plate = this.mats.powderCoat("sign-plate", 0x1c1f22, 0.5);

    // big identity sign on the rear wall
    g.add(
      sign({
        w: 2.5,
        h: 0.66,
        pos: [-1.62, 3.0, ROOM.backZ - 0.05],
        rot: [0, Math.PI, 0],
        frame: plate,
        spec: {
          w: 1024,
          h: 270,
          bg: "#14171a",
          fg: "#f1ede3",
          lines: [
            { text: "IRONWOOD INDOOR RANGE", size: 92, color: "#f1ede3", weight: "700" },
            { text: "LANES 1 – 3  •  BAY A", size: 52, color: "#d8a324", weight: "600", spacing: 1.1 },
          ],
        },
      }),
    );

    // safety notice on the left wall near the firing line
    g.add(
      sign({
        w: 0.92,
        h: 0.46,
        pos: [-HW + 0.07, 1.95, 1.9],
        rot: [0, Math.PI / 2, 0],
        frame: plate,
        spec: {
          w: 1024,
          h: 512,
          bg: "#f0ede3",
          fg: "#1b1c1e",
          stripe: true,
          accent: "#c8261f",
          border: true,
          lines: [
            { text: "EYE & EAR PROTECTION", size: 104, weight: "800" },
            { text: "REQUIRED AT ALL TIMES", size: 78, weight: "700", color: "#c8261f" },
          ],
        },
      }),
    );

    // range rules board on the right wall, staging area
    g.add(
      sign({
        w: 1.05,
        h: 0.78,
        pos: [HW - 0.07, 1.92, 3.1],
        rot: [0, -Math.PI / 2, 0],
        frame: plate,
        spec: {
          w: 1024,
          h: 760,
          bg: "#f2efe6",
          fg: "#16181a",
          stripe: true,
          accent: "#14171a",
          lines: [
            { text: "RANGE RULES", size: 96, weight: "800", color: "#d8a324" },
            { text: "1. TREAT EVERY FIREARM AS LOADED", size: 62, weight: "600" },
            { text: "2. KEEP THE MUZZLE DOWNRANGE", size: 62, weight: "600" },
            { text: "3. CLEAR THE LINE BEFORE RETRIEVING TARGETS", size: 54, weight: "600" },
            { text: "4. NO AMMUNITION BEHIND THE FIRING LINE", size: 54, weight: "600" },
            { text: "5. REPORT ALL MALFUNCTIONS TO THE RANGE OFFICER", size: 48, weight: "600", color: "#6b6d70" },
          ],
        },
      }),
    );

    // danger downrange sign at the backstop
    g.add(
      sign({
        w: 1.9,
        h: 0.5,
        pos: [0, 2.06, -24.82],
        rot: [0, 0, 0],
        spec: {
          w: 1024,
          h: 270,
          bg: "#c8261f",
          fg: "#f5f1e8",
          border: true,
          lines: [
            { text: "DANGER — DOWNRANGE", size: 100, weight: "800" },
            { text: "BULLET TRAP  •  KEEP CLEAR", size: 54, weight: "600" },
          ],
        },
      }),
    );

    // painted floor graphics
    g.add(floorDecal("FIRING LINE", 3.4, 0.7, [0, 0.012, ROOM.divider.backZ + 0.44], 0, "#d8a324"));
    const lineMat = new THREE.MeshStandardMaterial({ color: 0xd8a324, roughness: 0.68 });
    const fl = new THREE.Mesh(new THREE.PlaneGeometry(HW * 2 - 0.1, 0.075), lineMat);
    fl.rotation.x = -Math.PI / 2;
    fl.position.set(0, 0.008, ROOM.divider.backZ + 0.16);
    g.add(fl);

    for (const d of [5, 10, 15, 20]) {
      g.add(floorDecal(`${d} M`, 1.1, 0.55, [0, 0.012, -d], 0, "#dedad0"));
      const m = new THREE.Mesh(new THREE.PlaneGeometry(HW * 2 - 0.4, 0.045), new THREE.MeshStandardMaterial({ color: 0xdedad0, roughness: 0.75 }));
      m.rotation.x = -Math.PI / 2;
      m.position.set(0, 0.007, -d + 0.34);
      g.add(m);
    }

    // lane position lines painted downrange
    for (const lc of ROOM.laneCenters) {
      for (const s of [-1, 1]) {
        const m = new THREE.Mesh(
          new THREE.PlaneGeometry(0.04, 22.4),
          new THREE.MeshStandardMaterial({ color: 0xbcb9ad, roughness: 0.78 }),
        );
        m.rotation.x = -Math.PI / 2;
        m.position.set(lc + s * (ROOM.laneWidth / 2 - 0.02), 0.006, -13.0);
        g.add(m);
      }
    }
  }

  private buildDoor() {
    const g = this.group;
    const frame = this.mats.powderCoat("door-frame", 0x2a2e32, 0.5);
    const panel = this.mats.pbr("door-panel", { color: 0x4c5a63, roughness: 0.5, metalness: 0.55 });
    const steel = this.mats.steel();
    const z = ROOM.backZ - 0.06;
    const x = 2.15;
    // recessed door
    g.add(box(1.06, 2.22, 0.1, frame, x, 1.11, z));
    g.add(box(0.94, 2.1, 0.06, panel, x, 1.05, z - 0.06));
    // push bar
    g.add(box(0.86, 0.07, 0.06, steel, x, 1.02, z - 0.12));
    g.add(box(0.04, 0.16, 0.05, steel, x - 0.39, 1.02, z - 0.09));
    g.add(box(0.04, 0.16, 0.05, steel, x + 0.39, 1.02, z - 0.09));
    // hinges
    for (const y of [0.4, 1.8]) g.add(box(0.05, 0.14, 0.05, steel, x - 0.47, y, z - 0.07));
    // exit sign
    const exitTex = sign({
      w: 0.56,
      h: 0.22,
      pos: [x, 2.46, z - 0.03],
      rot: [0, Math.PI, 0],
      emissive: true,
      spec: {
        w: 512,
        h: 200,
        bg: "#0d3b22",
        fg: "#d9ffe4",
        lines: [
          { text: "EXIT", size: 130, weight: "800", color: "#d9ffe4" },
          { text: "STAGING AREA", size: 42, weight: "600", color: "#8fe0a8", spacing: 1.1 },
        ],
      },
    });
    g.add(exitTex);
  }

  private buildSmallProps() {
    const g = this.group;

    // fire extinguisher on the left wall
    const red = this.mats.pbr("extinguisher", { color: 0xa31f1c, roughness: 0.35, metalness: 0.35, envMapIntensity: 0.8 });
    const ext = new THREE.Group();
    ext.add(cyl(0.075, 0.075, 0.42, red, 0, 0, 0, 18, { cast: true }));
    ext.add(cyl(0.05, 0.075, 0.09, red, 0, 0.25, 0, 18));
    ext.add(cyl(0.022, 0.022, 0.07, this.mats.powderCoat("ext-valve", 0x2c2f32, 0.45), 0, 0.32, 0, 10));
    ext.add(box(0.11, 0.018, 0.022, this.mats.powderCoat("ext-handle", 0x2c2f32, 0.45), 0.02, 0.36, 0));
    const hose = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.011, 6, 14, Math.PI * 1.3), this.mats.powderCoat("ext-hose", 0x18191a, 0.8));
    hose.rotation.set(0, Math.PI / 2, 0.4);
    hose.position.set(0.02, 0.36, 0.04);
    ext.add(hose);
    ext.position.set(-HW + 0.11, 0.87, 4.6);
    g.add(ext);
    g.add(box(0.05, 0.05, 0.02, this.mats.steel(), -HW + 0.05, 1.08, 4.6));

    // first aid + eyewash cabinet on the left wall
    g.add(box(0.16, 0.36, 0.28, this.mats.pbr("first-aid", { color: 0xe7e4da, roughness: 0.5 }), -HW + 0.1, 1.6, 3.4, { cast: true }));
    g.add(box(0.01, 0.13, 0.13, this.mats.pbr("first-aid-cross", { color: 0xc8261f, roughness: 0.5 }), -HW + 0.185, 1.6, 3.4));

    // wall-mounted emergency stop / cease-fire beacon by the door
    const beaconRed = this.mats.emissive("beacon", 0xff3b2e, 1.2);
    g.add(box(0.14, 0.2, 0.09, this.mats.powderCoat("beacon-body", 0xc4a022, 0.5), 0.9, 1.55, ROOM.backZ - 0.08, { cast: true }));
    g.add(box(0.1, 0.13, 0.02, beaconRed, 0.9, 1.55, ROOM.backZ - 0.14));
  }
}

/** wall colliders so the character cannot walk through the shell */
export const ROOM_COLLIDERS: BoxCollider[] = [
  { minX: -HW - 1, maxX: -HW, minZ: ROOM.downrangeZ, maxZ: ROOM.backZ },
  { minX: HW, maxX: HW + 1, minZ: ROOM.downrangeZ, maxZ: ROOM.backZ },
  { minX: -HW, maxX: HW, minZ: ROOM.backZ, maxZ: ROOM.backZ + 1 },
  { minX: -HW, maxX: HW, minZ: ROOM.downrangeZ - 1, maxZ: ROOM.downrangeZ },
];
