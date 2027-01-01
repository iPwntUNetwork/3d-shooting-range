/**
 * Real-world dimensions of the facility. All values in metres, 1:1 scale.
 * The range is aligned so that the firing line sits at z = 0, the staging /
 * equipment area is behind the shooter (+z) and the bullet trap is at -z.
 */
export const ROOM = {
  /** clear interior half-width (x) */
  halfWidth: 3.3,
  /** rear wall of the staging area */
  backZ: 8.6,
  /** face of the bullet trap / backstop */
  downrangeZ: -25,
  /** finished ceiling height */
  height: 3.42,
  /** underside of the acoustic ceiling baffles */
  baffleY: 2.92,
  /** firing line */
  firingLineZ: 0,
  /** centre x of each of the three lanes */
  laneCenters: [-2.05, 0, 2.05] as const,
  laneWidth: 2.0,
  dividerThickness: 0.085,
  /** shooting bench (standing height, laminate top, steel frame) */
  bench: {
    topY: 0.98,
    depth: 0.76,
    width: 1.9,
    frontZ: -0.2,
    backZ: 0.56,
    matY: 1.0,
  },
  /** shooting stall divider walls */
  divider: {
    frontZ: -1.8,
    backZ: 0.62,
    height: 2.1,
    postSize: 0.07,
  },
  /** overhead target rail (I-beam) */
  rail: {
    y: 2.7,
    flangeW: 0.14,
    height: 0.16,
    startZ: -0.35,
  },
  /** hanging paper target */
  target: {
    topY: 2.02,
    hangerY: 2.56,
    width: 0.61,
    height: 1.2,
  },
  /** target distance presets, metres from the firing line */
  targetPresets: [3, 7, 15, 22],
  playerStart: { x: 0.6, z: 2.6 },
  player: { height: 1.78, radius: 0.28, eye: 1.68 },
  staging: { rackZ: 8.42, tableZ: 5.2 },
} as const;

export const COLLISION_LAYER_NONE = 0;
