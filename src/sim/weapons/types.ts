import type * as THREE from "three";
import type { MaterialLibrary } from "../environment/materials";

/**
 * WEAPON MODULE INTERFACE
 * =======================
 * A weapon module is a self contained description of one weapon. It owns its
 * model, materials, textures, animation references, default configuration,
 * metadata and version. It knows nothing about the shooting range, the
 * character, the HUD or the renderer.
 *
 * To add a weapon:
 *   1. create `modules/<yourWeapon>.ts` exporting a `WeaponModule`
 *   2. call `weaponManager.register(yourWeapon)` before or after the range
 *      has started - the facility keeps working either way
 *   3. no other file needs to change
 *
 * Requirements for `build()`:
 *   - return a THREE.Group whose local -Z axis is the barrel direction
 *   - the origin (0,0,0) must be the grip / hand position
 *   - include a child named "muzzle" (empty Object3D at the bore exit)
 *   - optionally include children named "eject" (ejection port) and
 *     "backblast" (rear exhaust, launchers)
 */

export type Vec3Tuple = [number, number, number];

export interface WeaponMetadata {
  /** globally unique id, lower-kebab-case, e.g. "desert-eagle-50" */
  id: string;
  name: string;
  category: "handgun" | "rifle" | "shotgun" | "smg" | "launcher" | "other";
  caliber: string;
  /** semantic version of the weapon module */
  version: string;
  author?: string;
  description?: string;
  tags?: string[];
}

export interface WeaponConfig {
  displayName: string;
  fireMode: "semi" | "auto" | "single";
  /** rounds per minute */
  fireRateRpm: number;
  magazineCapacity: number;
  reloadTimeMs: number;
  /** maximum simulated projectile travel, metres */
  rangeMeters: number;
  projectile: "hitscan" | "rocket";
  /** transform applied when the weapon is attached to the hand mount */
  holdOffset: { position: Vec3Tuple; rotation: Vec3Tuple; scale?: number };
  /** transform applied when the weapon is stowed on a rack mount */
  stowOffset: { position: Vec3Tuple; rotation: Vec3Tuple; scale?: number };
  /** socket used to parent the weapon once it has been fired */
  effects: {
    muzzleFlash: { scale: number; color: number };
    tracer: boolean;
    tracerColor?: number;
    casing: "none" | "pistol" | "rifle" | "rocket";
    smoke: number;
    recoil: { kick: number; pitch: number; shake: number };
    /** intensity of the short lived light at the muzzle */
    flashLight: number;
    /** radius of the bullet hole decal, metres */
    holeRadius: number;
  };
  audio: { shotId: string; volume: number; pitch?: number };
  ui: { icon: string; accent: string };
}

export interface WeaponBuildContext {
  /** shared range material library - read only, do not mutate */
  materials: MaterialLibrary;
  /** creates a weapon-owned cached material (disposed when unloaded) */
  own: (key: string, opts: WeaponMaterialOpts) => THREE.MeshStandardMaterial;
  /** creates a weapon-owned canvas texture, disposed when unloaded */
  texture: (key: string, factory: () => THREE.Texture) => THREE.Texture;
}

export interface WeaponMaterialOpts {
  color?: THREE.ColorRepresentation;
  roughness?: number;
  metalness?: number;
  map?: THREE.Texture | null;
  bumpMap?: THREE.Texture | null;
  bumpScale?: number;
  emissive?: THREE.ColorRepresentation;
  emissiveIntensity?: number;
  envMapIntensity?: number;
  transparent?: boolean;
  alphaTest?: number;
  depthWrite?: boolean;
  side?: THREE.Side;
}

/** read-only snapshot handed to module animation hooks every frame */
export interface WeaponRuntimeState {
  sinceShot: number;
  ammo: number;
  capacity: number;
  triggerHeld: boolean;
  /** 0..1 while reloading, otherwise 0 */
  reloadProgress: number;
  attached: boolean;
  stowed: boolean;
}

export interface WeaponRuntime {
  /** per-frame animation hook (slides, bolts, spinners, ...) */
  update?(dt: number, model: THREE.Group, state: WeaponRuntimeState): void;
  /** extra behaviour triggered the moment a round is released */
  onFire?(ctx: WeaponFireContext): void;
  dispose?(): void;
}

export interface WeaponFireContext {
  weaponId: string;
  model: THREE.Group;
  /** world space bore exit at the moment of firing */
  muzzle: THREE.Vector3;
  direction: THREE.Vector3;
  up: THREE.Vector3;
  right: THREE.Vector3;
  hit: RaycastHit;
  host: WeaponHost;
  config: WeaponConfig;
}

export interface WeaponModule {
  metadata: WeaponMetadata;
  config: WeaponConfig;
  build(ctx: WeaponBuildContext): THREE.Group | Promise<THREE.Group>;
  createRuntime?(model: THREE.Group, ctx: WeaponBuildContext): WeaponRuntime;
}

/* ------------------------------------------------------------------ */
/* host bridge: implemented by the simulator, consumed by the manager  */
/* ------------------------------------------------------------------ */

export interface RaycastHit {
  point: THREE.Vector3;
  normal: THREE.Vector3;
  object: THREE.Object3D | null;
  distance: number;
  /** surface UV of the impact when the host can supply one (paper targets) */
  uv?: THREE.Vector2 | null;
}

export interface MuzzleFlashSpec {
  position: THREE.Vector3;
  direction: THREE.Vector3;
  scale: number;
  color: number;
  light: number;
}

export interface WeaponHost {
  /**
   * Current aim ray. When `from` is supplied (the muzzle) the host should
   * converge the direction on the point the camera is aimed at, so that
   * shots land on the crosshair in a third person view.
   */
  getAim(from?: THREE.Vector3): { origin: THREE.Vector3; direction: THREE.Vector3; up: THREE.Vector3 };
  raycast(origin: THREE.Vector3, direction: THREE.Vector3, maxDistance: number): RaycastHit;
  muzzleFlash(spec: MuzzleFlashSpec): void;
  tracer(from: THREE.Vector3, to: THREE.Vector3, color: number): void;
  smoke(position: THREE.Vector3, direction: THREE.Vector3, amount: number, color?: number): void;
  ejectCasing(position: THREE.Vector3, direction: THREE.Vector3, kind: "pistol" | "rifle" | "rocket"): void;
  impact(hit: RaycastHit, direction: THREE.Vector3, holeRadius: number): void;
  launchProjectile(position: THREE.Vector3, direction: THREE.Vector3, spec: RocketSpec): void;
  shake(amount: number): void;
  playSound(soundId: string, opts?: { volume?: number; pitch?: number; position?: THREE.Vector3 }): void;
  /** weapon state changed: ammo, reload, selection, attachment */
  notify(): void;
  /** one trigger pull fully resolved, all pellets accounted for */
  shotResolved?(): void;
}

export interface RocketSpec {
  speed: number;
  range: number;
  trailColor: number;
}

export type WeaponInstanceState = "unloaded" | "stowed" | "held";

export interface WeaponInstance {
  module: WeaponModule;
  config: WeaponConfig;
  model: THREE.Group | null;
  muzzle: THREE.Object3D | null;
  eject: THREE.Object3D | null;
  runtime: WeaponRuntime | null;
  loaded: boolean;
  ammo: number;
  reloading: boolean;
  reloadTimer: number;
  sinceShot: number;
  triggerHeld: boolean;
  state: WeaponInstanceState;
  mount: THREE.Object3D | null;
  /** base transform on the current mount, used for recoil offsets */
  basePos: THREE.Vector3;
  baseRot: THREE.Euler;
  /** 0..1 generic recoil spring state */
  recoil: number;
}
