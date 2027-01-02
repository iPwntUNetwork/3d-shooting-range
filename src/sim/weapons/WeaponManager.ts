import * as THREE from "three";
import type { MaterialLibrary } from "../environment/materials";
import type {
  RaycastHit,
  WeaponBuildContext,
  WeaponConfig,
  WeaponHost,
  WeaponInstance,
  WeaponMaterialOpts,
  WeaponModule,
  WeaponRuntimeState,
} from "./types";

/**
 * Central Weapon Manager.
 *
 * The only component that knows about weapons. It owns registration, asset
 * lifetime, configuration, attachment, simulated firing and effect dispatch.
 * The range environment and the character controller never reference a
 * concrete weapon: they talk to this API only.
 */
export class WeaponManager {
  private modules = new Map<string, WeaponModule>();
  private instances = new Map<string, WeaponInstance>();
  private activeId: string | null = null;
  private owned = new Map<string, { materials: THREE.Material[]; textures: THREE.Texture[] }>();
  private listeners = new Set<() => void>();
  private log: string[] = [];

  constructor(
    private host: WeaponHost,
    private materials: MaterialLibrary,
  ) {}

  /* ------------------------------------------------------------------ */
  /* registry                                                            */
  /* ------------------------------------------------------------------ */

  /**
   * Register a weapon module. Validates the module contract and makes the
   * weapon available to the whole simulator. Safe to call at any time.
   */
  register(module: WeaponModule): void {
    const meta = module?.metadata;
    if (!meta || !meta.id) throw new Error("WeaponManager.register: module.metadata.id is required");
    if (typeof module.build !== "function") throw new Error(`WeaponManager.register: [${meta.id}] build() is required`);
    if (!module.config || !module.config.fireMode) throw new Error(`WeaponManager.register: [${meta.id}] config is required`);
    if (this.modules.has(meta.id)) throw new Error(`WeaponManager.register: duplicate weapon id "${meta.id}"`);

    this.modules.set(meta.id, module);
    this.instances.set(meta.id, {
      module,
      config: structuredCloneConfig(module.config),
      model: null,
      muzzle: null,
      eject: null,
      runtime: null,
      loaded: false,
      ammo: module.config.magazineCapacity,
      reloading: false,
      reloadTimer: 0,
      sinceShot: 99,
      triggerHeld: false,
      state: "unloaded",
      mount: null,
      basePos: new THREE.Vector3(),
      baseRot: new THREE.Euler(),
      recoil: 0,
    });
    this.pushLog(`registered ${meta.id} v${meta.version}`);
    this.emit();
  }

  /** Build the model for a registered weapon (idempotent). */
  async load(id: string): Promise<WeaponInstance> {
    const inst = this.require(id);
    if (inst.loaded && inst.model) return inst;
    const ctx = this.buildContext(id);
    const model = await inst.module.build(ctx);
    model.name = `weapon:${id}`;
    model.visible = false;
    model.traverse((o) => {
      o.frustumCulled = true;
    });
    inst.model = model;
    inst.muzzle = model.getObjectByName("muzzle") ?? null;
    inst.eject = model.getObjectByName("eject") ?? null;
    inst.runtime = inst.module.createRuntime ? inst.module.createRuntime(model, ctx) : null;
    inst.loaded = true;
    inst.ammo = inst.config.magazineCapacity;
    inst.state = "unloaded";
    this.pushLog(`loaded ${id}`);
    this.emit();
    return inst;
  }

  /** Dispose the model but keep the weapon registered. */
  unload(id: string): void {
    const inst = this.instances.get(id);
    if (!inst || !inst.model) return;
    this.detach(id);
    inst.runtime?.dispose?.();
    inst.runtime = null;
    const model = inst.model;
    model.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) m.geometry.dispose();
    });
    model.removeFromParent();
    const own = this.owned.get(id);
    if (own) {
      own.materials.forEach((m) => m.dispose());
      own.textures.forEach((t) => t.dispose());
    }
    this.owned.delete(id);
    inst.model = null;
    inst.muzzle = null;
    inst.eject = null;
    inst.loaded = false;
    inst.reloading = false;
    inst.state = "unloaded";
    inst.mount = null;
    if (this.activeId === id) this.activeId = null;
    this.pushLog(`unloaded ${id}`);
    this.emit();
  }

  /** Remove a weapon from the simulator entirely. The range keeps running. */
  remove(id: string): void {
    this.unload(id);
    this.modules.delete(id);
    this.instances.delete(id);
    this.pushLog(`removed ${id}`);
    if (this.activeId === id) this.selectNext();
    this.emit();
  }

  /** Patch the live configuration of a weapon (deep merge). */
  update(id: string, patch: Partial<WeaponConfig>): WeaponInstance {
    const inst = this.require(id);
    inst.config = mergeConfig(inst.config, patch);
    if (inst.ammo > inst.config.magazineCapacity) inst.ammo = inst.config.magazineCapacity;
    // re-apply the mount transform in case the offsets changed
    if (inst.mount && inst.model) {
      const off = inst.state === "held" ? inst.config.holdOffset : inst.config.stowOffset;
      inst.basePos.fromArray(off.position);
      inst.baseRot.fromArray(off.rotation);
      inst.model.position.copy(inst.basePos);
      inst.model.rotation.copy(inst.baseRot);
      inst.model.scale.setScalar(off.scale ?? 1);
    }
    this.emit();
    return inst;
  }

  /** The weapon currently in the character's hands, if any. */
  select(id: string | null): boolean {
    if (id === null) {
      this.activeId = null;
      this.emit();
      return true;
    }
    const inst = this.instances.get(id);
    if (!inst || !inst.loaded) return false;
    this.activeId = id;
    this.pushLog(`selected ${id}`);
    this.emit();
    return true;
  }

  selectNext(): void {
    const loaded = this.list().filter((i) => i.loaded);
    if (!loaded.length) {
      this.activeId = null;
      this.emit();
      return;
    }
    const idx = loaded.findIndex((i) => i.module.metadata.id === this.activeId);
    this.activeId = loaded[(idx + 1) % loaded.length].module.metadata.id;
    this.emit();
  }

  get(id: string): WeaponInstance | undefined {
    return this.instances.get(id);
  }

  list(): WeaponInstance[] {
    return [...this.instances.values()];
  }

  getActive(): WeaponInstance | null {
    return this.activeId ? this.instances.get(this.activeId) ?? null : null;
  }

  get active(): string | null {
    return this.activeId;
  }

  get versionLog(): string[] {
    return [...this.log].slice(-20);
  }

  /* ------------------------------------------------------------------ */
  /* attachment                                                          */
  /* ------------------------------------------------------------------ */

  /**
   * Parent a loaded weapon to any mount (character hand, equipment rack, bench).
   * mode "held" applies `config.holdOffset`, "stowed" applies `config.stowOffset`.
   */
  attach(id: string, mount: THREE.Object3D, mode: "held" | "stowed" = "held"): boolean {
    const inst = this.instances.get(id);
    if (!inst || !inst.model) return false;
    const model = inst.model;
    if (model.parent) model.parent.remove(model);
    const off = mode === "held" ? inst.config.holdOffset : inst.config.stowOffset;
    inst.basePos.fromArray(off.position);
    inst.baseRot.fromArray(off.rotation);
    model.position.copy(inst.basePos);
    model.rotation.copy(inst.baseRot);
    model.scale.setScalar(off.scale ?? 1);
    model.visible = true;
    mount.add(model);
    inst.mount = mount;
    inst.state = mode;
    if (mode === "held") {
      this.activeId = id;
      inst.triggerHeld = false;
      inst.sinceShot = 99;
    }
    this.emit();
    return true;
  }

  detach(id: string): void {
    const inst = this.instances.get(id);
    if (!inst || !inst.model) return;
    inst.model.removeFromParent();
    inst.model.position.copy(inst.basePos);
    inst.model.rotation.copy(inst.baseRot);
    inst.mount = null;
    inst.triggerHeld = false;
    if (inst.state === "held") inst.state = "stowed";
    if (this.activeId === id) this.activeId = null;
    this.emit();
  }

  /* ------------------------------------------------------------------ */
  /* simulated firing                                                    */
  /* ------------------------------------------------------------------ */

  pressTrigger(): void {
    const inst = this.getActive();
    if (!inst || !inst.model || inst.state !== "held") return;
    inst.triggerHeld = true;
    if (inst.config.fireMode === "auto") this.fire(inst);
    else this.fire(inst);
  }

  releaseTrigger(): void {
    const inst = this.getActive();
    if (inst) inst.triggerHeld = false;
  }

  reload(id?: string): void {
    const inst = id ? this.instances.get(id) : this.getActive();
    if (!inst || !inst.loaded) return;
    if (inst.reloading || inst.ammo >= inst.config.magazineCapacity) return;
    inst.reloading = true;
    inst.reloadTimer = inst.config.reloadTimeMs / 1000;
    this.host.playSound("reload", { volume: 0.5, position: this.mountPosition(inst) });
    this.emit();
  }

  /** advance simulated weapon state (called every frame by the simulator) */
  tick(dt: number): void {
    for (const inst of this.instances.values()) {
      if (!inst.loaded || !inst.model) continue;
      inst.sinceShot += dt;

      if (inst.reloading) {
        inst.reloadTimer -= dt;
        if (inst.reloadTimer <= 0) {
          inst.reloading = false;
          inst.reloadTimer = 0;
          inst.ammo = inst.config.magazineCapacity;
          this.emit();
        }
      }

      // automatic fire
      if (
        inst.triggerHeld &&
        inst.config.fireMode === "auto" &&
        !inst.reloading &&
        inst.sinceShot >= 60 / inst.config.fireRateRpm
      ) {
        this.fire(inst);
      }

      // an empty weapon in hand is reloaded once the shooter pauses
      if (
        inst.state === "held" &&
        !inst.reloading &&
        inst.ammo <= 0 &&
        inst.sinceShot > 0.55 &&
        inst.config.magazineCapacity > 0
      ) {
        this.reload(inst.module.metadata.id);
      }

      // generic recoil spring
      if (inst.recoil > 0) {
        inst.recoil = Math.max(0, inst.recoil - dt * 8.5);
        const r = inst.recoil * inst.recoil;
        const eff = inst.config.effects.recoil;
        inst.model.position.z = inst.basePos.z + eff.kick * r;
        inst.model.rotation.x = inst.baseRot.x + eff.pitch * r;
      } else {
        inst.model.position.z = inst.basePos.z;
        inst.model.rotation.x = inst.baseRot.x;
      }

      if (inst.runtime) {
        const st: WeaponRuntimeState = {
          sinceShot: inst.sinceShot,
          ammo: inst.ammo,
          capacity: inst.config.magazineCapacity,
          triggerHeld: inst.triggerHeld,
          reloadProgress: inst.reloading
            ? 1 - inst.reloadTimer / Math.max(0.01, inst.config.reloadTimeMs / 1000)
            : 0,
          attached: inst.mount !== null,
          stowed: inst.state === "stowed",
        };
        inst.runtime.update?.(dt, inst.model, st);
      }
    }
  }

  private fire(inst: WeaponInstance): void {
    const model = inst.model;
    if (!model) return;
    if (inst.triggerHeld && inst.config.fireMode !== "auto") {
      // semi automatic: one shot per press
    }
    const interval = 60 / inst.config.fireRateRpm;
    if (inst.sinceShot < interval) return;
    if (inst.reloading) return;
    if (inst.ammo <= 0) {
      if (inst.sinceShot > 0.25) {
        this.host.playSound("dry", { volume: 0.4, position: this.mountPosition(inst) });
        inst.sinceShot = 0;
        this.reload(inst.module.metadata.id);
      }
      return;
    }

    const cfg = inst.config;

    // bore exit first, then ask the host where that bore should be pointed
    const muzzle = new THREE.Vector3();
    (inst.muzzle ?? model).getWorldPosition(muzzle);
    const aim = this.host.getAim(muzzle);
    const dir = aim.direction.clone().normalize();
    const up = aim.up.clone().normalize();
    const right = new THREE.Vector3().crossVectors(dir, up).normalize();

    const ejectPos = new THREE.Vector3();
    if (inst.eject) inst.eject.getWorldPosition(ejectPos);
    else ejectPos.copy(muzzle).addScaledVector(dir, -0.08);

    const hit = this.host.raycast(muzzle, dir, cfg.rangeMeters);
    const isRocket = cfg.projectile === "rocket";

    this.host.muzzleFlash({
      position: muzzle,
      direction: dir,
      scale: cfg.effects.muzzleFlash.scale,
      color: cfg.effects.muzzleFlash.color,
      light: cfg.effects.flashLight,
    });

    if (cfg.effects.tracer && !isRocket) {
      this.host.tracer(muzzle.clone().addScaledVector(dir, 0.04), hit.point, cfg.effects.tracerColor ?? 0xffd28a);
    }

    if (isRocket) {
      // Slow enough that the (saluting) projectile is actually readable: at
      // 52 m/s it crossed a 7 m lane in about 0.13 s and was just a blur.
      this.host.launchProjectile(muzzle.clone().addScaledVector(dir, 0.25), dir, {
        speed: 16,
        range: cfg.rangeMeters,
        trailColor: 0x9aa2ab,
      });
    } else {
      this.host.impact(hit, dir, cfg.effects.holeRadius);
    }

    if (cfg.effects.smoke > 0) this.host.smoke(muzzle, dir, cfg.effects.smoke);
    if (cfg.effects.casing !== "none") this.host.ejectCasing(ejectPos, dir, cfg.effects.casing);

    this.host.shake(cfg.effects.recoil.shake);
    this.host.playSound(cfg.audio.shotId, { volume: cfg.audio.volume, pitch: cfg.audio.pitch, position: muzzle });

    inst.recoil = 1;
    inst.ammo -= 1;
    inst.sinceShot = 0;

    inst.runtime?.onFire?.({
      weaponId: inst.module.metadata.id,
      model,
      muzzle,
      direction: dir,
      up,
      right,
      hit,
      host: this.host,
      config: cfg,
    });

    // every pellet / projectile of this pull has been resolved
    this.host.shotResolved?.();

    this.emit();
  }

  /* ------------------------------------------------------------------ */
  /* build context & helpers                                             */
  /* ------------------------------------------------------------------ */

  private buildContext(id: string): WeaponBuildContext {
    const own: { materials: THREE.Material[]; textures: THREE.Texture[] } = { materials: [], textures: [] };
    this.owned.set(id, own);
    const matCache = new Map<string, THREE.MeshStandardMaterial>();
    const texCache = new Map<string, THREE.Texture>();

    return {
      materials: this.materials,
      own: (key: string, opts: WeaponMaterialOpts) => {
        const hit = matCache.get(key);
        if (hit) return hit;
        const m = new THREE.MeshStandardMaterial({
          color: opts.color ?? 0xffffff,
          roughness: opts.roughness ?? 0.5,
          metalness: opts.metalness ?? 0,
          map: opts.map ?? null,
          bumpMap: opts.bumpMap ?? null,
          bumpScale: opts.bumpScale ?? 0.01,
          emissive: opts.emissive ?? 0x000000,
          emissiveIntensity: opts.emissiveIntensity ?? 0,
          transparent: opts.transparent ?? false,
          alphaTest: opts.alphaTest ?? 0,
          depthWrite: opts.depthWrite ?? true,
          side: opts.side ?? THREE.FrontSide,
        });
        m.envMapIntensity = opts.envMapIntensity ?? 0.9;
        matCache.set(key, m);
        own.materials.push(m);
        return m;
      },
      texture: (key: string, factory: () => THREE.Texture) => {
        const hit = texCache.get(key);
        if (hit) return hit;
        const t = factory();
        texCache.set(key, t);
        own.textures.push(t);
        return t;
      },
    };
  }

  private require(id: string): WeaponInstance {
    const inst = this.instances.get(id);
    if (!inst) throw new Error(`WeaponManager: unknown weapon id "${id}"`);
    return inst;
  }

  private mountPosition(inst: WeaponInstance): THREE.Vector3 | undefined {
    if (!inst.model) return undefined;
    return inst.model.getWorldPosition(new THREE.Vector3());
  }

  private pushLog(line: string): void {
    this.log.push(`${new Date().toISOString().slice(11, 19)}  ${line}`);
    if (this.log.length > 60) this.log.shift();
  }

  /* ------------------------------------------------------------------ */
  /* subscriptions                                                       */
  /* ------------------------------------------------------------------ */

  subscribe(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private emit(): void {
    this.host.notify();
    this.listeners.forEach((fn) => fn());
  }

  dispose(): void {
    for (const id of [...this.instances.keys()]) this.unload(id);
    this.modules.clear();
    this.instances.clear();
    this.listeners.clear();
  }
}

/* ------------------------------------------------------------------ */
/* config helpers                                                      */
/* ------------------------------------------------------------------ */

function cloneConfig(c: WeaponConfig): WeaponConfig {
  return JSON.parse(JSON.stringify(c)) as WeaponConfig;
}

const structuredCloneConfig = cloneConfig;

function mergeConfig(base: WeaponConfig, patch: Partial<WeaponConfig>): WeaponConfig {
  const next = cloneConfig(base);
  const deep = (target: Record<string, unknown>, src: Record<string, unknown>) => {
    for (const k of Object.keys(src)) {
      const v = src[k];
      const cur = target[k];
      if (v && typeof v === "object" && !Array.isArray(v) && cur && typeof cur === "object" && !Array.isArray(cur)) {
        deep(cur as Record<string, unknown>, v as Record<string, unknown>);
      } else if (v !== undefined) {
        target[k] = Array.isArray(v) ? [...v] : v;
      }
    }
  };
  deep(next as unknown as Record<string, unknown>, patch as unknown as Record<string, unknown>);
  return next;
}

export type { RaycastHit };
