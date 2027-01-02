import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { ROOM } from "./config";
import { MaterialLibrary } from "./environment/materials";
import { Room, ROOM_COLLIDERS } from "./environment/Room";
import { Lane } from "./environment/Lane";
import { EquipmentRack } from "./environment/EquipmentRack";
import type { BoxCollider, Interactable } from "./environment/types";
import { Character } from "./character/Character";
import { Effects } from "./effects/Effects";
import { AudioManager } from "./audio/AudioManager";
import { WeaponManager } from "./weapons/WeaponManager";
import { builtInWeapons } from "./weapons/modules";
import type { RaycastHit, WeaponHost } from "./weapons/types";
import { Scoreboard } from "./environment/Scoreboard";
import {
  QUAL_SHOTS,
  QualificationCourse,
  scoreAtUV,
  type QualResult,
  type QualShotRecord,
} from "./scoring/Qualification";

export type WeaponPlace = "rack" | "bench" | "hand";

export interface UiWeapon {
  id: string;
  name: string;
  category: string;
  icon: string;
  accent: string;
  ammo: number;
  capacity: number;
  reloading: boolean;
  place: WeaponPlace;
  version: string;
}

/** live state of a qualification string, for the HUD */
export interface UiQual {
  phase: "running" | "finished";
  laneIndex: number;
  distance: number;
  shots: number;
  max: number;
  score: number;
  hits: number;
  /** points of the most recent round, null when it missed */
  last: number | null;
}

export interface UiQualBest {
  score: number;
  badge: string;
  colour: string;
  distance: number;
  groupMm: number;
}

export interface UiState {
  ready: boolean;
  loading: string;
  promptLabel: string | null;
  promptDetail: string | null;
  heldId: string | null;
  weapons: UiWeapon[];
  laneDistances: number[];
  message: string | null;
  touch: boolean;
  muted: boolean;
  atRack: boolean;
  ammo: number;
  capacity: number;
  reloading: boolean;
  qual: UiQual | null;
  qualResult: QualResult | null;
  qualBest: UiQualBest | null;
}

/** ring colour: the deeper the ring, the warmer the payout */
function scoreColour(shot: QualShotRecord): number {
  if (shot.head) return 0x7ee0a3;
  if (shot.points >= 10) return 0xffd166;
  if (shot.points >= 9) return 0xffb545;
  if (shot.points >= 8) return 0xe8a33c;
  if (shot.points >= 7) return 0xc98a3a;
  return 0x8b9198;
}

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const damp = (a: number, b: number, rate: number, dt: number) => a + (b - a) * Math.min(1, rate * dt);

function angleDelta(from: number, to: number): number {
  let d = (to - from) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

/**
 * The simulator: owns the renderer, the range, the character, the camera and
 * the interaction layer. Weapons are only ever touched through WeaponManager.
 */
export class Simulator {
  /* ---------------- three.js core ---------------- */
  private renderer!: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera!: THREE.PerspectiveCamera;
  private envRT: THREE.WebGLRenderTarget | null = null;
  private keyLight!: THREE.DirectionalLight;
  private mats!: MaterialLibrary;

  /* ---------------- facility ---------------- */
  private room!: Room;
  private lanes: Lane[] = [];
  private rack!: EquipmentRack;
  private character!: Character;
  private colliders: BoxCollider[] = [];
  private bulletTargets: THREE.Object3D[] = [];

  /* ---------------- systems ---------------- */
  private effects!: Effects;
  private audio = new AudioManager();
  private weapons!: WeaponManager;

  /* ---------------- player ---------------- */
  private pos = new THREE.Vector3(ROOM.playerStart.x, 0, ROOM.playerStart.z);
  private yaw = 0;
  private speed = 0;
  private camYaw = 0;
  private camPitch = 0.14;
  private camFocus = new THREE.Vector3(ROOM.playerStart.x, 1.52, ROOM.playerStart.z);
  private camZoom = 1;
  private shake = 0;
  private stepAccum = 0;

  /* ---------------- input ---------------- */
  private keys = new Set<string>();
  private joy = new THREE.Vector2();
  private keyMoveActive = false;
  private lookPointer: number | null = null;
  private lastPointer = new THREE.Vector2();
  private touchMode = false;

  /* ---------------- interaction ---------------- */
  private interactables: Interactable[] = [];
  private nearest: Interactable | null = null;
  private promptLabel: string | null = null;
  private promptDetail: string | null = null;
  private heldId: string | null = null;
  private weaponSlot = new Map<string, number>();
  private benchWeapons = new Map<number, string>();
  private message: string | null = null;
  /* ---------------- qualification ---------------- */
  private qual = new QualificationCourse();
  private qualResult: QualResult | null = null;
  private qualBest: UiQualBest | null = null;
  /** best round of the pull in flight (shotgun pellets compete) */
  private pendingQual: QualShotRecord | null = null;
  private pendingQualAt: THREE.Vector3 | null = null;
  private scoreboard: Scoreboard | null = null;
  private messageUntil = 0;
  private scanTimer = 0;

  /* ---------------- loop / ui ---------------- */
  private raf = 0;
  private lastTime = 0;
  private ready = false;
  private disposed = false;
  private loadingText = "Preparing facility";
  private snapshot: UiState = {
    ready: false,
    loading: "Preparing facility",
    promptLabel: null,
    promptDetail: null,
    heldId: null,
    weapons: [],
    laneDistances: [3, 3, 3],
    message: null,
    touch: false,
    muted: false,
    atRack: false,
    ammo: 0,
    capacity: 0,
    reloading: false,
    qual: null,
    qualResult: null,
    qualBest: null,
  };
  private listeners = new Set<() => void>();
  private raycaster = new THREE.Raycaster();
  private frameAccum = 0;
  private frameCount = 0;
  private qualitySettled = false;

  constructor(private container: HTMLElement) {
    this.loadBest();
    this.touchMode =
      typeof window !== "undefined" &&
      (window.matchMedia?.("(pointer: coarse)").matches || "ontouchstart" in window);
  }

  /* ================================================================== */
  /* lifecycle                                                          */
  /* ================================================================== */

  async init(): Promise<void> {
    const coarse =
      window.matchMedia?.("(pointer: coarse)").matches || /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
    const mobile = coarse || Math.min(window.innerWidth, window.innerHeight) < 700;
    this.touchMode = coarse;

    /* renderer ------------------------------------------------------- */
    const renderer = new THREE.WebGLRenderer({
      antialias: !mobile,
      powerPreference: "high-performance",
      stencil: false,
    });
    this.renderer = renderer;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, mobile ? 1.75 : 2));
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.04;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = mobile ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
    renderer.domElement.style.cssText = "position:fixed;inset:0;width:100%;height:100%;display:block;touch-action:none;outline:none;";
    renderer.domElement.setAttribute("aria-label", "3D indoor shooting range");
    this.container.appendChild(renderer.domElement);

    this.scene.background = new THREE.Color(0x07090b);
    this.scene.fog = new THREE.FogExp2(0x0a0d10, 0.011);

    /* environment reflections ---------------------------------------- */
    const pmrem = new THREE.PMREMGenerator(renderer);
    this.envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = this.envRT.texture;
    this.scene.environmentIntensity = 0.62;
    pmrem.dispose();

    /* camera --------------------------------------------------------- */
    this.camera = new THREE.PerspectiveCamera(63, window.innerWidth / window.innerHeight, 0.05, 130);
    this.scene.add(this.camera);

    /* facility ------------------------------------------------------- */
    await this.yieldFrame();
    if (this.disposed) return;
    this.mats = new MaterialLibrary(0.5);
    this.room = new Room(this.mats);
    this.scene.add(this.room.group);

    await this.yieldFrame();
    if (this.disposed) return;
    this.loadingText = "Installing shooting lanes";
    this.emitState();
    this.lanes = ROOM.laneCenters.map((x, i) => new Lane(i, x, this.mats));
    for (const lane of this.lanes) this.scene.add(lane.group);

    await this.yieldFrame();
    if (this.disposed) return;
    this.loadingText = "Stocking equipment";
    this.emitState();
    this.rack = new EquipmentRack(this.mats);
    this.scene.add(this.rack.group);

    /* scoreboard on the firing line ----------------------------------- */
    this.scoreboard = new Scoreboard(this.mats);
    this.scene.add(this.scoreboard.group);

    /* character ------------------------------------------------------ */
    this.character = new Character(this.mats);
    this.character.place(this.pos.x, this.pos.z, this.yaw);
    this.scene.add(this.character.root);

    /* key light (follows the character so the whole facility is lit) --- */
    this.keyLight = new THREE.DirectionalLight(0xfff4e6, 1.85);
    this.keyLight.castShadow = true;
    const mapSize = mobile ? 1024 : 2048;
    this.keyLight.shadow.mapSize.set(mapSize, mapSize);
    this.keyLight.shadow.camera.left = -4.5;
    this.keyLight.shadow.camera.right = 4.5;
    this.keyLight.shadow.camera.top = 5.5;
    this.keyLight.shadow.camera.bottom = -5;
    this.keyLight.shadow.camera.near = 0.5;
    this.keyLight.shadow.camera.far = 26;
    this.keyLight.shadow.bias = -0.0007;
    this.keyLight.shadow.normalBias = 0.022;
    this.scene.add(this.keyLight, this.keyLight.target);

    /* effects & audio ------------------------------------------------ */
    this.effects = new Effects({
      raycast: (o, d, m) => this.raycastBullet(o, d, m),
      onShake: (a) => this.addShake(a),
      onDetonate: (_point, object) => {
        this.audio.play("detonate", { volume: 0.95 });
        // a rocket that lands on a paper target takes the whole thing out
        if (!object) return;
        const lane = this.lanes.find((l) => l.ownsTargetSurface(object));
        if (lane?.destroyTarget()) {
          // shredding the paper voids a string that was running on that lane
          if (this.qual.phase === "running" && this.qual.laneIndex === lane.index) {
            this.abortQualification();
            this.setMessage(`Lane ${lane.index + 1}: target destroyed — string void`);
          } else {
            this.setMessage(`Lane ${lane.index + 1}: target destroyed`);
          }
          this.emitState();
        }
      },
    });
    this.scene.add(this.effects.group);

    /* weapon system -------------------------------------------------- */
    this.weapons = new WeaponManager(this.makeHost(), this.mats);
    for (const mod of builtInWeapons) this.weapons.register(mod);

    this.loadingText = "Registering weapons";
    this.emitState();
    await this.yieldFrame();
    if (this.disposed) return;
    for (const inst of this.weapons.list()) {
      await this.weapons.load(inst.module.metadata.id);
    }
    // stow every loaded weapon on the equipment rack
    this.weapons.list().forEach((inst, i) => {
      const id = inst.module.metadata.id;
      const slotIndex = i % this.rack.slots.length;
      this.weaponSlot.set(id, slotIndex);
      this.weapons.attach(id, this.rack.slots[slotIndex].mount, "stowed");
    });

    /* collisions / raycast sets -------------------------------------- */
    this.colliders = [...ROOM_COLLIDERS, ...this.lanes.flatMap((l) => l.colliders), ...this.rack.colliders];
    this.bulletTargets = [this.room.group, this.rack.group, ...this.lanes.map((l) => l.group)];

    this.buildInteractables();
    this.bindEvents();
    this.onResize();
    this.updateKeyLight();

    // compile every material once while the loading screen is still up
    try {
      this.renderer.compile(this.scene, this.camera);
    } catch {
      /* non fatal: shaders will compile on the first frame instead */
    }

    this.ready = true;
    this.loadingText = "";
    this.scanInteractables();
    this.emitState();

    this.lastTime = performance.now();
    this.raf = requestAnimationFrame(this.loop);
  }

  dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    window.removeEventListener("resize", this.onResize);
    window.removeEventListener("keydown", this.onKeyDown);
    window.removeEventListener("keyup", this.onKeyUp);
    window.removeEventListener("orientationchange", this.onResize);
    const dom = this.renderer?.domElement;
    if (dom) {
      dom.removeEventListener("pointerdown", this.onPointerDown);
      dom.removeEventListener("pointermove", this.onPointerMove);
      dom.removeEventListener("pointerup", this.onPointerUp);
      dom.removeEventListener("pointercancel", this.onPointerUp);
      dom.removeEventListener("wheel", this.onWheel);
      dom.removeEventListener("contextmenu", this.onContextMenu);
      dom.remove();
    }
    this.weapons?.dispose();
    this.audio.dispose();
    this.envRT?.dispose();
    this.renderer?.dispose();
    this.listeners.clear();
  }

  private yieldFrame(): Promise<void> {
    return new Promise((r) => requestAnimationFrame(() => r()));
  }

  /* ================================================================== */
  /* weapon host bridge                                                 */
  /* ================================================================== */

  private makeHost(): WeaponHost {
    return {
      getAim: (from?: THREE.Vector3) => {
        const camDir = new THREE.Vector3();
        this.camera.getWorldDirection(camDir);
        const up = new THREE.Vector3(0, 1, 0);
        if (!from) {
          return { origin: this.camera.position.clone(), direction: camDir, up };
        }
        // where is the crosshair actually pointing?
        const ahead = this.raycastBullet(this.camera.position, camDir, 140);
        let target: THREE.Vector3;
        if (ahead.object && ahead.distance > 2.2) target = ahead.point;
        else target = this.camera.position.clone().addScaledVector(camDir, 40);
        const dir = target.sub(from);
        if (dir.lengthSq() < 1e-6) dir.copy(camDir);
        dir.normalize();
        return { origin: from.clone(), direction: dir, up };
      },
      raycast: (origin, direction, maxDistance) => this.raycastBullet(origin, direction, maxDistance),
      muzzleFlash: (spec) => this.effects.muzzleFlash(spec),
      tracer: (from, to, color) => this.effects.tracer(from, to, color),
      smoke: (p, d, a, c) => this.effects.smoke(p, d, a, c),
      ejectCasing: (p, d, k) => this.effects.ejectCasing(p, d, k),
      impact: (hit, dir, radius) => {
        this.effects.impact(hit, dir, radius);
        this.audio.play("impact", { volume: 0.55, position: hit.point });
        this.noteQualImpact(hit);
      },
      shotResolved: () => this.commitQualShot(),
      launchProjectile: (p, d, spec) => this.effects.launchProjectile(p, d, spec),
      shake: (amount) => this.addShake(amount),
      playSound: (id, opts) => this.audio.play(id, opts),
      notify: () => this.emitState(),
    };
  }

  private raycastBullet(origin: THREE.Vector3, direction: THREE.Vector3, maxDistance: number): RaycastHit {
    this.raycaster.set(origin, direction);
    this.raycaster.near = 0.02;
    this.raycaster.far = maxDistance;
    const hits = this.raycaster.intersectObjects(this.bulletTargets, true);
    for (const h of hits) {
      const normal = h.face
        ? h.face.normal.clone().transformDirection(h.object.matrixWorld)
        : direction.clone().negate();
      return {
        point: h.point.clone(),
        normal,
        object: h.object,
        distance: h.distance,
        uv: h.uv ? h.uv.clone() : null,
      };
    }
    return {
      point: origin.clone().addScaledVector(direction, maxDistance),
      normal: direction.clone().negate(),
      object: null,
      distance: maxDistance,
    };
  }

  private addShake(amount: number): void {
    this.shake = Math.min(0.6, this.shake + amount);
  }

  /* ================================================================== */
  /* interactables                                                     */
  /* ================================================================== */

  private buildInteractables(): void {
    this.interactables = [];

    // equipment rack slots
    for (const inst of this.weapons.list()) {
      const id = inst.module.metadata.id;
      const slotIndex = this.weaponSlot.get(id) ?? 0;
      const slot = this.rack.slots[slotIndex];
      this.interactables.push({
        id: `rack-${id}`,
        position: new THREE.Vector3(slot.position.x, 1.45, slot.position.z - 0.28),
        radius: 1.25,
        priority: 0.8,
        label: () => (this.heldId ? "Swap for" : "Pick up"),
        detail: () => inst.config.displayName,
        enabled: () => inst.loaded && this.isOnRack(id),
        action: () => this.takeFromRack(id),
      });
    }

    // benches: place / retrieve a weapon
    this.lanes.forEach((lane, i) => {
      const p = new THREE.Vector3();
      lane.benchMount.getWorldPosition(p);
      this.interactables.push({
        id: `bench-${i}`,
        position: new THREE.Vector3(p.x + 0.04, 1.15, p.z + 0.3),
        radius: 1.45,
        priority: 1.0,
        label: () => (this.heldId ? "Place on bench" : "Pick up"),
        detail: () => {
          if (this.heldId) return this.weaponName(this.heldId);
          const b = this.benchWeapons.get(i);
          return b ? this.weaponName(b) : "";
        },
        enabled: () => (this.heldId ? this.benchWeapons.get(i) !== this.heldId : !!this.benchWeapons.get(i)),
        action: () => {
          if (this.heldId) this.placeOnBench(i);
          else this.takeFromBench(i);
        },
      });
    });

    // target control stations
    this.lanes.forEach((lane, i) => {
      this.interactables.push({
        id: `control-${i}`,
        position: lane.controlPosition.clone(),
        radius: 1.4,
        priority: 0.35,
        label: () => "Target control",
        detail: () => {
          const n = ROOM.targetPresets.length;
          const next = ROOM.targetPresets[(lane.presetIndex + 1) % n];
          return `Lane ${i + 1} → ${next.toFixed(0)} m`;
        },
        action: () => {
          lane.advanceTarget(1);
          this.audio.play("reload", { volume: 0.25, pitch: 1.7 });
          this.setMessage(`Lane ${i + 1} target moving to ${lane.distance.toFixed(0)} m`);
        },
      });
    });
  }

  private isOnRack(id: string): boolean {
    if (this.heldId === id) return false;
    for (const v of this.benchWeapons.values()) if (v === id) return false;
    return true;
  }

  private weaponName(id: string | null): string {
    if (!id) return "";
    return this.weapons.get(id)?.config.displayName ?? id;
  }

  private scanInteractables(): void {
    let best: Interactable | null = null;
    let bestScore = Infinity;
    for (const it of this.interactables) {
      if (it.enabled && !it.enabled()) continue;
      const dx = it.position.x - this.pos.x;
      const dz = it.position.z - this.pos.z;
      const dy = (it.position.y - 1.15) * 0.8;
      const d = Math.sqrt(dx * dx + dz * dz + dy * dy);
      if (d > it.radius) continue;
      const score = d - (it.priority ?? 0) * 0.35;
      if (score < bestScore) {
        bestScore = score;
        best = it;
      }
    }
    const label = best ? best.label() : null;
    const detail = best ? best.detail?.() ?? null : null;
    if (best !== this.nearest || label !== this.promptLabel || detail !== this.promptDetail) {
      this.nearest = best;
      this.promptLabel = label;
      this.promptDetail = detail;
      this.emitState();
    }
  }

  /* ================================================================== */
  /* equipment handling                                                 */
  /* ================================================================== */

  private takeFromRack(id: string): void {
    const inst = this.weapons.get(id);
    if (!inst || !inst.loaded) return;
    if (this.heldId === id) return;
    this.audio.unlock();
    // free the bench if this weapon was lying on one
    for (const [lane, w] of this.benchWeapons) {
      if (w === id) this.benchWeapons.delete(lane);
    }
    if (this.heldId) this.stowOnRack(this.heldId);
    this.heldId = id;
    this.weapons.attach(id, this.character.handMount, "held");
    this.setMessage(`Picked up ${inst.config.displayName}`);
    this.scanInteractables();
  }

  private stowOnRack(id: string): void {
    const slotIndex = this.weaponSlot.get(id);
    if (slotIndex === undefined) return;
    const slot = this.rack.slots[slotIndex];
    this.weapons.attach(id, slot.mount, "stowed");
    if (this.heldId === id) this.heldId = null;
  }

  private placeOnBench(laneIndex: number): void {
    const id = this.heldId;
    if (!id) return;
    if (this.benchWeapons.has(laneIndex)) return;
    const mount = this.lanes[laneIndex].benchMount;
    mount.rotation.set(0, Math.PI / 2 + 0.04 * (laneIndex - 1), -Math.PI / 2);
    this.weapons.attach(id, mount, "stowed");
    this.weapons.select(null);
    this.benchWeapons.set(laneIndex, id);
    this.heldId = null;
    this.setMessage(`${this.weaponName(id)} placed on lane ${laneIndex + 1} bench`);
    this.scanInteractables();
  }

  private takeFromBench(laneIndex: number): void {
    const id = this.benchWeapons.get(laneIndex);
    if (!id) return;
    if (this.heldId) this.stowOnRack(this.heldId);
    this.benchWeapons.delete(laneIndex);
    this.heldId = id;
    this.weapons.attach(id, this.character.handMount, "held");
    this.setMessage(`Picked up ${this.weaponName(id)}`);
    this.scanInteractables();
  }

  private setMessage(text: string): void {
    this.message = text;
    this.messageUntil = performance.now() + 2600;
    this.emitState();
  }

  /* ================================================================== */
  /* public UI api                                                      */
  /* ================================================================== */

  subscribe = (fn: () => void): (() => void) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };

  getSnapshot = (): UiState => this.snapshot;

  private emitState(): void {
    if (!this.renderer) return;
    const weapons: UiWeapon[] = this.weapons
      ? this.weapons.list().map((inst) => {
          const id = inst.module.metadata.id;
          let place: WeaponPlace = "rack";
          if (this.heldId === id) place = "hand";
          else {
            for (const [lane, w] of this.benchWeapons) {
              if (w === id) place = "bench";
              void lane;
            }
          }
          return {
            id,
            name: inst.config.displayName,
            category: inst.module.metadata.category,
            icon: inst.config.ui.icon,
            accent: inst.config.ui.accent,
            ammo: inst.ammo,
            capacity: inst.config.magazineCapacity,
            reloading: inst.reloading,
            place,
            version: inst.module.metadata.version,
          };
        })
      : [];
    const active = this.heldId ? this.weapons?.get(this.heldId) : null;
    this.snapshot = {
      ready: this.ready,
      loading: this.loadingText,
      promptLabel: this.promptLabel,
      promptDetail: this.promptDetail,
      heldId: this.heldId,
      weapons,
      laneDistances: this.lanes.map((l) => l.distance),
      message: this.message,
      touch: this.touchMode,
      muted: this.audio.isMuted,
      atRack: Math.hypot(this.pos.x - this.rack?.interactionPoint.x, this.pos.z - this.rack?.interactionPoint.z) < 2.6,
      ammo: active?.ammo ?? 0,
      capacity: active?.config.magazineCapacity ?? 0,
      reloading: active?.reloading ?? false,
      qual:
        this.qual.phase === "idle"
          ? null
          : {
              phase: this.qual.phase === "running" ? "running" : "finished",
              laneIndex: this.qual.laneIndex,
              distance: this.qual.distance,
              shots: this.qual.shots.length,
              max: QUAL_SHOTS,
              score: this.qual.score,
              hits: this.qual.hits,
              last: this.qual.shots.length ? (this.qual.shots[this.qual.shots.length - 1]?.points ?? null) : null,
            },
      qualResult: this.qualResult,
      qualBest: this.qualBest,
    };
    this.listeners.forEach((fn) => fn());
  }

  /** virtual joystick vector, x = strafe, y = forward (-1..1) */
  setMoveInput(x: number, y: number): void {
    this.joy.set(clamp(x, -1, 1), clamp(y, -1, 1));
  }

  /** relative look delta in pixels (touch or mouse drag) */
  lookDelta(dx: number, dy: number): void {
    const sens = this.touchMode ? 0.0052 : 0.0032;
    this.applyLook(dx * sens, dy * sens);
  }

  interact(): void {
    if (!this.ready) return;
    void this.audio.unlock();
    this.audio.resume();
    this.nearest?.action();
  }

  pressTrigger(): void {
    if (!this.ready || !this.heldId) return;
    void this.audio.unlock();
    this.audio.resume();
    this.weapons.pressTrigger();
  }

  releaseTrigger(): void {
    this.weapons?.releaseTrigger();
  }

  reloadWeapon(): void {
    if (!this.heldId) return;
    this.weapons.reload(this.heldId);
  }

  selectWeapon(id: string): void {
    if (!this.ready) return;
    if (this.heldId === id) return;
    const inst = this.weapons.get(id);
    if (!inst) return;
    const d = Math.hypot(this.pos.x - this.rack.interactionPoint.x, this.pos.z - this.rack.interactionPoint.z);
    if (d > 2.8) {
      this.setMessage("Walk to the equipment rack to exchange weapons");
      return;
    }
    this.takeFromRack(id);
  }

  toggleMute(): void {
    this.audio.setMuted(!this.audio.isMuted);
    if (!this.audio.isMuted) {
      void this.audio.unlock();
    }
    this.emitState();
  }

  setTouchMode(on: boolean): void {
    this.touchMode = on;
    if (on) void this.audio.unlock();
    this.emitState();
  }

  /** register an additional weapon module at runtime (plug and play) */
  async registerWeapon(module: Parameters<WeaponManager["register"]>[0], stow = true): Promise<void> {
    this.weapons.register(module);
    const inst = await this.weapons.load(module.metadata.id);
    if (stow) {
      const usedSlots = new Set(this.weaponSlot.values());
      let slotIndex = 0;
      while (usedSlots.has(slotIndex) && slotIndex < this.rack.slots.length - 1) slotIndex++;
      this.weaponSlot.set(inst.module.metadata.id, slotIndex);
      this.weapons.attach(inst.module.metadata.id, this.rack.slots[slotIndex].mount, "stowed");
    }
    this.buildInteractables();
    this.emitState();
  }

  toggleFullscreen(): void {
    const el = document.documentElement;
    if (!document.fullscreenElement) void el.requestFullscreen?.().catch(() => undefined);
    else void document.exitFullscreen?.().catch(() => undefined);
  }

  /* ================================================================== */
  /* events                                                             */
  /* ================================================================== */

  private bindEvents(): void {
    window.addEventListener("resize", this.onResize);
    window.addEventListener("keydown", this.onKeyDown);
    window.addEventListener("keyup", this.onKeyUp);
    const dom = this.renderer.domElement;
    dom.addEventListener("pointerdown", this.onPointerDown);
    dom.addEventListener("pointermove", this.onPointerMove);
    dom.addEventListener("pointerup", this.onPointerUp);
    dom.addEventListener("pointercancel", this.onPointerUp);
    dom.addEventListener("wheel", this.onWheel, { passive: false });
    dom.addEventListener("contextmenu", this.onContextMenu);
    window.addEventListener("orientationchange", this.onResize);
  }

  private onResize = (): void => {
    if (!this.renderer) return;
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  };

  private onContextMenu = (e: Event): void => {
    e.preventDefault();
  };

  private onWheel = (e: WheelEvent): void => {
    e.preventDefault();
    this.camZoom = clamp(this.camZoom + Math.sign(e.deltaY) * 0.06, 0.72, 1.35);
  };

  /* ================================================================== */
  /* qualification                                                      */
  /* ================================================================== */

  /** start a ten round string on the lane the player is standing behind */
  startQualification = (): void => {
    if (!this.ready) return;
    if (this.qual.phase === "running") {
      this.abortQualification();
      return;
    }
    const inst = this.heldId ? this.weapons?.get(this.heldId) : null;
    if (!inst) {
      this.setMessage("Pick up a weapon first — E at the rack");
      this.emitState();
      return;
    }

    let laneIndex = 0;
    let bestD = Infinity;
    this.lanes.forEach((lane, i) => {
      const d = Math.abs(lane.centerX - this.pos.x);
      if (d < bestD) {
        bestD = d;
        laneIndex = i;
      }
    });
    const lane = this.lanes[laneIndex];

    // a rocket may have shredded the paper since the last string
    lane.restoreTarget();
    this.qualResult = null;
    this.pendingQual = null;
    this.pendingQualAt = null;
    this.qual.start(laneIndex, lane.distance, performance.now());
    this.scoreboard?.drawRunning(0, 0, lane.distance);
    this.setMessage(`Qualification · lane ${laneIndex + 1} · ${lane.distance.toFixed(1)} m · ${QUAL_SHOTS} rounds`);
    this.emitState();
  };

  abortQualification = (): void => {
    if (this.qual.phase !== "running") return;
    this.qual.abort();
    this.pendingQual = null;
    this.pendingQualAt = null;
    this.scoreboard?.drawIdle();
    this.setMessage("Qualification aborted");
    this.emitState();
  };

  dismissQualResult = (): void => {
    if (!this.qualResult) return;
    this.qualResult = null;
    this.qual.abort();
    this.scoreboard?.drawIdle();
    this.emitState();
  };

  /** every bullet hole passes through here before the pull is committed */
  private noteQualImpact(hit: RaycastHit): void {
    if (this.qual.phase !== "running") return;
    const lane = this.lanes[this.qual.laneIndex];
    if (!lane || !hit.object || hit.object !== lane.paperMesh || !hit.uv) return;

    const shot = scoreAtUV(hit.uv.x, hit.uv.y, ROOM.target.width, ROOM.target.height);
    // a shotgun pull is one round on the scorecard: best pellet wins
    if (!this.pendingQual || shot.points > this.pendingQual.points) {
      this.pendingQual = shot;
      this.pendingQualAt = hit.point.clone();
    }
    this.effects.popAt(hit.point, scoreColour(shot), shot.points >= 9 ? 0.2 : 0.13);
  }

  /** one trigger pull resolved: bank it, or count it as a miss */
  private commitQualShot(): void {
    if (this.qual.phase !== "running") return;
    const shot = this.pendingQual;
    const at = this.pendingQualAt;
    this.pendingQual = null;
    this.pendingQualAt = null;

    const finished = this.qual.record(shot, performance.now());

    if (shot && at) {
      const big = shot.points >= 9 || shot.head;
      this.effects.floatScore(at, shot.head ? "HEAD" : `${shot.points}`, scoreColour(shot), big ? 1.2 : 1);
    }
    this.scoreboard?.drawRunning(this.qual.shots.length, this.qual.score, this.qual.distance);

    if (finished) this.finishQualification();
    else this.emitState();
  }

  private finishQualification(): void {
    const result = this.qual.result();
    this.qualResult = result;
    this.saveBest(result);
    this.scoreboard?.drawResult(result);
    this.setMessage(`${result.badge.name} — ${result.score}/100 · ${result.hits}/${result.shots} on paper`);

    // hand the card to the host game when the range is embedded
    if (typeof window !== "undefined" && window.parent && window.parent !== window) {
      window.parent.postMessage({ type: "u2n-qual-result", ...result }, "*");
    }
    this.emitState();
  }

  private loadBest(): void {
    try {
      const raw = typeof localStorage !== "undefined" ? localStorage.getItem("ironwood.qual.best") : null;
      this.qualBest = raw ? (JSON.parse(raw) as UiQualBest) : null;
    } catch {
      this.qualBest = null;
    }
  }

  private saveBest(result: QualResult): void {
    if (this.qualBest && result.score <= this.qualBest.score) return;
    this.qualBest = {
      score: result.score,
      badge: result.badge.name,
      colour: result.badge.colour,
      distance: result.distance,
      groupMm: result.groupMm,
    };
    try {
      localStorage.setItem("ironwood.qual.best", JSON.stringify(this.qualBest));
    } catch {
      /* private mode / storage full: the card still shows this session */
    }
  }

  private onKeyDown = (e: KeyboardEvent): void => {
    if (e.code === "Space" || e.code.startsWith("Arrow") || e.code === "Tab") e.preventDefault();
    if (e.repeat) return;
    this.keys.add(e.code);
    switch (e.code) {
      case "KeyE":
        this.interact();
        break;
      case "Space":
      case "KeyF":
        this.pressTrigger();
        break;
      case "KeyR":
        this.reloadWeapon();
        break;
      case "KeyM":
        this.toggleMute();
        break;
      case "KeyQ":
        this.startQualification();
        break;
      case "Escape":
        this.dismissQualResult();
        break;
      case "ShiftLeft":
      case "ShiftRight":
        break;
      default:
        if (/^Digit[1-9]$/.test(e.code)) {
          const idx = parseInt(e.code.slice(5), 10) - 1;
          const list = this.weapons?.list() ?? [];
          if (list[idx]) this.selectWeapon(list[idx].module.metadata.id);
        }
    }
    this.audio.unlock();
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
    if (e.code === "Space" || e.code === "KeyF") this.releaseTrigger();
  };

  private onPointerDown = (e: PointerEvent): void => {
    this.audio.unlock();
    if (this.lookPointer !== null) return;
    this.lookPointer = e.pointerId;
    this.lastPointer.set(e.clientX, e.clientY);
    try {
      this.renderer.domElement.setPointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }
    if (e.pointerType === "mouse" && e.button === 0 && this.heldId) this.pressTrigger();
  };

  private onPointerMove = (e: PointerEvent): void => {
    if (e.pointerId !== this.lookPointer) return;
    const dx = e.clientX - this.lastPointer.x;
    const dy = e.clientY - this.lastPointer.y;
    this.lastPointer.set(e.clientX, e.clientY);
    const sens = e.pointerType === "touch" ? 0.0052 : 0.0032;
    this.applyLook(dx * sens, dy * sens);
  };

  private onPointerUp = (e: PointerEvent): void => {
    if (e.pointerId !== this.lookPointer) return;
    this.lookPointer = null;
    try {
      this.renderer.domElement.releasePointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }
    this.releaseTrigger();
  };

  private applyLook(dxRad: number, dyRad: number): void {
    this.camYaw -= dxRad;
    this.camPitch = clamp(this.camPitch + dyRad, -0.62, 0.95);
  }

  /* ================================================================== */
  /* frame loop                                                         */
  /* ================================================================== */

  private loop = (): void => {
    this.raf = requestAnimationFrame(this.loop);
    const now = performance.now();
    let dt = (now - this.lastTime) / 1000;
    this.lastTime = now;
    this.autoTune(dt);
    if (dt > 0.06) dt = 0.06;
    if (dt <= 0) dt = 0.016;

    this.update(dt);
    this.renderer.render(this.scene, this.camera);
  };

  /**
   * Watches real frame time for the first couple of seconds and steps the
   * renderer down if the device cannot hold a comfortable frame rate.
   */
  private autoTune(rawDt: number): void {
    if (this.qualitySettled) return;
    if (rawDt > 0.25) return; // ignore tab switches / loading hitches
    this.frameAccum += rawDt;
    this.frameCount++;
    if (this.frameCount < 110) return;
    const avg = this.frameAccum / this.frameCount;
    if (avg > 0.031) {
      const dpr = Math.min(window.devicePixelRatio || 1, 1);
      this.renderer.setPixelRatio(dpr);
      this.onResize();
      if (avg > 0.042) {
        this.keyLight.castShadow = false;
        this.renderer.shadowMap.autoUpdate = false;
      }
    }
    this.qualitySettled = true;
  }

  private update(dt: number): void {
    /* ---- movement input ---- */
    let ix = this.joy.x;
    let iy = this.joy.y;
    const kx =
      (this.keys.has("KeyD") || this.keys.has("ArrowRight") ? 1 : 0) -
      (this.keys.has("KeyA") || this.keys.has("ArrowLeft") ? 1 : 0);
    const ky =
      (this.keys.has("KeyW") || this.keys.has("ArrowUp") ? 1 : 0) -
      (this.keys.has("KeyS") || this.keys.has("ArrowDown") ? 1 : 0);
    this.keyMoveActive = kx !== 0 || ky !== 0;
    ix += kx;
    iy += ky;
    const mag = Math.hypot(ix, iy);
    if (mag > 1) {
      ix /= mag;
      iy /= mag;
    }
    const inputMag = Math.min(1, mag);
    const running = this.keys.has("ShiftLeft") || this.keys.has("ShiftRight");
    const maxSpeed = this.keyMoveActive ? (running ? 2.7 : 1.55) : 1.85;
    const targetSpeed = inputMag * maxSpeed;
    this.speed = damp(this.speed, targetSpeed, 9, dt);

    // slow keyboard turn, handy on desktop
    if (this.keys.has("KeyQ")) this.camYaw += dt * 1.7;

    /* ---- movement in world space, relative to the camera ---- */
    const fx = -Math.sin(this.camYaw);
    const fz = -Math.cos(this.camYaw);
    const rx = Math.cos(this.camYaw);
    const rz = -Math.sin(this.camYaw);
    let dx = fx * iy + rx * ix;
    let dz = fz * iy + rz * ix;
    const dLen = Math.hypot(dx, dz);
    const moving = dLen > 0.02 && this.speed > 0.05;
    if (dLen > 0.0001) {
      dx /= dLen;
      dz /= dLen;
    }
    if (moving) {
      const step = this.speed * dt;
      this.tryMove(dx * step, dz * step);
      this.stepAccum += step;
      if (this.stepAccum > 0.82) {
        this.stepAccum = 0;
        this.audio.play("step", { volume: 0.5 });
      }
    } else {
      this.stepAccum = Math.min(this.stepAccum, 0.4);
    }

    /* ---- facing ---- */
    const aiming = this.heldId !== null;
    const targetYaw = aiming ? this.camYaw : moving ? Math.atan2(-dx, -dz) : this.yaw;
    this.yaw += angleDelta(this.yaw, targetYaw) * Math.min(1, dt * (aiming ? 13 : 9));
    this.character.root.position.set(this.pos.x, 0, this.pos.z);
    this.character.root.rotation.y = this.yaw;

    /* ---- character animation ---- */
    this.character.update(dt, {
      speed: this.speed,
      aiming,
      aimPitch: -this.camPitch,
    });

    /* ---- weapons, effects, lanes ---- */
    this.weapons.tick(dt);
    this.effects.update(dt);
    let anyMoving = false;
    for (const lane of this.lanes) {
      lane.update(dt);
      if (lane.isMoving) anyMoving = true;
    }
    this.audio.setCarrierMotor(anyMoving);

    /* ---- camera ---- */
    this.updateCamera(dt, aiming);

    /* ---- key light follows the character ---- */
    this.updateKeyLight();

    /* ---- interaction scan (throttled) ---- */
    this.scanTimer -= dt;
    if (this.scanTimer <= 0) {
      this.scanTimer = 0.1;
      this.scanInteractables();
    }

    /* ---- timed message ---- */
    if (this.message && performance.now() > this.messageUntil) {
      this.message = null;
      this.emitState();
    }
  }

  private updateCamera(dt: number, aiming: boolean): void {
    // smoothed focus point, shifted over the right shoulder while aiming
    const shoulder = aiming ? 0.4 : 0;
    const rx = Math.cos(this.camYaw);
    const rz = -Math.sin(this.camYaw);
    const fx = this.pos.x + rx * shoulder;
    const fz = this.pos.z + rz * shoulder;
    const fy = aiming ? 1.56 : 1.5;
    this.camFocus.x = damp(this.camFocus.x, fx, 16, dt);
    this.camFocus.y = damp(this.camFocus.y, fy, 10, dt);
    this.camFocus.z = damp(this.camFocus.z, fz, 16, dt);

    const dist = (aiming ? 2.15 : 3.05) * this.camZoom;
    const cosP = Math.cos(this.camPitch);
    const ox = Math.sin(this.camYaw) * cosP * dist;
    const oy = Math.sin(this.camPitch) * dist;
    const oz = Math.cos(this.camYaw) * cosP * dist;

    this.camera.position.set(this.camFocus.x + ox, this.camFocus.y + oy, this.camFocus.z + oz);

    // keep the camera inside the facility
    this.camera.position.x = clamp(this.camera.position.x, -ROOM.halfWidth + 0.22, ROOM.halfWidth - 0.22);
    this.camera.position.z = clamp(this.camera.position.z, ROOM.downrangeZ + 2.8, ROOM.backZ - 0.16);
    this.camera.position.y = clamp(this.camera.position.y, 0.45, ROOM.height - 0.3);

    // shake
    if (this.shake > 0.0005) {
      const s = this.shake;
      this.camera.position.x += (Math.random() - 0.5) * s * 0.14;
      this.camera.position.y += (Math.random() - 0.5) * s * 0.14;
      this.camera.position.z += (Math.random() - 0.5) * s * 0.1;
      this.shake = Math.max(0, this.shake - dt * 1.6 - this.shake * dt * 6);
    }

    this.camera.lookAt(this.camFocus);
    // tiny roll while aiming for a more grounded feel
    if (aiming) this.camera.rotateZ(-0.012);
  }

  private updateKeyLight(): void {
    if (!this.keyLight) return;
    this.keyLight.position.set(this.pos.x + 2.6, 9.2, this.pos.z + 4.4);
    this.keyLight.target.position.set(this.pos.x, 0.4, this.pos.z - 0.6);
    this.keyLight.target.updateMatrixWorld();
  }

  private tryMove(dx: number, dz: number): void {
    const r = ROOM.player.radius;
    const nx = this.pos.x + dx;
    if (!this.collides(nx, this.pos.z, r)) this.pos.x = nx;
    const nz = this.pos.z + dz;
    if (!this.collides(this.pos.x, nz, r)) this.pos.z = nz;
    this.pos.x = clamp(this.pos.x, -ROOM.halfWidth + r, ROOM.halfWidth - r);
    this.pos.z = clamp(this.pos.z, ROOM.downrangeZ + 2.4, ROOM.backZ - r);
  }

  private collides(x: number, z: number, r: number): boolean {
    for (const c of this.colliders) {
      if (x > c.minX - r && x < c.maxX + r && z > c.minZ - r && z < c.maxZ + r) return true;
    }
    return false;
  }

  /** exposed for automated checks / debugging */
  get debugInfo() {
    return {
      position: this.pos.clone(),
      yaw: this.yaw,
      held: this.heldId,
      lanes: this.lanes.map((l) => l.distance),
      weapons: this.weapons?.list().map((i) => ({
        id: i.module.metadata.id,
        version: i.module.metadata.version,
        loaded: i.loaded,
        state: i.state,
        ammo: i.ammo,
      })),
    };
  }
}
