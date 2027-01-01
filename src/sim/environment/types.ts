import type * as THREE from "three";

/** axis-aligned footprint used for simple character collision */
export interface BoxCollider {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

/** something the character can interact with when standing close to it */
export interface Interactable {
  id: string;
  /** world position of the interaction point */
  position: THREE.Vector3;
  /** maximum distance from the character at which the prompt appears */
  radius: number;
  /** short verb shown on the interaction button, e.g. "Pick up" */
  label: () => string;
  /** optional second line (object name) */
  detail?: () => string;
  /** only offered when this returns true */
  enabled?: () => boolean;
  priority?: number;
  action: () => void;
}
