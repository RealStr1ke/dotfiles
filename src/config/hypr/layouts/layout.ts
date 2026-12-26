#!/usr/bin/env bun
// Shows, lists, switches, and auto-picks this device's Hyprland layout (layouts/hosts/<device>/<layout>.lua).
//
// Usage:
//   layout.ts                           show this device and the layout in use
//   layout.ts list                      list the layouts for this device
//   layout.ts set <name>                switch to a layout and reload Hyprland
//   layout.ts next                      switch to the next layout in the list (SUPER+G)
//   layout.ts auto [--dry-run]          pick the layout whose monitors are all connected
//   layout.ts reset                     go back to the device's default layout and reload
//
// Every layout change (set, next, reset, auto) reloads Hyprland, then moves any
// workspace inside a connected monitor's range that sits on another monitor back
// to that monitor. That keeps each screen's default workspace where it belongs.
//
// LAYOUT_TEST_MONITORS='[{"name":"..","description":".."}]' replaces the monitor
// list from hyprctl. It's for testing without touching the screen.

import { mkdirSync, rmSync, writeFileSync, existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import {
	type Device,
	type Layout,
	type Monitor,
	type Workspace,
	STATE_FILE,
	chooseAuto,
	connectedMonitors,
	enabledMonitors,
	findDevice,
	hyprJson,
	layoutsFor,
	planRestores,
	readLayout,
} from "./internal/layout-lib.ts";

// The plugged-in screens at the last layout change. Auto only acts when this changes,
// so switching a screen off (which fires a hotplug event) doesn't undo the choice.
const CONNECTED_FILE = join(dirname(STATE_FILE), "connected");

const USAGE = `Usage:
  layout.ts                           show this device and the layout in use
  layout.ts list                      list the layouts for this device
  layout.ts set <name>                switch to a layout and reload Hyprland
  layout.ts next                      switch to the next layout in the list (SUPER+G)
  layout.ts auto [--dry-run]          pick the layout whose monitors are all connected
  layout.ts reset                     go back to the device's default layout and reload`;

function currentLayout(device: Device): string {
	if (!existsSync(STATE_FILE)) return device.default;
	return readFileSync(STATE_FILE, "utf8").trim() || device.default;
}

async function reloadHyprland(): Promise<void> {
	const proc = Bun.spawn(["hyprctl", "reload"], { stdout: "pipe", stderr: "pipe" });
	if ((await proc.exited) !== 0) {
		const err = await new Response(proc.stderr).text();
		throw new Error(`hyprctl reload failed: ${err.trim()}`);
	}
}

// hyprctl exits 0 even when the Lua dispatch fails, so the output is the real check.
async function moveWorkspace(id: number, monitor: string): Promise<void> {
	const expr = `hl.dsp.workspace.move({ workspace = ${id}, monitor = "${monitor}" })`;
	const proc = Bun.spawn(["hyprctl", "dispatch", expr], { stdout: "pipe", stderr: "pipe" });
	const [out, err] = await Promise.all([
		new Response(proc.stdout).text(),
		new Response(proc.stderr).text(),
	]);
	await proc.exited;
	if (out.trim() !== "ok") {
		throw new Error(`moving workspace ${id} to ${monitor} failed: ${(out + err).trim()}`);
	}
}

// Moves workspaces back to the connected monitors that own their range.
async function restoreWorkspaces(layout: Layout): Promise<void> {
	// Owners come from every plugged-in screen, so ranges stay the same whether a
	// screen is switched on or off. A move only goes to a screen that's on.
	const [workspaces, connected, enabled] = await Promise.all([
		hyprJson<Workspace[]>(["workspaces"]),
		connectedMonitors(),
		enabledMonitors(),
	]);

	for (const { id, monitor } of planRestores(layout.ranges, workspaces, connected)) {
		if (!enabled.some((m) => m.name === monitor)) continue;
		try {
			await moveWorkspace(id, monitor);
			console.log(`Moved workspace ${id} back to ${monitor}`);
		} catch (error) {
			console.error(error instanceof Error ? error.message : error);
		}
	}
}

function connectedKey(monitors: Monitor[]): string {
	return monitors.map((m) => `${m.name}|${m.description}`).sort().join("\n");
}

function recordedConnected(): string | null {
	return existsSync(CONNECTED_FILE) ? readFileSync(CONNECTED_FILE, "utf8") : null;
}

// Reloads Hyprland for the state file, then moves workspaces back (see top).
// Records which screens are plugged in, for auto's change check.
async function apply(layout: Layout): Promise<void> {
	await reloadHyprland();
	await restoreWorkspaces(layout);
	mkdirSync(dirname(CONNECTED_FILE), { recursive: true });
	writeFileSync(CONNECTED_FILE, connectedKey(await connectedMonitors()));
}

function writeState(name: string): void {
	mkdirSync(dirname(STATE_FILE), { recursive: true });
	writeFileSync(STATE_FILE, `${name}\n`);
}

function show(device: Device): void {
	const current = currentLayout(device);
	console.log(`Device:  ${device.product}`);
	console.log(`Folder:  layouts/hosts/${device.folder}`);
	console.log(`Layout:  ${current}${current === device.default ? " (default)" : ""}`);
}

function list(device: Device): void {
	const current = currentLayout(device);
	const layouts = layoutsFor(device);
	if (layouts.length === 0) {
		console.log(`No layouts found in layouts/hosts/${device.folder}/`);
		return;
	}
	for (const name of layouts) {
		const layout = readLayout(device, name);
		const marks = [
			name === current ? "current" : "",
			name === device.default ? "default" : "",
			layout.auto ? "" : "manual only",
		].filter(Boolean).join(", ");
		console.log(`${name.padEnd(12)} ${marks ? `(${marks})` : ""}`);
	}
}

async function set(device: Device, name: string): Promise<void> {
	const layouts = layoutsFor(device);
	if (!layouts.includes(name)) {
		throw new Error(`no layout "${name}" for ${device.folder}. Available: ${layouts.join(", ") || "none"}`);
	}
	writeState(name);
	await apply(readLayout(device, name));
	console.log(`Switched to ${name}`);
}

async function next(device: Device): Promise<void> {
	const layouts = layoutsFor(device);
	if (layouts.length === 0) throw new Error(`no layouts in layouts/hosts/${device.folder}/`);

	const index = layouts.indexOf(currentLayout(device));
	await set(device, layouts[(index + 1) % layouts.length]);
}

async function auto(device: Device, dryRun: boolean): Promise<void> {
	const monitors: Monitor[] = await connectedMonitors();
	const current = currentLayout(device);
	console.log(`Connected: ${monitors.map((m) => m.name).join(", ") || "none"}`);

	if (!dryRun && recordedConnected() === connectedKey(monitors)) {
		console.log(`Plugged-in screens haven't changed, keeping ${current}`);
		return;
	}

	const layouts = layoutsFor(device).map((name) => readLayout(device, name));
	const chosen = chooseAuto(layouts, monitors, device.default);

	if (!chosen) {
		console.log(`No layout matches the connected monitors, keeping ${current}`);
		return;
	}
	if (chosen.name === current) {
		console.log(`Already on ${current}`);
		if (!dryRun) await restoreWorkspaces(chosen);
		return;
	}
	if (dryRun) {
		console.log(`Would switch from ${current} to ${chosen.name}`);
		return;
	}

	writeState(chosen.name);
	await apply(chosen);
	console.log(`Auto-switched to ${chosen.name}`);
}

async function reset(device: Device): Promise<void> {
	rmSync(STATE_FILE, { force: true });
	await apply(readLayout(device, device.default));
	console.log(`Back to the default layout (${device.default})`);
}

async function main(): Promise<void> {
	const [command, argument] = process.argv.slice(2);
	const device = findDevice();

	switch (command) {
		case undefined:
			return show(device);
		case "list":
			return list(device);
		case "set":
			if (!argument) throw new Error("set needs a layout name");
			return set(device, argument);
		case "next":
			return next(device);
		case "auto":
			return auto(device, process.argv.includes("--dry-run"));
		case "reset":
			return reset(device);
		default:
			console.error(USAGE);
			process.exit(2);
	}
}

if (import.meta.main) {
	main().catch((error: unknown) => {
		console.error(`layout.ts: ${error instanceof Error ? error.message : error}`);
		process.exit(1);
	});
}
