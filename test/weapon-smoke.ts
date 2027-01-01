import "../test/dom-stub.mjs";
import * as THREE from "three";
import { MaterialLibrary } from "../src/sim/environment/materials";
import { WeaponManager } from "../src/sim/weapons/WeaponManager";
import { builtInWeapons } from "../src/sim/weapons/modules";
import type { WeaponHost } from "../src/sim/weapons/types";

const mats = new MaterialLibrary(0.6);
const log: string[] = [];
let lastAimFrom: THREE.Vector3 | null = null;

const host: WeaponHost = {
  getAim: (from) => {
    lastAimFrom = from ?? null;
    return { origin: new THREE.Vector3(0, 1.4, 0.5), direction: new THREE.Vector3(0, 0, -1), up: new THREE.Vector3(0, 1, 0) };
  },
  raycast: (o, d, max) => ({ point: o.clone().addScaledVector(d, 12), normal: new THREE.Vector3(0, 0, 1), object: null, distance: Math.min(12, max) }),
  muzzleFlash: () => log.push("flash"),
  tracer: () => log.push("tracer"),
  smoke: () => log.push("smoke"),
  ejectCasing: (_p, _d, kind) => log.push(`casing:${kind}`),
  impact: () => log.push("impact"),
  launchProjectile: () => log.push("rocket"),
  shake: () => undefined,
  playSound: (id) => log.push(`sound:${id}`),
  notify: () => undefined,
};

const mgr = new WeaponManager(host, mats);
for (const mod of builtInWeapons) mgr.register(mod);
for (const inst of mgr.list()) await mgr.load(inst.module.metadata.id);

const scene = new THREE.Scene();
const hand = new THREE.Object3D();
hand.position.set(0.2, 1.3, 0.55);
scene.add(hand);
const rackMount = new THREE.Object3D();
rackMount.position.set(0, 1.6, 8);
scene.add(rackMount);

const out: string[] = [];
out.push(`registered=${mgr.list().length} loaded=${mgr.list().filter((i) => i.loaded).length}`);

// stow everything, then draw the rifle
for (const inst of mgr.list()) mgr.attach(inst.module.metadata.id, rackMount, "stowed");
out.push(`after stow: states=${mgr.list().map((i) => i.state).join(",")}`);

const rifleId = "ak-74-style-rifle";
mgr.attach(rifleId, hand, "held");
out.push(`attach held: active=${mgr.active} state=${mgr.get(rifleId)?.state} ammo=${mgr.get(rifleId)?.ammo} parentIsHand=${mgr.get(rifleId)?.model?.parent === hand}`);

// single press of an automatic weapon should release one round immediately
log.length = 0;
mgr.pressTrigger();
mgr.tick(0.016);
out.push(`auto press: ammo=${mgr.get(rifleId)?.ammo} events=${log.join("|")} aimFromMuzzle=${!!lastAimFrom}`);

// holding the trigger for 1.2 s at 600 rpm -> ~12 more rounds
log.length = 0;
for (let i = 0; i < 75; i++) mgr.tick(0.016);
const rifle = mgr.get(rifleId)!;
out.push(`held 1.2s: ammo=${rifle.ammo} trailEvents=${log.filter((e) => e === "tracer").length} casings=${log.filter((e) => e === "casing:rifle").length}`);
mgr.releaseTrigger();
mgr.tick(0.5);
const ammoAfterRelease = rifle.ammo;
mgr.tick(0.5);
out.push(`released: ammoStable=${rifle.ammo === ammoAfterRelease}`);

// runtime patch: 15 round magazine and semi auto
mgr.update(rifleId, { magazineCapacity: 15, fireMode: "semi", displayName: "AK (patched)" });
out.push(`patched: name=${rifle.config.displayName} cap=${rifle.config.magazineCapacity} mode=${rifle.config.fireMode}`);
log.length = 0;
const before = rifle.ammo;
mgr.pressTrigger();
for (let i = 0; i < 40; i++) mgr.tick(0.016);
out.push(`semi hold 0.64s: fired=${before - rifle.ammo} (expect 1 or 2)`);
mgr.releaseTrigger();

// reload
rifle.ammo = 2;
log.length = 0;
mgr.reload(rifleId);
for (let i = 0; i < 200; i++) mgr.tick(0.016);
out.push(`reload: ammo=${rifle.ammo} sounds=${log.filter((e) => e.startsWith("sound")).join(",")}`);

// pistol: semi auto, slide animation
const pistolId = "desert-eagle-50";
mgr.attach(pistolId, hand, "held");
const pistol = mgr.get(pistolId)!;
const slide = pistol.model?.getObjectByName("slide");
log.length = 0;
const pBefore = pistol.ammo;
mgr.pressTrigger();
mgr.tick(0.008);
const slideOut = slide ? slide.position.z : -1;
for (let i = 0; i < 90; i++) mgr.tick(0.016);
mgr.releaseTrigger();
out.push(`pistol: fired=${pBefore - pistol.ammo} slideTravel=${slideOut.toFixed(4)} events=${[...new Set(log)].join("|")}`);
out.push(`pistol empty auto reload: ammo=${pistol.ammo} reloading=${pistol.reloading}`);

// launcher: single shot, rocket projectile
const launcherId = "rpg-style-launcher";
mgr.attach(launcherId, hand, "held");
const launcher = mgr.get(launcherId)!;
log.length = 0;
mgr.pressTrigger();
mgr.tick(0.016);
out.push(`launcher: ammo=${launcher.ammo} events=${[...new Set(log)].join("|")}`);
mgr.releaseTrigger();
for (let i = 0; i < 130; i++) mgr.tick(0.016);
out.push(`launcher auto reload: ammo=${launcher.ammo} reloading=${launcher.reloading}`);

// detach / unload / remove / re-register
mgr.detach(rifleId);
out.push(`detach: active=${mgr.active} state=${rifle.state} parent=${rifle.model?.parent ? "still-parented" : "none"}`);
mgr.unload(rifleId);
out.push(`unload: loaded=${mgr.get(rifleId)?.loaded} model=${mgr.get(rifleId)?.model} registered=${mgr.list().length}`);
mgr.remove(rifleId);
out.push(`remove: registered=${mgr.list().length} get=${mgr.get(rifleId) === undefined}`);
mgr.register(await import("../src/sim/weapons/modules/akRifle").then((m) => m.akRifle));
out.push(`re-register: registered=${mgr.list().length} version=${mgr.get(rifleId)?.module.metadata.version} loaded=${mgr.get(rifleId)?.loaded}`);

// duplicate registration must fail loudly
let dupError = "none";
try {
  mgr.register(builtInWeapons[0]);
} catch (e) {
  dupError = (e as Error).message.slice(0, 48);
}
out.push(`duplicate guard: ${dupError}`);

console.log(out.join("\n"));
