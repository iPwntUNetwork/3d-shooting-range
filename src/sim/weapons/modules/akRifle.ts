import * as THREE from "three";
import { box, cyl } from "../../environment/geo";
import { sharedTextures } from "../../textures";
import type { WeaponModule } from "../types";

/**
 * AK style rifle.
 * Local -Z is the bore direction, the origin is the top of the pistol grip.
 */
export const akRifle: WeaponModule = {
  metadata: {
    id: "ak-74-style-rifle",
    name: "AK-Style Rifle",
    category: "rifle",
    caliber: "5.45×39 mm",
    version: "1.4.0",
    author: "Ironwood Armory",
    description: "Long stroke gas piston, rotating bolt carbine with laminated wood furniture.",
    tags: ["rifle", "full-auto", "range"],
  },

  config: {
    displayName: "AK-Style Rifle",
    fireMode: "auto",
    fireRateRpm: 600,
    magazineCapacity: 30,
    reloadTimeMs: 2400,
    rangeMeters: 400,
    projectile: "hitscan",
    holdOffset: { position: [0, -0.004, 0.035], rotation: [0.02, 0.03, 0.05], scale: 1 },
    stowOffset: { position: [0, 0.02, 0], rotation: [0, 0, 0], scale: 1 },
    effects: {
      muzzleFlash: { scale: 0.9, color: 0xffc46b },
      tracer: true,
      tracerColor: 0xffb347,
      casing: "rifle",
      smoke: 0.7,
      recoil: { kick: 0.035, pitch: 0.07, shake: 0.04 },
      flashLight: 3.2,
      holeRadius: 0.0075,
    },
    audio: { shotId: "rifle", volume: 0.95, pitch: 1 },
    ui: { icon: "rifle", accent: "#b5722c" },
  },

  build(ctx) {
    const g = new THREE.Group();
    const cast = { cast: true, receive: true };
    const brush = ctx.texture("brush", () => sharedTextures().metal.clone());
    brush.repeat.set(1, 1);
    const woodTex = ctx.texture("wood", () => sharedTextures().wood.clone());
    woodTex.repeat.set(0.6, 0.6);

    const steel = ctx.own("steel", { color: 0x2b2e32, metalness: 0.92, roughness: 0.42, map: brush, envMapIntensity: 0.95 });
    const steelBright = ctx.own("steel-bright", { color: 0x8b9198, metalness: 1, roughness: 0.28, map: brush, envMapIntensity: 1.15 });
    const wood = ctx.own("wood", { color: 0x9c6a36, roughness: 0.52, metalness: 0.03, map: woodTex, bumpMap: woodTex, bumpScale: 0.008, envMapIntensity: 0.55 });
    const bakelite = ctx.own("bakelite", { color: 0x6b2f1f, roughness: 0.42, metalness: 0.08, envMapIntensity: 0.7 });
    const dark = ctx.own("dark", { color: 0x0a0b0c, roughness: 0.75, metalness: 0.3 });

    /* ---------------- receiver ---------------- */
    g.add(box(0.046, 0.072, 0.25, steel, 0, 0.034, -0.075, cast));
    // stamped ribs and rivets
    for (const z of [-0.02, -0.09, -0.17]) {
      for (const sx of [-1, 1]) g.add(box(0.002, 0.012, 0.012, steelBright, sx * 0.024, 0.03, z));
    }
    // dust cover
    const cover = cyl(0.031, 0.031, 0.236, steel, 0, 0.073, -0.072, 16, cast);
    cover.rotation.x = Math.PI / 2;
    cover.scale.set(1, 1, 0.78);
    g.add(cover);
    for (const z of [-0.03, -0.1, -0.17]) {
      const rib = new THREE.Mesh(new THREE.TorusGeometry(0.0305, 0.0035, 5, 14), steel);
      rib.rotation.y = Math.PI / 2;
      rib.position.set(0, 0.073, z);
      g.add(rib);
    }
    // rear sight block + leaf
    g.add(box(0.038, 0.026, 0.06, steel, 0, 0.1, -0.165, cast));
    const leaf = box(0.03, 0.008, 0.075, steel, 0, 0.115, -0.19, cast);
    leaf.rotation.x = -0.07;
    g.add(leaf);
    const leafNotch = box(0.008, 0.004, 0.008, dark, 0, 0.119, -0.157);
    g.add(leafNotch);
    // receiver rear trunnion
    g.add(box(0.044, 0.05, 0.02, steel, 0, 0.035, 0.052, cast));

    /* ---------------- furniture ---------------- */
    // stock, angled slightly
    const stock = new THREE.Group();
    stock.position.set(0, 0.03, 0.06);
    stock.rotation.x = -0.09;
    g.add(stock);
    stock.add(box(0.04, 0.062, 0.075, steel, 0, 0, 0.02, cast)); // trunnion collar
    stock.add(box(0.042, 0.075, 0.16, wood, 0, -0.012, 0.135, cast));
    stock.add(box(0.046, 0.11, 0.075, wood, 0, -0.022, 0.245, cast));
    stock.add(box(0.05, 0.122, 0.014, steel, 0, -0.024, 0.288, cast)); // butt plate
    // sling swivel
    const swivel = new THREE.Mesh(new THREE.TorusGeometry(0.012, 0.003, 5, 12), steelBright);
    swivel.rotation.y = Math.PI / 2;
    swivel.position.set(-0.026, -0.04, 0.24);
    stock.add(swivel);

    // pistol grip at the origin
    const grip = new THREE.Group();
    grip.position.set(0, 0.0, 0.006);
    g.add(grip);
    const gripMesh = box(0.036, 0.1, 0.052, bakelite, 0, -0.05, 0.012, cast);
    gripMesh.rotation.x = -0.26;
    grip.add(gripMesh);

    // trigger guard & trigger
    const guard = new THREE.Mesh(new THREE.TorusGeometry(0.024, 0.005, 6, 16), steel);
    guard.rotation.y = Math.PI / 2;
    guard.position.set(0, -0.014, -0.052);
    guard.castShadow = true;
    g.add(guard);
    const trigger = box(0.008, 0.028, 0.009, dark, 0, -0.014, -0.048, cast);
    trigger.rotation.x = 0.22;
    g.add(trigger);
    // magazine release lever
    g.add(box(0.008, 0.03, 0.008, steelBright, 0, -0.008, -0.085));

    /* ---------------- curved magazine ---------------- */
    const magRoot = new THREE.Group();
    magRoot.position.set(0, 0.004, -0.1);
    g.add(magRoot);
    let chain: THREE.Object3D = magRoot;
    for (let i = 0; i < 4; i++) {
      const seg = new THREE.Group();
      if (i > 0) seg.position.y = -0.062;
      seg.rotation.x = 0.15;
      chain.add(seg);
      seg.add(box(0.032, 0.066, 0.078, steel, 0, -0.033, 0, cast));
      // pressing ribs on the side
      for (const sx of [-1, 1]) seg.add(box(0.002, 0.05, 0.02, steelBright, sx * 0.017, -0.033, 0.012));
      chain = seg;
    }
    const magFloor = box(0.036, 0.012, 0.082, steel, 0, -0.068, 0, cast);
    magFloor.rotation.x = 0.12;
    chain.add(magFloor);

    /* ---------------- handguard & gas system ---------------- */
    // lower handguard
    g.add(box(0.056, 0.062, 0.2, wood, 0, 0.033, -0.3, cast));
    g.add(box(0.06, 0.03, 0.14, wood, 0, 0.012, -0.3, cast));
    for (let i = 0; i < 4; i++) g.add(box(0.058, 0.004, 0.006, dark, 0, 0.03, -0.24 - i * 0.04));
    // upper handguard over the gas tube
    const gasTube = cyl(0.014, 0.014, 0.19, steel, 0, 0.092, -0.275, 14, cast);
    gasTube.rotation.x = Math.PI / 2;
    g.add(gasTube);
    g.add(box(0.04, 0.044, 0.155, wood, 0, 0.092, -0.285, cast));
    // handguard retainers
    g.add(box(0.06, 0.024, 0.014, steel, 0, 0.058, -0.4, cast));
    g.add(box(0.05, 0.022, 0.014, steel, 0, 0.092, -0.2, cast));
    // gas block
    g.add(box(0.032, 0.056, 0.038, steel, 0, 0.078, -0.418, cast));
    const gasPort = new THREE.Mesh(new THREE.TorusGeometry(0.015, 0.006, 6, 14), steel);
    gasPort.rotation.y = Math.PI / 2;
    gasPort.position.set(0, 0.04, -0.434);
    g.add(gasPort);

    /* ---------------- barrel & muzzle ---------------- */
    const barrel = cyl(0.0105, 0.0105, 0.235, steel, 0, 0.038, -0.505, 16, cast);
    barrel.rotation.x = Math.PI / 2;
    g.add(barrel);
    // front sight block with protective ears
    g.add(box(0.026, 0.05, 0.032, steel, 0, 0.062, -0.6, cast));
    const post = cyl(0.0035, 0.0035, 0.022, steelBright, 0, 0.088, -0.6, 8, cast);
    g.add(post);
    for (const sx of [-1, 1]) g.add(box(0.006, 0.03, 0.016, steel, sx * 0.013, 0.088, -0.6, cast));
    g.add(box(0.022, 0.016, 0.05, steel, 0, 0.052, -0.615, cast));
    // muzzle device
    const brake = cyl(0.017, 0.017, 0.056, steel, 0, 0.038, -0.63, 16, cast);
    brake.rotation.x = Math.PI / 2;
    g.add(brake);
    g.add(box(0.024, 0.016, 0.03, dark, 0, 0.052, -0.645));
    g.add(box(0.024, 0.016, 0.03, dark, 0, 0.024, -0.645));
    const crown = new THREE.Mesh(new THREE.TorusGeometry(0.0125, 0.003, 6, 14), steelBright);
    crown.position.set(0, 0.038, -0.658);
    g.add(crown);

    // sling loop on the handguard
    const swivel2 = new THREE.Mesh(new THREE.TorusGeometry(0.012, 0.003, 5, 12), steelBright);
    swivel2.rotation.y = Math.PI / 2;
    swivel2.position.set(-0.032, 0.05, -0.33);
    g.add(swivel2);

    /* ---------------- bolt carrier (animated) ---------------- */
    const bolt = new THREE.Group();
    bolt.name = "bolt";
    g.add(bolt);
    bolt.add(box(0.014, 0.016, 0.06, steelBright, 0.033, 0.06, -0.075, cast));
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.011, 12, 10), steelBright);
    knob.position.set(0.046, 0.062, -0.045);
    knob.castShadow = true;
    bolt.add(knob);
    bolt.add(box(0.03, 0.03, 0.05, steelBright, 0, 0.062, -0.02, cast));

    // muzzle & ejection nodes
    const muzzle = new THREE.Object3D();
    muzzle.name = "muzzle";
    muzzle.position.set(0, 0.038, -0.664);
    g.add(muzzle);
    const eject = new THREE.Object3D();
    eject.name = "eject";
    eject.position.set(0.035, 0.075, -0.06);
    g.add(eject);

    return g;
  },

  createRuntime(model) {
    const bolt = model.getObjectByName("bolt");
    let baseZ = 0;
    if (bolt) baseZ = bolt.position.z;
    return {
      update(_dt, _model, state) {
        if (!bolt) return;
        const t = state.sinceShot;
        const travel = state.triggerHeld ? Math.min(0.055, 0.055 * Math.exp(-t * 26) + 0.02) : 0.055 * Math.exp(-t * 24);
        bolt.position.z = baseZ + Math.max(0, travel);
      },
    };
  },
};
