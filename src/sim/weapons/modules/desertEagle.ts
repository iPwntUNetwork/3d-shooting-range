import * as THREE from "three";
import { box, cyl } from "../../environment/geo";
import { sharedTextures } from "../../textures";
import type { WeaponModule } from "../types";

/**
 * Desert Eagle .50 style handgun.
 * Self contained module: model, materials, animation and configuration.
 * Local -Z is the bore direction, the origin is the top of the grip.
 */
export const desertEagle: WeaponModule = {
  metadata: {
    id: "desert-eagle-50",
    name: "Desert Eagle .50",
    category: "handgun",
    caliber: ".50 AE",
    version: "1.2.0",
    author: "Ironwood Armory",
    description: "Gas operated, rotating bolt semi-automatic pistol. Large frame, heavy slide.",
    tags: ["handgun", "semi-auto", "range"],
  },

  config: {
    displayName: "Desert Eagle .50",
    fireMode: "semi",
    fireRateRpm: 240,
    magazineCapacity: 9,
    reloadTimeMs: 1750,
    rangeMeters: 220,
    projectile: "hitscan",
    holdOffset: { position: [0, 0.004, 0.012], rotation: [0.03, 0, 0.02], scale: 1 },
    stowOffset: { position: [0, -0.015, 0], rotation: [0, 0, 0], scale: 1 },
    effects: {
      muzzleFlash: { scale: 0.6, color: 0xffcf85 },
      tracer: true,
      tracerColor: 0xffc46b,
      casing: "pistol",
      smoke: 0.55,
      recoil: { kick: 0.05, pitch: 0.2, shake: 0.05 },
      flashLight: 2.4,
      holeRadius: 0.011,
    },
    audio: { shotId: "pistol", volume: 0.9, pitch: 1 },
    ui: { icon: "handgun", accent: "#c9a227" },
  },

  build(ctx) {
    const g = new THREE.Group();
    const brush = ctx.texture("brush", () => sharedTextures().metal.clone());
    brush.repeat.set(1, 1);
    const polymer = ctx.texture("polymer", () => sharedTextures().rubber.clone());
    polymer.repeat.set(3, 3);

    const slideMat = ctx.own("slide", { color: 0x35393e, metalness: 0.95, roughness: 0.3, map: brush, envMapIntensity: 1.15 });
    const steel = ctx.own("steel", { color: 0x9aa1a8, metalness: 1, roughness: 0.24, map: brush, envMapIntensity: 1.3 });
    const frameMat = ctx.own("frame", { color: 0x1d2024, metalness: 0.8, roughness: 0.44, envMapIntensity: 0.8 });
    const gripMat = ctx.own("grip", { color: 0x14161a, roughness: 0.88, metalness: 0.06, map: polymer, bumpMap: polymer, bumpScale: 0.012 });
    const darkMat = ctx.own("dark", { color: 0x0b0c0e, roughness: 0.7, metalness: 0.4 });
    const dotMat = ctx.own("dot", { color: 0x1a1a1a, emissive: 0xff7b1c, emissiveIntensity: 1.6, roughness: 0.4 });
    const cast = { cast: true, receive: true };

    /* ---------------- frame & grip ---------------- */
    g.add(box(0.036, 0.032, 0.21, frameMat, 0, 0.007, -0.062, cast));
    // dust cover under the barrel
    g.add(box(0.03, 0.016, 0.13, frameMat, 0, 0.026, -0.108, cast));
    // accessory rail slots
    for (let i = 0; i < 4; i++) g.add(box(0.034, 0.006, 0.012, darkMat, 0, 0.017, -0.052 - i * 0.028));

    const grip = new THREE.Group();
    grip.position.set(0, 0.004, 0.012);
    grip.rotation.x = -0.2;
    g.add(grip);
    grip.add(box(0.042, 0.088, 0.068, frameMat, 0, -0.048, 0, cast));
    // textured side panels
    for (const sx of [-1, 1]) {
      const panel = box(0.006, 0.076, 0.062, gripMat, sx * 0.0225, -0.048, 0, cast);
      grip.add(panel);
    }
    grip.add(box(0.046, 0.012, 0.074, darkMat, 0, -0.094, 0, cast)); // magazine base plate
    grip.add(box(0.028, 0.006, 0.05, steel, 0, -0.101, 0)); // base plate core

    // beavertail / back strap
    const tang = box(0.038, 0.022, 0.05, frameMat, 0, 0.026, 0.048, cast);
    tang.rotation.x = 0.35;
    g.add(tang);
    // hammer
    const hammer = box(0.012, 0.022, 0.014, steel, 0, 0.05, 0.045, cast);
    hammer.rotation.x = -0.35;
    g.add(hammer);

    // trigger guard & trigger
    const guard = new THREE.Mesh(new THREE.TorusGeometry(0.027, 0.0055, 6, 18), frameMat);
    guard.rotation.y = Math.PI / 2;
    guard.position.set(0, -0.022, -0.052);
    guard.scale.set(1, 1, 0.8);
    guard.castShadow = true;
    g.add(guard);
    const trigger = box(0.008, 0.026, 0.009, darkMat, 0, -0.012, -0.05, cast);
    trigger.rotation.x = 0.28;
    g.add(trigger);

    /* ---------------- slide assembly (animated) ---------------- */
    const slide = new THREE.Group();
    slide.name = "slide";
    g.add(slide);
    slide.add(box(0.04, 0.05, 0.252, slideMat, 0, 0.055, -0.068, cast));
    // top rib
    slide.add(box(0.022, 0.007, 0.24, slideMat, 0, 0.082, -0.068, cast));
    // slide serrations
    for (let i = 0; i < 7; i++) {
      for (const sx of [-1, 1]) {
        const z = 0.0 + i * 0.009;
        slide.add(box(0.0025, 0.036, 0.005, darkMat, sx * 0.0205, 0.05, z));
      }
    }
    // ejection port
    slide.add(box(0.006, 0.02, 0.05, darkMat, 0.0205, 0.066, -0.03));
    // sights
    slide.add(box(0.026, 0.011, 0.013, darkMat, 0, 0.089, 0.038, cast));
    slide.add(box(0.032, 0.006, 0.009, darkMat, 0, 0.084, 0.038));
    slide.add(box(0.008, 0.013, 0.009, darkMat, 0, 0.09, -0.184, cast));
    const dot = new THREE.Mesh(new THREE.SphereGeometry(0.0028, 8, 6), dotMat);
    dot.position.set(0, 0.094, -0.181);
    slide.add(dot);

    // barrel with muzzle brake
    const barrel = cyl(0.0145, 0.0145, 0.085, steel, 0, 0.055, -0.2, 18, cast);
    barrel.rotation.x = Math.PI / 2;
    slide.add(barrel);
    slide.add(box(0.03, 0.036, 0.048, slideMat, 0, 0.058, -0.216, cast));
    for (let i = 0; i < 3; i++) {
      slide.add(box(0.031, 0.007, 0.008, darkMat, 0, 0.074, -0.222 + i * 0.012));
    }
    // barrel crown
    const crown = new THREE.Mesh(new THREE.TorusGeometry(0.0135, 0.003, 6, 16), steel);
    crown.position.set(0, 0.055, -0.2405);
    slide.add(crown);

    // bore exit node
    const muzzle = new THREE.Object3D();
    muzzle.name = "muzzle";
    muzzle.position.set(0, 0.055, -0.246);
    g.add(muzzle);
    // ejection port node
    const eject = new THREE.Object3D();
    eject.name = "eject";
    eject.position.set(0.03, 0.072, -0.03);
    g.add(eject);

    return g;
  },

  createRuntime(model) {
    const slide = model.getObjectByName("slide");
    return {
      update(_dt, _model, state) {
        if (!slide) return;
        const t = state.sinceShot;
        // slide reciprocates fast and locks back briefly
        const travel = 0.03 * Math.exp(-t * 22) * (t < 0.35 ? 1 : 0);
        slide.position.z = Math.min(0.03, travel);
      },
    };
  },
};
