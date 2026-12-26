#!/usr/bin/env bun
// Lists stranded workspaces with their windows, so you can open them and move the
// windows over by hand. It never moves anything itself.
//
// Stranded = on a missing or disabled monitor, or in the range of a monitor that
// isn't connected (even if Hyprland moved it onto another screen).
//
// Usage:
//   stranded.ts              list stranded workspaces and their windows
//   stranded.ts focus <id>   focus one stranded workspace

import {
	type HyprMonitor,
	type Workspace,
	allRanges,
	findDevice,
	findStranded,
	hyprJson,
} from "./internal/layout-lib.ts";

type ClientInfo = { class: string; title: string; workspace: { id: number } };

const USAGE = `Usage:
  stranded.ts              list stranded workspaces and their windows
  stranded.ts focus <id>   focus one stranded workspace`;

async function strandedNow(): Promise<{ stranded: Workspace[]; monitors: HyprMonitor[] }> {
	const device = findDevice();
	const [monitors, workspaces] = await Promise.all([
		hyprJson<HyprMonitor[]>(["monitors", "all"]),
		hyprJson<Workspace[]>(["workspaces"]),
	]);
	return { stranded: findStranded(workspaces, monitors, allRanges(device)), monitors };
}

async function list(): Promise<void> {
	const [{ stranded }, clients] = await Promise.all([
		strandedNow(),
		hyprJson<ClientInfo[]>(["clients"]),
	]);

	if (stranded.length === 0) {
		console.log("No stranded workspaces. Every workspace is on a connected monitor.");
		return;
	}

	for (const ws of stranded) {
		console.log(`workspace ${ws.id} (${ws.name}) on ${ws.monitor}: ${ws.windows} window(s)`);
		for (const client of clients.filter((c) => c.workspace.id === ws.id)) {
			console.log(`    ${client.class} - ${client.title}`);
		}
	}
	console.log("\nOpen one with: stranded.ts focus <id>. Then move a window with workspaces.ts move <id>.");
}

async function focus(rawId: string | undefined): Promise<void> {
	const id = Number(rawId);
	if (!rawId || !Number.isInteger(id) || id <= 0) throw new Error("focus needs a workspace id, e.g. focus 11");

	const { stranded } = await strandedNow();
	if (!stranded.some((ws) => ws.id === id)) {
		throw new Error(`workspace ${id} isn't stranded, so there's nothing to open here`);
	}

	const proc = Bun.spawn(["hyprctl", "dispatch", `hl.dsp.focus({ workspace = ${id} })`], {
		stdout: "pipe",
		stderr: "pipe",
	});
	if ((await proc.exited) !== 0) {
		const err = await new Response(proc.stderr).text();
		throw new Error(`focus failed: ${err.trim()}`);
	}
	console.log(`Focused workspace ${id}`);
}

async function main(): Promise<void> {
	const [command, argument] = process.argv.slice(2);
	switch (command) {
		case undefined:
			return list();
		case "focus":
			return focus(argument);
		default:
			console.error(USAGE);
			process.exit(2);
	}
}

if (import.meta.main) {
	main().catch((error: unknown) => {
		console.error(`stranded.ts: ${error instanceof Error ? error.message : error}`);
		process.exit(1);
	});
}
