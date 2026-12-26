#!/usr/bin/env bun
// Prints the battery level for the hyprlock status label (hyprlock.conf, `cmd[update:...]`).
//
// Output:
//   "(+) 85%"        charging
//   "85% remaining"  on battery
//   "100%"           full (plugged in, not charging)
//   ""               no battery found (the label stays empty)
//
// POWER_SUPPLY_DIR overrides the sysfs path, for testing.

import { existsSync, readdirSync, readFileSync } from "fs";
import { join } from "path";

const SUPPLY_DIR = process.env.POWER_SUPPLY_DIR ?? "/sys/class/power_supply";

function read(file: string): string | null {
	try {
		return readFileSync(file, "utf8").trim();
	} catch {
		return null;
	}
}

function findBattery(): string | null {
	if (!existsSync(SUPPLY_DIR)) return null;
	const entries = readdirSync(SUPPLY_DIR).filter((name) => name.startsWith("BAT"));
	return entries.length > 0 ? join(SUPPLY_DIR, entries[0]) : null;
}

function status(): string {
	const battery = findBattery();
	if (!battery) return "";

	const capacity = Number.parseInt(read(join(battery, "capacity")) ?? "", 10);
	if (Number.isNaN(capacity)) return "";

	const state = (read(join(battery, "status")) ?? "").toLowerCase();
	if (state === "charging") return `(+) ${capacity}%`;
	if (state === "full") return `${capacity}%`;
	return `${capacity}% remaining`;
}

console.log(status());
