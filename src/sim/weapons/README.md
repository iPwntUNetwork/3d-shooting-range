# Weapon system — plug-and-play API

The weapon system is completely independent from the shooting range, the
character and the HUD. Nothing in `environment/`, `character/` or the UI
references a concrete weapon: they only talk to `WeaponManager` and to the
public `WeaponModule` interface.

## Adding a weapon

1. Create `src/sim/weapons/modules/<yourWeapon>.ts` and export a `WeaponModule`.
2. Register it. Either add it to `builtInWeapons` in `modules/index.ts`, or
   register it at runtime:

```ts
await sim.registerWeapon(myWeapon);          // register + load + stow on the rack

// or drive the manager directly
weaponManager.register(myWeapon);            // validate + add to the registry
await weaponManager.load("my-weapon");       // build the model
weaponManager.update("my-weapon", { magazineCapacity: 15, fireRateRpm: 300 });
weaponManager.select("my-weapon");           // make it the active weapon
weaponManager.attach("my-weapon", mount, "held" | "stowed");
weaponManager.detach("my-weapon");
weaponManager.unload("my-weapon");           // dispose the model, keep the module
weaponManager.remove("my-weapon");           // forget the module entirely
weaponManager.get("my-weapon");
```

The range keeps running while weapons are registered, unloaded or removed.

## Module contract

```ts
export const myWeapon: WeaponModule = {
  metadata: {
    id: "my-weapon",              // unique, kebab-case
    name: "My Weapon",
    category: "handgun",          // handgun | rifle | launcher | other
    caliber: "9×19 mm",
    version: "1.0.0",
  },
  config: { /* see types.ts → WeaponConfig */ },
  build(ctx) {
    // ctx.own(key, opts) -> weapon-owned material (disposed on unload)
    // ctx.texture(key, factory) -> weapon-owned texture (disposed on unload)
    // ctx.materials -> shared range material library (read only)
    const group = new THREE.Group();  // origin at the grip, -Z is the bore
    // ... add meshes ...
    const muzzle = new THREE.Object3D();
    muzzle.name = "muzzle";           // required: bore exit
    group.add(muzzle);
    return group;
  },
  createRuntime(model) {
    return {
      update(dt, model, state) { /* animate slides, bolts, spinners ... */ },
      onFire(ctx) { /* extra effects, backblast, projectile behaviour ... */ },
    };
  },
};
```

### Required model conventions

| Node / rule | Meaning |
| --- | --- |
| origin `(0,0,0)` | the grip, where the hand holds the weapon |
| local `-Z` | barrel / launch direction |
| child named `muzzle` | bore exit used for flashes, tracers and projectiles |
| child named `eject` (optional) | ejection port for simulated casings |
| child named `backblast` (optional) | rear exhaust (launchers) |

### Runtime hooks

`createRuntime(model)` may return `update(dt, model, state)` and
`onFire(ctx)`. `state` is a read-only snapshot: `sinceShot`, `ammo`, `capacity`,
`triggerHeld`, `reloadProgress`, `attached`, `stowed`.

### Configuration

Everything the simulator needs to know about firing behaviour is data:
`fireMode`, `fireRateRpm`, `magazineCapacity`, `reloadTimeMs`, `rangeMeters`,
`projectile` (`hitscan` or `rocket`), `holdOffset`, `stowOffset`, effect scales,
recoil, audio profile and UI hints. `weaponManager.update(id, patch)` deep
merges a patch at runtime, so weapons can be re-configured without touching
code.

## Host bridge

The manager performs no rendering itself. It calls a `WeaponHost` supplied by
the simulator: `getAim`, `raycast`, `muzzleFlash`, `tracer`, `smoke`,
`ejectCasing`, `impact`, `launchProjectile`, `shake`, `playSound`, `notify`.
Swap the host and the same weapon modules run in a different game or test rig.

## GLB / GLTF assets

`build()` may be asynchronous, so a module can return a loaded GLB model:

```ts
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

export const glbRifle: WeaponModule = {
  metadata: { id: "glb-rifle", name: "GLB Rifle", category: "rifle", caliber: "5.56", version: "1.0.0" },
  config: { /* ... */ },
  async build(ctx) {
    const gltf = await new GLTFLoader().loadAsync("/weapons/rifle.glb");
    const root = gltf.scene;
    // orient so the bore points down local -Z and the grip sits at the origin
    root.rotation.y = Math.PI;
    root.updateMatrixWorld(true);
    const bounds = new THREE.Box3().setFromObject(root);
    const grip = bounds.min.clone().setY(bounds.min.y + (bounds.max.y - bounds.min.y) * 0.42);
    root.position.sub(grip);

    const muzzle = new THREE.Object3D();
    muzzle.name = "muzzle";
    muzzle.position.set(0, grip.y * 0 + 0.04, bounds.min.z);
    root.add(muzzle);
    return root;
  },
};
```

The manager disposes every geometry it owns when the weapon is unloaded, and
every material or texture created through `ctx.own()` / `ctx.texture()`.
