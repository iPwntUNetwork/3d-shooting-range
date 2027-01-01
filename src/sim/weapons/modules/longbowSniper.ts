import * as THREE from "three";
import { box, cyl } from "../../environment/geo";
import { sharedTextures } from "../../textures";
import type { WeaponModule } from "../types";

/**
 * Bolt action .338 precision rifle.
 *
 * Local -Z is the bore direction, the origin is the top of the pistol grip.
 * One round per trigger press, long barrel, muzzle brake and a real scope -
 * the range's long distance preset is what this is for.
 */
export const longbowSniper: WeaponModule = {
  metadata: {
    id: "longbow-338",
    name: "Longbow .338",
    category: "rifle",
    caliber: ".338 Lapua Magnum",
    version: "1.0.0",
    author: "Ironwood Armory",
    description: "Bolt action precision rifle, 5 round detachable box, 26 inch barrel.",
    tags: ["rifle", "bolt-action", "precision", "range"],
  },

  config: {
    displayName: "Longbow .338",
    fireMode: "single",
    fireRateRpm: 42,
    magazineCapacity: 5,
    reloadTimeMs: 3400,
    rangeMeters: 900,
    projectile: "hitscan",
    holdOffset: { position: [0, -0.004, 0.04], rotation: [0.03, 0.02, 0.03], scale: 1 },
    stowOffset: { position: [0, 0.03, 0], rotation: [0, 0, 0], scale: 1 },
    effects: {
      muzzleFlash: { scale: 1.2, color: 0xffd7a0 },
      tracer: true,
      tracerColor: 0xfff0c8,
      casing: "rifle",
      smoke: 0.95,
      recoil: { kick: 0.11, pitch: 0.5, shake: 0.13 },
      flashLight: 3.4,
      holeRadius: 0.0095,
    },
    audio: { shotId: "sniper", volume: 1, pitch: 1 },
    ui: { icon: "rifle", accent: "#5f7f9a" },
  },

  build(ctx) {
    const g = new THREE.Group();
    const cast = { cast: true, receive: true };
    const brush = ctx.texture("brush", () => sharedTextures().metal.clone());
    brush.repeat.set(1, 1);
    const polymer = ctx.texture("polymer", () => sharedTextures().rubber.clone());
    polymer.repeat.set(3, 3);

    const steel = ctx.own("steel", { color: 0x2a2d31, metalness: 0.92, roughness: 0.36, map: brush, envMapIntensity: 1.05 });
    const bright = ctx.own("bright", { color: 0x9ba2a8, metalness: 1, roughness: 0.24, map: brush, envMapIntensity: 1.25 });
    const chassis = ctx.own("chassis", { color: 0x22282a, roughness: 0.72, metalness: 0.25, map: polymer, bumpMap: polymer, bumpScale: 0.01 });
    const dark = ctx.own("dark", { color: 0x0a0b0c, roughness: 0.7, metalness: 0.35 });
    const glass = ctx.own("glass", { color: 0x0d1a22, metalness: 0.5, roughness: 0.08, emissive: 0x0a2634, emissiveIntensity: 0.25 });
    const reticle = ctx.own("reticle", { color: 0x1a1a1a, emissive: 0xff8c3a, emissiveIntensity: 1.4, roughness: 0.4 });

    /* ---------------- receiver + chassis ---------------- */
    g.add(box(0.044, 0.07, 0.26, steel, 0, 0.016, -0.07, cast));
    g.add(box(0.048, 0.05, 0.16, chassis, 0, -0.012, -0.05, cast));
    // bolt raceway (animated handle)
    g.add(box(0.006, 0.016, 0.09, dark, 0.023, 0.034, -0.02));
    // ejection port
    g.add(box(0.004, 0.022, 0.055, dark, 0.023, 0.03, -0.09));

    /* ---------------- barrel + brake ---------------- */
    const barrel = cyl(0.0135, 0.0165, 0.62, steel, 0, 0.03, -0.44, 16, cast);
    barrel.rotation.x = Math.PI / 2;
    g.add(barrel);
    // fluting suggestion
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      g.add(box(0.004, 0.004, 0.4, bright, Math.cos(a) * 0.014, 0.03 + Math.sin(a) * 0.014, -0.42));
    }
    // muzzle brake with ports
    const brake = cyl(0.021, 0.019, 0.075, bright, 0, 0.03, -0.775, 14, cast);
    brake.rotation.x = Math.PI / 2;
    g.add(brake);
    for (let i = 0; i < 3; i++) {
      g.add(box(0.046, 0.006, 0.008, dark, 0, 0.03, -0.755 - i * 0.018));
    }
    // barrel/target crown
    const crown = new THREE.Mesh(new THREE.TorusGeometry(0.0115, 0.0025, 6, 14), bright);
    crown.position.set(0, 0.03, -0.813);
    crown.rotation.y = 0;
    g.add(crown);

    /* ---------------- scope ---------------- */
    const scope = new THREE.Group();
    scope.name = "scope";
    scope.position.set(0, 0.078, -0.1);
    g.add(scope);
    const tube = cyl(0.019, 0.019, 0.24, steel, 0, 0, 0, 18, cast);
    tube.rotation.x = Math.PI / 2;
    scope.add(tube);
    const bell = cyl(0.026, 0.021, 0.07, steel, 0, 0, -0.135, 18, cast);
    bell.rotation.x = Math.PI / 2;
    scope.add(bell);
    const ocular = cyl(0.023, 0.02, 0.055, steel, 0, 0, 0.135, 18, cast);
    ocular.rotation.x = Math.PI / 2;
    scope.add(ocular);
    // lenses
    const lensFront = new THREE.Mesh(new THREE.CircleGeometry(0.0235, 18), glass);
    lensFront.position.set(0, 0, -0.171);
    lensFront.rotation.y = Math.PI;
    scope.add(lensFront);
    const lensBack = new THREE.Mesh(new THREE.CircleGeometry(0.0205, 18), glass);
    lensBack.position.set(0, 0, 0.163);
    scope.add(lensBack);
    const dot = new THREE.Mesh(new THREE.CircleGeometry(0.0016, 8), reticle);
    dot.position.set(0, 0.004, 0.1645);
    scope.add(dot);
    // rings + turrets
    for (const z of [-0.06, 0.06]) {
      scope.add(box(0.05, 0.036, 0.016, steel, 0, 0, z, cast));
      scope.add(box(0.052, 0.014, 0.02, bright, 0, -0.022, z));
    }
    const elevation = cyl(0.014, 0.014, 0.028, bright, 0, 0.032, 0, 14, cast);
    scope.add(elevation);
    const windage = cyl(0.014, 0.014, 0.026, bright, 0.03, 0, 0, 14, cast);
    windage.rotation.z = Math.PI / 2;
    scope.add(windage);

    /* ---------------- stock, grip, magazine ---------------- */
    const grip = new THREE.Group();
    grip.position.set(0, -0.01, 0.03);
    grip.rotation.x = -0.24;
    g.add(grip);
    grip.add(box(0.034, 0.088, 0.052, chassis, 0, -0.046, 0, cast));
    for (let i = 0; i < 4; i++) grip.add(box(0.036, 0.006, 0.046, dark, 0, -0.062 + i * 0.014, 0));

    const guard = new THREE.Mesh(new THREE.TorusGeometry(0.022, 0.0045, 6, 14), steel);
    guard.rotation.y = Math.PI / 2;
    guard.position.set(0, -0.038, -0.032);
    guard.castShadow = true;
    g.add(guard);
    const trigger = box(0.006, 0.02, 0.007, bright, 0, -0.033, -0.03, cast);
    trigger.rotation.x = 0.2;
    g.add(trigger);

    const mag = new THREE.Group();
    mag.name = "magazine";
    mag.position.set(0, -0.036, -0.085);
    g.add(mag);
    mag.add(box(0.032, 0.075, 0.06, steel, 0, -0.032, 0, cast));
    mag.add(box(0.034, 0.01, 0.064, dark, 0, -0.072, 0));

    const stock = new THREE.Group();
    stock.position.set(0, 0.004, 0.08);
    g.add(stock);
    stock.add(box(0.04, 0.06, 0.14, chassis, 0, 0.004, 0.05, cast));
    stock.add(box(0.044, 0.09, 0.16, chassis, 0, -0.01, 0.17, cast));
    stock.add(box(0.048, 0.1, 0.022, dark, 0, -0.014, 0.256, cast)); // recoil pad
    // adjustable cheek riser
    stock.add(box(0.036, 0.026, 0.12, dark, 0, 0.05, 0.12, cast));
    stock.add(box(0.008, 0.02, 0.008, bright, 0, 0.036, 0.1));
    stock.add(box(0.008, 0.02, 0.008, bright, 0, 0.036, 0.16));

    /* ---------------- bolt handle (animated) ---------------- */
    const bolt = new THREE.Group();
    bolt.name = "bolt";
    bolt.position.set(0.026, 0.03, 0.005);
    g.add(bolt);
    bolt.add(box(0.056, 0.012, 0.014, bright, 0.026, 0, 0, cast));
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.013, 10, 8), dark);
    knob.position.set(0.055, 0, 0);
    bolt.add(knob);

    /* ---------------- bipod ---------------- */
    const bipod = new THREE.Group();
    bipod.name = "bipod";
    bipod.position.set(0, -0.026, -0.5);
    g.add(bipod);
    // clamp that ties the bipod to the barrel
    bipod.add(box(0.03, 0.03, 0.036, steel, 0, 0.012, 0, cast));
    bipod.add(box(0.012, 0.012, 0.012, bright, 0, -0.004, 0));
    for (const sx of [-1, 1]) {
      const leg = box(0.01, 0.13, 0.012, steel, sx * 0.035, -0.06, 0, cast);
      leg.rotation.z = sx * 0.32;
      bipod.add(leg);
      bipod.add(box(0.018, 0.008, 0.03, dark, sx * 0.058, -0.122, 0));
    }

    /* ---------------- nodes ---------------- */
    const muzzle = new THREE.Object3D();
    muzzle.name = "muzzle";
    muzzle.position.set(0, 0.03, -0.815);
    g.add(muzzle);
    const eject = new THREE.Object3D();
    eject.name = "eject";
    eject.position.set(0.03, 0.034, -0.085);
    g.add(eject);

    return g;
  },

  createRuntime(model) {
    const bolt = model.getObjectByName("bolt");
    const mag = model.getObjectByName("magazine");
    return {
      update(_dt, _model, state) {
        if (bolt) {
          // lift, pull back, run forward, drop: one bolt cycle per shot
          const t = state.sinceShot;
          const lift = t < 0.12 ? t / 0.12 : t < 0.75 ? 1 : t < 0.9 ? 1 - (t - 0.75) / 0.15 : 0;
          bolt.rotation.z = -1.15 * Math.max(0, Math.min(1, lift));
          const travel = t > 0.14 && t < 0.62 ? Math.sin(((t - 0.14) / 0.48) * Math.PI) : 0;
          bolt.position.z = 0.005 + 0.085 * travel;
        }
        if (mag) {
          const p = state.reloadProgress;
          mag.position.y = -0.036 - (p > 0 ? Math.sin(p * Math.PI) * 0.03 : 0);
        }
      },
    };
  },
};
