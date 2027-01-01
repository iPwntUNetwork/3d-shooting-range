import type { WeaponModule } from "../types";
import { desertEagle } from "./desertEagle";
import { akRifle } from "./akRifle";
import { rocketLauncher } from "./rocketLauncher";

/**
 * Built in weapon pack. These are just the modules shipped with the
 * simulator: registering them is a one line call, exactly the same as any
 * weapon you add later. The range itself ships with an empty weapon system.
 */
export const builtInWeapons: WeaponModule[] = [desertEagle, akRifle, rocketLauncher];

export { desertEagle, akRifle, rocketLauncher };
