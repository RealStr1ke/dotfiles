// Shared helpers for layout.ts, layout-watch.ts, and stranded.ts.
// Reads this device's layouts, talks to hyprctl, and works out which workspaces
// are stranded and where they belong.

import { existsSync, readFileSync, readdirSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

export const HOME = homedir();
export const HYPR_DIR = join(HOME, ".config/hypr");
export const HOSTS_DIR = join(HYPR_DIR, "layouts", "hosts");
export const STATE_FILE = join(HOME, ".local/state/hypr/layout");
const PRODUCT_FILE = "/sys/class/dmi/id/product_name";

export type Device = { product: string; folder: string; default: string };
// A monitor that's on, as hyprctl reports it.
export type Monitor = { name: string; description: string };
// Any monitor, including disabled ones (hyprctl monitors all).
export type HyprMonitor = Monitor & { disabled: boolean };
export type Workspace = { id: number; name: string; monitor: string; windows: number };
export type Range = { output: string; from: number; to: number };
export type Layout = {
	name: string;
	auto: boolean;
	// Each output is "desc:<monitor description>" or a connector name like "HDMI-A-1".
	outputs: string[];
	workspaces: { workspace: number; monitor: string }[];
	ranges: Range[];
};

// Prints what a layout file says, so we don't have to parse Lua ourselves.
const LUA_DUMP = `
local p = dofile(os.getenv("LAYOUT_FILE"))
print(p.auto == false and "auto=false" or "auto=true")
for _, m in ipairs(p.monitors or {}) do print("monitor=" .. m.output) end
for _, w in ipairs(p.workspaces or {}) do print("ws=" .. w.workspace .. "|" .. w.monitor) end
for _, r in ipairs(p.ranges or {}) do print("range=" .. r.output .. "|" .. r.from .. "|" .. r.to) end
`;

export async function hyprJson<T>(args: string[]): Promise<T> {
	const proc = Bun.spawn(["hyprctl", ...args, "-j"], { stdout: "pipe", stderr: "pipe" });
	if ((await proc.exited) !== 0) {
		const err = await new Response(proc.stderr).text();
		throw new Error(`hyprctl ${args.join(" ")} failed: ${err.trim()}`);
	}
	return JSON.parse(await new Response(proc.stdout).text()) as T;
}

// Monitors on, from hyprctl. LAYOUT_TEST_MONITORS replaces this for tests.
export async function enabledMonitors(): Promise<Monitor[]> {
	if (process.env.LAYOUT_TEST_MONITORS) {
		return JSON.parse(process.env.LAYOUT_TEST_MONITORS) as Monitor[];
	}
	const data = await hyprJson<HyprMonitor[]>(["monitors"]);
	return data.map((m) => ({ name: m.name, description: m.description }));
}

// Monitors plugged in, whether or not they're switched on. A screen that a
// layout turned off is still connected, so plugging it in should bring it back.
export async function connectedMonitors(): Promise<Monitor[]> {
	if (process.env.LAYOUT_TEST_MONITORS) {
		return JSON.parse(process.env.LAYOUT_TEST_MONITORS) as Monitor[];
	}
	const data = await hyprJson<HyprMonitor[]>(["monitors", "all"]);
	return data.map((m) => ({ name: m.name, description: m.description }));
}

export function matches(output: string, monitor: Monitor): boolean {
	return output.startsWith("desc:")
		? monitor.description === output.slice("desc:".length)
		: monitor.name === output;
}

// Reads layouts/hosts/devices.lua. Its entries look like:
//   ["PRODUCT NAME"] = { folder = "laptop", default = "solo" },
export function findDevice(): Device {
	const product = existsSync(PRODUCT_FILE) ? readFileSync(PRODUCT_FILE, "utf8").trim() : "";
	const source = readFileSync(join(HOSTS_DIR, "devices.lua"), "utf8");
	const entry = /\["([^"]+)"\]\s*=\s*\{\s*folder\s*=\s*"([^"]+)",\s*default\s*=\s*"([^"]+)"/g;

	for (const match of source.matchAll(entry)) {
		if (match[1] === product) {
			return { product, folder: match[2], default: match[3] };
		}
	}
	return { product: product || "(unknown)", folder: "generic", default: "default" };
}

export function layoutsFor(device: Device): string[] {
	const dir = join(HOSTS_DIR, device.folder);
	if (!existsSync(dir)) return [];
	return readdirSync(dir)
		.filter((name) => name.endsWith(".lua"))
		.map((name) => name.slice(0, -".lua".length))
		.sort();
}

export function readLayout(device: Device, name: string): Layout {
	const file = join(HOSTS_DIR, device.folder, `${name}.lua`);
	const result = Bun.spawnSync(["lua", "-e", LUA_DUMP], {
		env: { ...process.env, LAYOUT_FILE: file },
		stdout: "pipe",
		stderr: "pipe",
	});
	if (result.exitCode !== 0) {
		throw new Error(`couldn't read ${file}: ${result.stderr.toString().trim()}`);
	}

	const layout: Layout = { name, auto: true, outputs: [], workspaces: [], ranges: [] };
	for (const line of result.stdout.toString().split("\n")) {
		if (line === "auto=false") layout.auto = false;
		else if (line.startsWith("monitor=")) layout.outputs.push(line.slice("monitor=".length));
		else if (line.startsWith("ws=")) {
			const [workspace, monitor] = line.slice("ws=".length).split("|");
			layout.workspaces.push({ workspace: Number(workspace), monitor });
		} else if (line.startsWith("range=")) {
			const [output, from, to] = line.slice("range=".length).split("|");
			layout.ranges.push({ output, from: Number(from), to: Number(to) });
		}
	}
	return layout;
}

// Every range from every layout of this device, without duplicates.
export function allRanges(device: Device): Range[] {
	const seen = new Map<string, Range>();
	for (const name of layoutsFor(device)) {
		for (const range of readLayout(device, name).ranges) {
			seen.set(`${range.output}|${range.from}|${range.to}`, range);
		}
	}
	return [...seen.values()];
}

// Stranded: a workspace is on a missing or disabled monitor, or its id sits in the
// range of a monitor that isn't connected (Hyprland often moves those onto the
// laptop screen when the external one goes away). Special workspaces are skipped.
export function findStranded(workspaces: Workspace[], monitors: HyprMonitor[], ranges: Range[]): Workspace[] {
	const enabled = monitors.filter((m) => !m.disabled);
	const ownerConnected = (range: Range) => enabled.some((m) => matches(range.output, m));

	return workspaces
		.filter((ws) => {
			if (!(ws.id > 0)) return false;
			if (!enabled.some((m) => m.name === ws.monitor)) return true;
			return ranges.some(
				(r) => !ownerConnected(r) && ws.id >= r.from && ws.id <= r.to,
			);
		})
		.sort((a, b) => a.id - b.id);
}

// Where workspaces belong: for each connected range owner, every workspace in
// its range that sits on another monitor goes to the owner. Ranges don't overlap,
// so each workspace is planned at most once.
export function planRestores(
	ranges: Range[],
	workspaces: Workspace[],
	monitors: Monitor[],
): { id: number; monitor: string }[] {
	const plan: { id: number; monitor: string }[] = [];
	for (const range of ranges) {
		const owner = monitors.find((m) => matches(range.output, m));
		if (!owner) continue;
		for (const ws of workspaces) {
			if (ws.id > 0 && ws.id >= range.from && ws.id <= range.to && ws.monitor !== owner.name) {
				plan.push({ id: ws.id, monitor: owner.name });
			}
		}
	}
	return plan;
}

// Picks the auto layout with the most monitors that are all connected.
// Ties go to the device default. Returns null when nothing matches.
export function chooseAuto(layouts: Layout[], monitors: Monitor[], defaultName: string): Layout | null {
	const candidates = layouts.filter(
		(layout) =>
			layout.auto &&
			layout.outputs.length > 0 &&
			layout.outputs.every((output) => monitors.some((m) => matches(output, m))),
	);
	if (candidates.length === 0) return null;

	candidates.sort(
		(a, b) =>
			b.outputs.length - a.outputs.length ||
			Number(b.name === defaultName) - Number(a.name === defaultName),
	);
	return candidates[0];
}

// Workspace N as seen on a monitor: N maps into that monitor's range from the
// layouts. With the laptop range 1-10 and the external 11-20, workspace 1 on the
// external screen is 11. With no range for the monitor, N is used as it is.
export function workspaceFor(n: number, monitor: Monitor, ranges: Range[]): number {
	const range = ranges.find((r) => matches(r.output, monitor));
	return range ? range.from - 1 + n : n;
}
