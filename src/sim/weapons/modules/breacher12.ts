import * as THREE from "three";
import { box, cyl } from "../../environment/geo";
import { sharedTextures } from "../../textures";
import type { WeaponModule } from "../types";

/**
 * Pump action 12 gauge.
 *
 * Local -Z is the bore direction, the origin is the top of the pistol grip.
 * The manager fires the centre pellet; the rest of the pattern is thrown from
 * the module's own onFire hook, which is what the multi-ray spool on the host
 * exists for.
 */
export const breacher12: WeaponModule = {
  metadata: {
    id: "breacher-12",
    name: "Breacher 12 Gauge",
    category: "shotgun",
    caliber: "12 ga. 00 buck",
    version: "1.0.0",
    author: "Ironwood Armory",
    description: "Pump action shotgun, 6 round tube, 8 pellet 00 buck pattern.",
    tags: ["shotgun", "pump", "range"],
  },

  config: {
    displayName: "Breacher 12 ga.",
    fireMode: "semi",
    fireRateRpm: 72,
    magazineCapacity: 6,
    reloadTimeMs: 2900,
    rangeMeters: 70,
    projectile: "hitscan",
    holdOffset: { position: [0, -0.006, 0.03], rotation: [0.02, 0.02, 0.04], scale: 1 },
    stowOffset: { position: [0, 0.03, 0], rotation: [0, 0, 0], scale: 1 },
    effects: {
      muzzleFlash: { scale: 1.5, color: 0xffb877 },
      tracer: false,
      casing: "rifle",
      smoke: 1.2,
      recoil: { kick: 0.09, pitch: 0.32, shake: 0.11 },
      flashLight: 4.2,
      holeRadius: 0.016,
    },
    audio: { shotId: "shotgun", volume: 1, pitch: 1 },
    ui: { icon: "shotgun", accent: "#c2691f" },
  },

  build(ctx) {
    const g = new THREE.Group();
    const cast = { cast: true, receive: true };
    const brush = ctx.texture("brush", () => sharedTextures().metal.clone());
    brush.repeat.set(1, 1);
    const woodTex = ctx.texture("wood", () => sharedTextures().wood.clone());
    woodTex.repeat.set(0.7, 0.7);
    const rubber = ctx.texture("rubber", () => sharedTextures().rubber.clone());
    rubber.repeat.set(2, 2);

    const steel = ctx.own("steel", { color: 0x2e3236, metalness: 0.92, roughness: 0.38, map: brush, envMapIntensity: 1.0 });
    const bright = ctx.own("bright", { color: 0x9aa0a6, metalness: 1, roughness: 0.26, map: brush, envMapIntensity: 1.2 });
    const timber = ctx.own("timber", { color: 0x7d4f27, roughness: 0.56, metalness: 0.02, map: woodTex, bumpMap: woodTex, bumpScale: 0.01, envMapIntensity: 0.5 });
    const polymer = ctx.own("polymer", { color: 0x15171a, roughness: 0.82, metalness: 0.05, map: rubber, bumpMap: rubber, bumpScale: 0.01 });
    const dark = ctx.own("dark", { color: 0x0a0b0c, roughness: 0.7, metalness: 0.35 });

    /* ---------------- receiver ---------------- */
    g.add(box(0.046, 0.075, 0.2, steel, 0, 0.018, -0.07, cast));
    // ejection port
    g.add(box(0.004, 0.026, 0.062, dark, 0.024, 0.03, -0.06));
    // loading gate underneath
    g.add(box(0.03, 0.006, 0.05, bright, 0, -0.02, -0.05));
    // trigger housing + guard
    g.add(box(0.038, 0.03, 0.1, steel, 0, -0.026, -0.045, cast));
    const guard = new THREE.Mesh(new THREE.TorusGeometry(0.024, 0.005, 6, 16), steel);
    guard.rotation.y = Math.PI / 2;
    guard.position.set(0, -0.042, -0.038);
    guard.castShadow = true;
    g.add(guard);
    const trigger = box(0.007, 0.022, 0.008, bright, 0, -0.036, -0.036, cast);
    trigger.rotation.x = 0.24;
    g.add(trigger);

    /* ---------------- barrel + magazine tube ---------------- */
    const barrel = cyl(0.0165, 0.0165, 0.56, steel, 0, 0.04, -0.45, 16, cast);
    barrel.rotation.x = Math.PI / 2;
    g.add(barrel);
    // vent rib
    for (let i = 0; i < 9; i++) g.add(box(0.007, 0.005, 0.058, bright, 0, 0.058, -0.21 - i * 0.058));
    const bead = new THREE.Mesh(new THREE.SphereGeometry(0.0045, 8, 6), bright);
    bead.position.set(0, 0.064, -0.7);
    g.add(bead);
    // tube magazine under the barrel
    const tube = cyl(0.0145, 0.0145, 0.44, steel, 0, 0.002, -0.39, 14, cast);
    tube.rotation.x = Math.PI / 2;
    g.add(tube);
    g.add(box(0.026, 0.026, 0.03, steel, 0, 0.002, -0.61, cast)); // tube cap
    // barrel clamp joining tube and barrel
    g.add(box(0.042, 0.045, 0.022, steel, 0, 0.02, -0.58, cast));

    /* ---------------- pump forend (animated) ---------------- */
    const pump = new THREE.Group();
    pump.name = "pump";
    g.add(pump);
    pump.add(box(0.05, 0.05, 0.18, timber, 0, 0.015, -0.34, cast));
    for (let i = 0; i < 6; i++) {
      pump.add(box(0.052, 0.042, 0.006, dark, 0, 0.015, -0.27 - i * 0.026));
    }

    /* ---------------- stock + grip ---------------- */
    const grip = new THREE.Group();
    grip.position.set(0, -0.006, 0.03);
    grip.rotation.x = -0.22;
    g.add(grip);
    grip.add(box(0.036, 0.082, 0.056, polymer, 0, -0.046, -0.005, cast));
    for (let i = 0; i < 5; i++) grip.add(box(0.038, 0.006, 0.05, dark, 0, -0.064 + i * 0.012, -0.005));

    const stock = new THREE.Group();
    stock.name = "stock";
    stock.position.set(0, 0.004, 0.045);
    stock.rotation.x = 0.06;
    g.add(stock);
    // wrist runs forward into the receiver so the stock reads as one piece
    stock.add(box(0.04, 0.062, 0.16, timber, 0, 0.002, 0.055, cast));
    const buttBody = box(0.042, 0.088, 0.14, timber, 0, -0.008, 0.175, cast);
    buttBody.rotation.x = -0.05;
    stock.add(buttBody);
    stock.add(box(0.046, 0.098, 0.02, polymer, 0, -0.012, 0.248, cast)); // recoil pad
    stock.add(box(0.02, 0.02, 0.03, bright, 0, 0.026, 0.12)); // sling loop

    /* ---------------- sights ---------------- */
    // rear ghost ring on the receiver
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.012, 0.0025, 6, 14), bright);
    ring.position.set(0, 0.062, -0.02);
    g.add(ring);

    /* ---------------- nodes ---------------- */
    const muzzle = new THREE.Object3D();
    muzzle.name = "muzzle";
    muzzle.position.set(0, 0.04, -0.735);
    g.add(muzzle);
    const eject = new THREE.Object3D();
    eject.name = "eject";
    eject.position.set(0.026, 0.032, -0.055);
    g.add(eject);

    return g;
  },

  createRuntime(model) {
    const pump = model.getObjectByName("pump");
    return {
      onFire(ctx) {
        // the rest of the 00 buck pattern, on top of the centre pellet the
        // manager already fired
        const pellets = 7;
        const spread = 0.05; // radians, roughly a 1 m pattern at 10 m
        for (let i = 0; i < pellets; i++) {
          const yaw = (Math.random() - 0.5) * 2 * spread;
          const pitch = (Math.random() - 0.5) * 2 * spread;
          const dir = ctx.direction
            .clone()
            .addScaledVector(ctx.right, Math.tan(yaw))
            .addScaledVector(ctx.up, Math.tan(pitch))
            .normalize();
          const hit = ctx.host.raycast(ctx.muzzle, dir, ctx.config.rangeMeters);
          ctx.host.impact(hit, dir, ctx.config.effects.holeRadius * 0.8);
        }
        ctx.host.playSound("dry", { volume: 0.5, pitch: 0.6, position: ctx.muzzle });
      },

      update(_dt, _model, state) {
        if (!pump) return;
        // pump cycle: rack back hard, then run forward, once per shot
        const t = state.sinceShot;
        const cycle = t < 0.14 ? t / 0.14 : t < 0.42 ? 1 - (t - 0.14) / 0.28 : 0;
        pump.position.z = 0.05 * Math.max(0, cycle);
      },
    };
  },
};
