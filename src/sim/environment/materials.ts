import * as THREE from "three";
import { sharedTextures } from "../textures";
import { ROOM } from "../config";

export interface PbrOpts {
  color?: THREE.ColorRepresentation;
  roughness?: number;
  metalness?: number;
  map?: THREE.Texture | null;
  bumpMap?: THREE.Texture | null;
  bumpScale?: number;
  emissive?: THREE.ColorRepresentation;
  emissiveIntensity?: number;
  transparent?: boolean;
  opacity?: number;
  side?: THREE.Side;
  envMapIntensity?: number;
  clearcoat?: number;
}

/**
 * Central PBR material library. Everything in the range asks this for its
 * surface, so the whole facility keeps one consistent look.
 */
export class MaterialLibrary {
  private cache = new Map<string, THREE.MeshStandardMaterial>();
  envIntensity: number;

  constructor(envIntensity = 0.55) {
    this.envIntensity = envIntensity;
  }

  pbr(key: string, o: PbrOpts = {}): THREE.MeshStandardMaterial {
    const hit = this.cache.get(key);
    if (hit) return hit;
    const m = new THREE.MeshStandardMaterial({
      color: o.color ?? 0xffffff,
      roughness: o.roughness ?? 0.8,
      metalness: o.metalness ?? 0,
      map: o.map ?? null,
      bumpMap: o.bumpMap ?? null,
      bumpScale: o.bumpScale ?? 0.012,
      emissive: o.emissive ?? 0x000000,
      emissiveIntensity: o.emissiveIntensity ?? 0,
      transparent: o.transparent ?? false,
      opacity: o.opacity ?? 1,
      side: o.side ?? THREE.FrontSide,
    });
    m.envMapIntensity = o.envMapIntensity ?? this.envIntensity;
    this.cache.set(key, m);
    return m;
  }

  /** polished power-trowelled floor slab, 4 m tile */
  floor(spanW: number, spanD: number): THREE.MeshStandardMaterial {
    const t = sharedTextures().floor.clone();
    t.needsUpdate = true;
    t.repeat.set(spanW / 4, spanD / 4);
    return this.pbr(`floor-${spanW}-${spanD}`, {
      map: t,
      bumpMap: t,
      bumpScale: 0.02,
      roughness: 0.62,
      metalness: 0.02,
      envMapIntensity: 0.75,
    });
  }

  /** painted concrete masonry walls, 2.6 m tile */
  wall(length: number, height: number, key = "wall"): THREE.MeshStandardMaterial {
    const t = sharedTextures().wall.clone();
    t.needsUpdate = true;
    t.repeat.set(length / 2.6, height / 2.6);
    return this.pbr(`${key}-${length}-${height}`, {
      map: t,
      bumpMap: t,
      bumpScale: 0.03,
      roughness: 0.86,
      metalness: 0.0,
    });
  }

  ceiling(): THREE.MeshStandardMaterial {
    const t = sharedTextures().deck.clone();
    t.needsUpdate = true;
    t.repeat.set(3.2, 15);
    return this.pbr("ceil-deck", { map: t, bumpMap: t, bumpScale: 0.05, roughness: 0.55, metalness: 0.65, envMapIntensity: 0.5 });
  }

  acoustic(): THREE.MeshStandardMaterial {
    const t = sharedTextures().acoustic.clone();
    t.needsUpdate = true;
    t.repeat.set(4, 2.4);
    return this.pbr("acoustic", { map: t, bumpMap: t, bumpScale: 0.035, roughness: 0.96, color: 0xffffff });
  }

  acousticSmall(): THREE.MeshStandardMaterial {
    const t = sharedTextures().acoustic.clone();
    t.needsUpdate = true;
    t.repeat.set(1.4, 1.4);
    return this.pbr("acoustic-sm", { map: t, roughness: 0.96 });
  }

  steel(): THREE.MeshStandardMaterial {
    const t = sharedTextures().metal.clone();
    t.needsUpdate = true;
    t.repeat.set(2, 2);
    return this.pbr("steel", { map: t, color: 0xc3c8cc, metalness: 1, roughness: 0.34, envMapIntensity: 1.05 });
  }

  steelRaw(): THREE.MeshStandardMaterial {
    const t = sharedTextures().metal.clone();
    t.needsUpdate = true;
    t.repeat.set(1, 1);
    return this.pbr("steel-raw", { map: t, color: 0x9aa0a5, metalness: 1, roughness: 0.46, envMapIntensity: 0.95 });
  }

  /** dark powder-coated steel used for frames and rails */
  powderCoat(key = "powder", color: THREE.ColorRepresentation = 0x23272a, rough = 0.48): THREE.MeshStandardMaterial {
    return this.pbr(key, { color, metalness: 0.55, roughness: rough, envMapIntensity: 0.5 });
  }

  wood(repeatX = 1, repeatY = 1): THREE.MeshStandardMaterial {
    const t = sharedTextures().wood.clone();
    t.needsUpdate = true;
    t.repeat.set(repeatX, repeatY);
    return this.pbr("wood", { map: t, bumpMap: t, bumpScale: 0.01, roughness: 0.48, metalness: 0.02, envMapIntensity: 0.6 });
  }

  rubber(repeat = 4): THREE.MeshStandardMaterial {
    const t = sharedTextures().rubber.clone();
    t.needsUpdate = true;
    t.repeat.set(repeat, repeat);
    return this.pbr("rubber", { map: t, bumpMap: t, bumpScale: 0.02, roughness: 0.95 });
  }

  pegboard(): THREE.MeshStandardMaterial {
    const t = sharedTextures().pegboard.clone();
    t.needsUpdate = true;
    t.repeat.set(2.4, 1.6);
    return this.pbr("pegboard", { map: t, bumpMap: t, bumpScale: 0.02, roughness: 0.6, metalness: 0.35 });
  }

  hazard(repeatX = 6, repeatY = 1): THREE.MeshStandardMaterial {
    const t = sharedTextures().hazard.clone();
    t.needsUpdate = true;
    t.repeat.set(repeatX, repeatY);
    return this.pbr("hazard", { map: t, roughness: 0.6, metalness: 0.1 });
  }

  concrete(key = "concrete", color = 0x9a9a94): THREE.MeshStandardMaterial {
    const t = sharedTextures().floor.clone();
    t.needsUpdate = true;
    t.repeat.set(1.6, 1.6);
    return this.pbr(key, { map: t, bumpMap: t, bumpScale: 0.03, color, roughness: 0.82 });
  }

  plastic(key: string, color: THREE.ColorRepresentation, rough = 0.55): THREE.MeshStandardMaterial {
    return this.pbr(key, { color, roughness: rough, metalness: 0.1, envMapIntensity: 0.45 });
  }

  glass(): THREE.MeshStandardMaterial {
    const m = this.pbr("safety-glass", {
      color: 0xbfd8de,
      roughness: 0.06,
      metalness: 0.1,
      transparent: true,
      opacity: 0.24,
      envMapIntensity: 1.5,
    });
    m.depthWrite = false;
    return m;
  }

  emissive(key: string, color: THREE.ColorRepresentation, intensity = 1.7): THREE.MeshStandardMaterial {
    return this.pbr(key, {
      color: 0x0a0a0a,
      emissive: color,
      emissiveIntensity: intensity,
      roughness: 0.4,
      metalness: 0,
      envMapIntensity: 0.2,
    });
  }

  paperTarget(): THREE.MeshStandardMaterial {
    return this.pbr("target-paper", {
      map: sharedTextures().target,
      roughness: 0.9,
      metalness: 0,
      envMapIntensity: 0.18,
    });
  }
}

export const ROOM_LENGTH = ROOM.backZ - ROOM.downrangeZ;
