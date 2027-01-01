import * as THREE from "three";
import { box, cyl } from "../../environment/geo";
import { sharedTextures, signTexture, stencilMarkingsTexture } from "../../textures";
import type { WeaponModule } from "../types";

/**
 * Shoulder launched rocket launcher prop (training configuration).
 * Local -Z is the launch direction, the origin is the trigger grip.
 */
export const rocketLauncher: WeaponModule = {
  metadata: {
    id: "rpg-style-launcher",
    name: "Exploding Hitler Launcher",
    category: "launcher",
    caliber: "85 mm training",
    version: "1.2.0",
    author: "Ironwood Armory",
    description: "Recoilless shoulder launcher, inert training configuration. Simulated launch only.",
    tags: ["launcher", "prop", "single-shot"],
  },

  config: {
    displayName: "Exploding Hitler Launcher",
    fireMode: "single",
    fireRateRpm: 28,
    magazineCapacity: 1,
    reloadTimeMs: 3200,
    rangeMeters: 300,
    projectile: "rocket",
    holdOffset: { position: [0, -0.015, 0.06], rotation: [0.02, 0.03, 0.04], scale: 1 },
    stowOffset: { position: [0, 0.03, 0], rotation: [0, 0, 0], scale: 1 },
    effects: {
      muzzleFlash: { scale: 1.0, color: 0xffd9a0 },
      tracer: false,
      casing: "none",
      smoke: 0.9,
      recoil: { kick: 0.075, pitch: 0.09, shake: 0.1 },
      flashLight: 4.0,
      holeRadius: 0.035,
    },
    audio: { shotId: "rocket", volume: 1, pitch: 1 },
    ui: { icon: "launcher", accent: "#7d8c3a" },
  },

  build(ctx) {
    const g = new THREE.Group();
    const cast = { cast: true, receive: true };
    const brush = ctx.texture("brush", () => sharedTextures().metal.clone());
    brush.repeat.set(1, 1);
    const woodTex = ctx.texture("wood", () => sharedTextures().wood.clone());
    woodTex.repeat.set(0.7, 0.7);

    const tubeMat = ctx.own("tube", { color: 0x4a4f42, metalness: 0.72, roughness: 0.5, map: brush, envMapIntensity: 0.75 });
    const darkSteel = ctx.own("dark-steel", { color: 0x23262a, metalness: 0.9, roughness: 0.44, envMapIntensity: 0.8 });
    const wood = ctx.own("wood", { color: 0x8b5a2c, roughness: 0.55, metalness: 0.02, map: woodTex, bumpMap: woodTex, bumpScale: 0.008 });
    const bakelite = ctx.own("bakelite", { color: 0x5e2a1c, roughness: 0.45, metalness: 0.05, envMapIntensity: 0.6 });
    const warhead = ctx.own("warhead", { color: 0x676f4c, metalness: 0.35, roughness: 0.62 });
    const tipMat = ctx.own("tip", { color: 0x9aa0a6, metalness: 1, roughness: 0.3, map: brush, envMapIntensity: 1.1 });
    const yellow = ctx.own("yellow", { color: 0xd8a324, roughness: 0.6, metalness: 0.1 });
    const labelTex = ctx.texture("label", () =>
      signTexture({
        w: 512,
        h: 128,
        bg: "#c9a41c",
        fg: "#17181a",
        lines: [{ text: "TRAINING PROP — INERT", size: 62, weight: "800" }],
      }),
    );
    const labelMat = ctx.own("label", { map: labelTex, roughness: 0.62, metalness: 0.05, envMapIntensity: 0.3 });

    const tubeAreas: THREE.Vector3[] = [];
    void tubeAreas;

    /* ---------------- launch tube ---------------- */
    const tubeY = 0.075;
    const mainTube = cyl(0.045, 0.045, 0.62, tubeMat, 0, tubeY, 0.03, 22, cast);
    mainTube.rotation.x = Math.PI / 2;
    g.add(mainTube);
    // bore interior visible at the rear
    const bore = cyl(0.038, 0.038, 0.02, ctx.own("bore", { color: 0x08090a, roughness: 0.85, metalness: 0.3 }), 0, tubeY, 0.342, 18);
    bore.rotation.x = Math.PI / 2;
    g.add(bore);
    // flared rear nozzle
    const nozzle = cyl(0.048, 0.064, 0.12, tubeMat, 0, tubeY, 0.4, 22, cast);
    nozzle.rotation.x = Math.PI / 2;
    g.add(nozzle);
    // steel reinforcing bands
    for (const z of [-0.02, 0.15, 0.3]) {
      const band = cyl(0.0475, 0.0475, 0.022, darkSteel, 0, tubeY, z, 22, cast);
      band.rotation.x = Math.PI / 2;
      g.add(band);
    }
    // front bell / warhead seating
    const bell = cyl(0.056, 0.046, 0.075, tubeMat, 0, tubeY, -0.3, 22, cast);
    bell.rotation.x = Math.PI / 2;
    g.add(bell);
    // wooden heat shield
    const shield = cyl(0.051, 0.051, 0.2, wood, 0, tubeY, -0.13, 20, cast);
    shield.rotation.x = Math.PI / 2;
    g.add(shield);
    for (const z of [-0.05, -0.21]) {
      const clamp = cyl(0.053, 0.053, 0.012, darkSteel, 0, tubeY, z, 20);
      clamp.rotation.x = Math.PI / 2;
      g.add(clamp);
    }
    // yellow warning band + stencil label
    const warnBand = cyl(0.0468, 0.0468, 0.05, yellow, 0, tubeY, 0.235, 22);
    warnBand.rotation.x = Math.PI / 2;
    g.add(warnBand);
    const label = new THREE.Mesh(new THREE.PlaneGeometry(0.14, 0.035), labelMat);
    label.rotation.y = Math.PI / 2;
    label.position.set(0.0468, tubeY, 0.065);
    g.add(label);
    // a few larger red plus stencils on the sides of the exposed tube
    const stencilTex = ctx.texture("math-stencils", () =>
      stencilMarkingsTexture(["+", "+", "+", "+"]),
    );
    const stencilMat = ctx.own("math-stencils", {
      map: stencilTex,
      transparent: true,
      alphaTest: 0.25,
      roughness: 0.62,
      metalness: 0.05,
      envMapIntensity: 0.3,
    });
    const stencilSleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.0462, 0.0462, 0.144, 24, 1, true), stencilMat);
    stencilSleeve.rotation.x = Math.PI / 2;
    stencilSleeve.position.set(0, tubeY, 0.065);
    g.add(stencilSleeve);

    /* ---------------- warhead ---------------- */
    const warheadGroup = new THREE.Group();
    warheadGroup.name = "warhead";
    g.add(warheadGroup);
    const whCyl = cyl(0.052, 0.052, 0.1, warhead, 0, tubeY, -0.385, 20, cast);
    whCyl.rotation.x = Math.PI / 2;
    warheadGroup.add(whCyl);
    const whCone = new THREE.Mesh(new THREE.ConeGeometry(0.056, 0.17, 20, 1, true), warhead);
    whCone.rotation.x = -Math.PI / 2;
    whCone.position.set(0, tubeY, -0.52);
    whCone.castShadow = true;
    warheadGroup.add(whCone);
    const whTip = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.06, 16), tipMat);
    whTip.rotation.x = -Math.PI / 2;
    whTip.position.set(0, tubeY, -0.63);
    whTip.castShadow = true;
    warheadGroup.add(whTip);
    // sustainer ring
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.053, 0.006, 6, 20), tipMat);
    ring.position.set(0, tubeY, -0.335);
    warheadGroup.add(ring);
    // tail boom inside the tube
    const boom = cyl(0.02, 0.02, 0.12, darkSteel, 0, tubeY, -0.28, 14);
    boom.rotation.x = Math.PI / 2;
    warheadGroup.add(boom);

    /* ---------------- grips & trigger group ---------------- */
    // rear trigger grip (origin)
    const gripMat = bakelite;
    const grip = box(0.034, 0.1, 0.05, gripMat, 0, -0.05, 0.006, cast);
    grip.rotation.x = -0.24;
    g.add(grip);
    // trigger guard + trigger
    const guard = new THREE.Mesh(new THREE.TorusGeometry(0.025, 0.005, 6, 16), darkSteel);
    guard.rotation.y = Math.PI / 2;
    guard.position.set(0, -0.016, -0.05);
    guard.castShadow = true;
    g.add(guard);
    const trigger = box(0.008, 0.03, 0.009, darkSteel, 0, -0.016, -0.046, cast);
    trigger.rotation.x = 0.24;
    g.add(trigger);
    // trigger housing
    g.add(box(0.044, 0.05, 0.13, darkSteel, 0, 0.024, -0.035, cast));
    // front grip (wood)
    const fgrip = box(0.038, 0.095, 0.048, wood, 0, -0.04, -0.15, cast);
    fgrip.rotation.x = -0.12;
    g.add(fgrip);
    // shoulder rest (folded, on the left)
    g.add(box(0.05, 0.075, 0.012, darkSteel, -0.052, 0.03, -0.055, cast));

    /* ---------------- sights ---------------- */
    // ladder sight on the left side of the tube
    g.add(box(0.008, 0.085, 0.03, darkSteel, -0.055, 0.135, -0.1, cast));
    g.add(box(0.03, 0.008, 0.045, darkSteel, -0.055, 0.178, -0.1, cast));
    const notch = box(0.006, 0.01, 0.008, darkSteel, -0.062, 0.185, -0.1);
    g.add(notch);
    // front sight post
    g.add(box(0.008, 0.05, 0.012, darkSteel, 0, 0.145, -0.33, cast));
    g.add(box(0.016, 0.008, 0.012, darkSteel, 0, 0.17, -0.33));

    /* ---------------- nodes ---------------- */
    const muzzle = new THREE.Object3D();
    muzzle.name = "muzzle";
    muzzle.position.set(0, tubeY, -0.67);
    g.add(muzzle);
    const backblast = new THREE.Object3D();
    backblast.name = "backblast";
    backblast.position.set(0, tubeY, 0.47);
    g.add(backblast);

    return g;
  },

  createRuntime(model) {
    const backblast = model.getObjectByName("backblast");
    const warhead = model.getObjectByName("warhead");
    return {
      onFire(ctx) {
        const backPos = new THREE.Vector3();
        if (backblast) backblast.getWorldPosition(backPos);
        else backPos.copy(ctx.muzzle).addScaledVector(ctx.direction, -0.9);
        const backDir = ctx.direction.clone().negate();
        ctx.host.muzzleFlash({
          position: backPos,
          direction: backDir,
          scale: 1.5,
          color: 0xffd2a0,
          light: 2.6,
        });
        ctx.host.smoke(backPos, backDir, 2.4, 0xd7d2c8);
        ctx.host.smoke(backPos.clone().addScaledVector(backDir, 0.5), backDir, 1.6, 0xcfcac0);
        ctx.host.shake(0.07);
        if (warhead) warhead.visible = false;
      },
      update(_dt, _model, state) {
        // the rocket is hidden until the launcher has been reloaded
        if (warhead) warhead.visible = state.reloadProgress > 0.35 || state.sinceShot > 0.6;
      },
    };
  },
};
