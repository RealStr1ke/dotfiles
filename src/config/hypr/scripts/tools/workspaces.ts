#!/usr/bin/env bun
// Focus or move to workspace N on the focused monitor. N is the number on that
// monitor's range from the layouts: on the external screen (11-20), 1 is 11.
//
// Usage: workspaces.ts <focus|move|move-silent> <1-9> [--dry-run]

import { type Monitor, allRanges, findDevice, hyprJson, workspaceFor } from "../../layouts/internal/layout-lib.ts";

const USAGE = `Usage: workspaces.ts <focus|move|move-silent> <1-9> [--dry-run]`;

const args = process.argv.slice(2);
const dryRun = args.includes("--dry-run");
const [dispatcher, rawWorkspace] = args.filter((arg) => arg !== "--dry-run");

if (!dispatcher || !rawWorkspace) {
	console.error(USAGE);
	process.exit(1);
}

const n = Number(rawWorkspace);
if (!Number.isInteger(n) || n < 1 || n > 9) {
	console.error("workspace must be 1-9");
	process.exit(1);
}

const monitors = await hyprJson<(Monitor & { focused: boolean })[]>(["monitors"]);
const focused = monitors.find((m) => m.focused);
const id = focused ? workspaceFor(n, focused, allRanges(findDevice())) : n;

let expr: string;
switch (dispatcher) {
	case "focus":
		expr = `hl.dsp.focus({ workspace = ${id} })`;
		break;
	case "move":
		expr = `hl.dsp.window.move({ workspace = ${id} })`;
		break;
	case "move-silent":
		expr = `hl.dsp.window.move({ workspace = ${id}, follow = false })`;
		break;
	default:
		console.error(`unknown dispatcher: ${dispatcher}`);
		process.exit(1);
}

if (dryRun) {
	console.log(`${focused?.name ?? "no focused monitor"} -> workspace ${id}: ${expr}`);
	process.exit(0);
}

const proc = Bun.spawn(["hyprctl", "dispatch", expr], { stdout: "pipe", stderr: "pipe" });
const out = (await new Response(proc.stdout).text()).trim();
await proc.exited;
if (out !== "ok") {
	console.error(`workspaces.ts: ${out || "dispatch failed"}`);
	process.exit(1);
}
