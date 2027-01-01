import * as THREE from "three";
import { box, cyl } from "../../environment/geo";
import { sharedTextures } from "../../textures";
import type { WeaponModule } from "../types";

/**
 * Compact 9 mm submachine gun.
 *
 * Local -Z is the bore direction, the origin is the top of the pistol grip.
 * Fast, light recoil, high rate: the counterpart to the AK's slow thump.
 */
export const compactSmg: WeaponModule = {
  metadata: {
    id: "compact-smg-9",
    name: "Compact SMG",
    category: "smg",
    caliber: "9×19 mm",
    version: "1.0.0",
    author: "Ironwood Armory",
    description: "Closed bolt, straight blowback subgun with a folding wire stock.",
    tags: ["smg", "full-auto", "range"],
  },

  config: {
    displayName: "9mm Compact SMG",
    fireMode: "auto",
    fireRateRpm: 880,
    magazineCapacity: 30,
    reloadTimeMs: 2100,
    rangeMeters: 180,
    projectile: "hitscan",
    holdOffset: { position: [0, -0.002, 0.026], rotation: [0.02, 0.02, 0.02], scale: 1 },
    stowOffset: { position: [0, 0.02, 0], rotation: [0, 0, 0], scale: 1 },
    effects: {
      muzzleFlash: { scale: 0.55, color: 0xffc98a },
      tracer: true,
      tracerColor: 0xffcf92,
      casing: "pistol",
      smoke: 0.45,
      recoil: { kick: 0.018, pitch: 0.045, shake: 0.022 },
      flashLight: 2.2,
      holeRadius: 0.0062,
    },
    audio: { shotId: "smg", volume: 0.8, pitch: 1.08 },
    ui: { icon: "smg", accent: "#7d8f5a" },
  },

  build(ctx) {
    const g = new THREE.Group();
    const cast = { cast: true, receive: true };
    const brush = ctx.texture("brush", () => sharedTextures().metal.clone());
    brush.repeat.set(1.4, 1.4);
    const rubber = ctx.texture("rubber", () => sharedTextures().rubber.clone());
    rubber.repeat.set(3, 3);

    const steel = ctx.own("steel", { color: 0x30353a, metalness: 0.9, roughness: 0.4, map: brush, envMapIntensity: 0.95 });
    const bright = ctx.own("bright", { color: 0x8f959c, metalness: 1, roughness: 0.3, map: brush, envMapIntensity: 1.15 });
    const polymer = ctx.own("polymer", { color: 0x181b1e, roughness: 0.85, metalness: 0.04, map: rubber, bumpMap: rubber, bumpScale: 0.008 });
    const dark = ctx.own("dark", { color: 0x0a0b0c, roughness: 0.72, metalness: 0.3 });

    /* ---------------- receiver ---------------- */
    g.add(box(0.042, 0.062, 0.185, steel, 0, 0.016, -0.06, cast));
    // top rail
    for (let i = 0; i < 7; i++) g.add(box(0.03, 0.006, 0.008, dark, 0, 0.05, -0.11 + i * 0.016));
    // ejection port
    g.add(box(0.004, 0.022, 0.05, dark, 0.022, 0.026, -0.05));
    // handguard
    g.add(box(0.046, 0.05, 0.085, polymer, 0, 0.014, -0.19, cast));
    for (let i = 0; i < 4; i++) g.add(box(0.048, 0.007, 0.012, dark, 0, 0.014, -0.16 - i * 0.02));

    /* ---------------- barrel ---------------- */
    const barrel = cyl(0.0105, 0.0105, 0.16, bright, 0, 0.028, -0.28, 14, cast);
    barrel.rotation.x = Math.PI / 2;
    g.add(barrel);
    // thread protector / muzzle collar
    g.add(box(0.026, 0.026, 0.026, steel, 0, 0.028, -0.356, cast));
    // front sight hood
    const hood = new THREE.Mesh(new THREE.TorusGeometry(0.011, 0.0028, 6, 12), steel);
    hood.position.set(0, 0.05, -0.33);
    g.add(hood);
    g.add(box(0.005, 0.018, 0.006, dark, 0, 0.044, -0.33));

    /* ---------------- grip, trigger, magazine ---------------- */
    const grip = new THREE.Group();
    grip.position.set(0, -0.008, 0.028);
    grip.rotation.x = -0.2;
    g.add(grip);
    grip.add(box(0.034, 0.086, 0.05, polymer, 0, -0.044, 0, cast));
    for (let i = 0; i < 4; i++) grip.add(box(0.036, 0.006, 0.044, dark, 0, -0.06 + i * 0.014, 0));

    const guard = new THREE.Mesh(new THREE.TorusGeometry(0.021, 0.0045, 6, 14), steel);
    guard.rotation.y = Math.PI / 2;
    guard.position.set(0, -0.038, -0.03);
    guard.castShadow = true;
    g.add(guard);
    const trigger = box(0.006, 0.02, 0.007, bright, 0, -0.033, -0.028, cast);
    trigger.rotation.x = 0.22;
    g.add(trigger);

    const mag = new THREE.Group();
    mag.name = "magazine";
    mag.position.set(0, -0.03, -0.075);
    mag.rotation.x = -0.06;
    g.add(mag);
    mag.add(box(0.028, 0.13, 0.038, steel, 0, -0.07, 0, cast));
    for (let i = 0; i < 5; i++) mag.add(box(0.03, 0.006, 0.04, dark, 0, -0.03 - i * 0.024, 0));
    mag.add(box(0.032, 0.012, 0.044, dark, 0, -0.138, 0, cast));

    /* ---------------- charging handle + folding stock ---------------- */
    const charging = new THREE.Group();
    charging.name = "charging";
    charging.position.set(0.026, 0.034, -0.02);
    charging.add(box(0.018, 0.012, 0.016, bright, 0.006, 0, 0, cast));
    g.add(charging);

    const stockMount = box(0.036, 0.05, 0.03, steel, 0, 0.008, 0.045, cast);
    g.add(stockMount);
    // folded wire stock, lying along the left side of the receiver
    for (const sy of [-0.018, 0.018]) {
      const rail = box(0.012, 0.014, 0.22, bright, -0.028, 0.016 + sy, 0.16, cast);
      g.add(rail);
    }
    g.add(box(0.016, 0.062, 0.016, bright, -0.028, 0.016, 0.27, cast)); // butt plate

    /* ---------------- nodes ---------------- */
    const muzzle = new THREE.Object3D();
    muzzle.name = "muzzle";
    muzzle.position.set(0, 0.028, -0.372);
    g.add(muzzle);
    const eject = new THREE.Object3D();
    eject.name = "eject";
    eject.position.set(0.026, 0.03, -0.045);
    g.add(eject);

    return g;
  },

  createRuntime(model) {
    const charging = model.getObjectByName("charging");
    const mag = model.getObjectByName("magazine");
    return {
      update(_dt, _model, state) {
        if (charging) {
          // fast, short bolt stroke - the gun runs at ~14 rounds a second
          charging.position.z = -0.02 + 0.026 * Math.exp(-state.sinceShot * 40);
        }
        if (mag) {
          // magazine rocks slightly while reloading
          const p = state.reloadProgress;
          mag.rotation.x = -0.06 + (p > 0 ? Math.sin(p * Math.PI) * 0.12 : 0);
        }
      },
    };
  },
};
