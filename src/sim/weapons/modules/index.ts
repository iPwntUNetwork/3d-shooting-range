import type { WeaponModule } from "../types";
import { desertEagle } from "./desertEagle";
import { akRifle } from "./akRifle";
import { breacher12 } from "./breacher12";
import { compactSmg } from "./compactSmg";
import { longbowSniper } from "./longbowSniper";
import { rocketLauncher } from "./rocketLauncher";

/**
 * Built in weapon pack. These are just the modules shipped with the
 * simulator: registering them is a one line call, exactly the same as any
 * weapon you add later. The range itself ships with an empty weapon system.
 */
export const builtInWeapons: WeaponModule[] = [
  desertEagle,
  akRifle,
  breacher12,
  compactSmg,
  longbowSniper,
  rocketLauncher,
];

export { desertEagle, akRifle, breacher12, compactSmg, longbowSniper, rocketLauncher };
