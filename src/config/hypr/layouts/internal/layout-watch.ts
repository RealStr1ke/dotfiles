#!/usr/bin/env bun
// Runs `layout.ts auto` on login, then again whenever a monitor is plugged in or out.
// Two sources, because Hyprland sends no monitor-added event for a screen a layout
// has switched off, so plug-ins are seen through the kernel's DRM hotplug events
// (udevadm). Unplugs come from Hyprland's event socket (socket2). Nothing polls.
//
// Started from hyprland.lua. Only one watcher runs at a time.

import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

const LAYOUT_SCRIPT = join(dirname(import.meta.path), "..", "layout.ts");
const DEBOUNCE_MS = 2000; // monitors send several events in a row, and Hyprland needs a moment to register a plug
const MONITOR_EVENT = /^monitor(added|removed)(v2)?>>/;
const DRM_HOTPLUG = /\schange\s.*\(drm\)/;

const runtimeDir = process.env.XDG_RUNTIME_DIR;
const signature = process.env.HYPRLAND_INSTANCE_SIGNATURE;
if (!runtimeDir || !signature) {
	console.error("layout-watch.ts: Hyprland isn't running (no XDG_RUNTIME_DIR or HYPRLAND_INSTANCE_SIGNATURE)");
	process.exit(1);
}

const socketPath = join(runtimeDir, "hypr", signature, ".socket2.sock");
const lockPath = join(runtimeDir, "layout-watch.pid");

// Exit if another watcher is already running.
if (existsSync(lockPath)) {
	const pid = Number(readFileSync(lockPath, "utf8"));
	if (pid && pid !== process.pid) {
		try {
			process.kill(pid, 0);
			console.error(`layout-watch.ts: already running (pid ${pid})`);
			process.exit(0);
		} catch {
			// that process is gone, so the lock is stale
		}
	}
}
writeFileSync(lockPath, String(process.pid));
process.on("exit", () => rmSync(lockPath, { force: true }));

async function runAuto(): Promise<void> {
	const proc = Bun.spawn([process.execPath, LAYOUT_SCRIPT, "auto"], {
		stdout: "inherit",
		stderr: "inherit",
	});
	await proc.exited;
}

// Debounced: one run per burst of monitor events.
let timer: ReturnType<typeof setTimeout> | undefined;
function scheduleAuto(): void {
	clearTimeout(timer);
	timer = setTimeout(() => void runAuto(), DEBOUNCE_MS);
}

// Plug-ins: kernel DRM hotplug events. A "change" on a drm device means a connector changed.
async function watchHotplug(): Promise<void> {
	const proc = Bun.spawn(["udevadm", "monitor", "--udev", "--subsystem-match=drm"], {
		stdout: "pipe",
		stderr: "ignore",
	});
	const reader = proc.stdout.pipeThrough(new TextDecoderStream()).getReader();
	let text = "";
	while (true) {
		const { value, done } = await reader.read();
		if (done) break;
		text += value;
		let newline = text.indexOf("\n");
		while (newline !== -1) {
			const line = text.slice(0, newline);
			text = text.slice(newline + 1);
			if (DRM_HOTPLUG.test(line)) {
				console.log(`${new Date().toISOString()} hotplug: ${line.trim()}`);
				scheduleAuto();
			}
			newline = text.indexOf("\n");
		}
	}
	console.error("layout-watch.ts: udevadm stopped, hotplug events are off");
}
void watchHotplug();

let buffer = "";
const decoder = new TextDecoder();

await Bun.connect({
	unix: socketPath,
	socket: {
		data(_socket, chunk) {
			buffer += decoder.decode(chunk);
			let newline = buffer.indexOf("\n");
			while (newline !== -1) {
				const line = buffer.slice(0, newline);
				buffer = buffer.slice(newline + 1);
				if (MONITOR_EVENT.test(line)) {
					console.log(`${new Date().toISOString()} event: ${line}`);
					scheduleAuto();
				}
				newline = buffer.indexOf("\n");
			}
		},
		close() {
			console.error("layout-watch.ts: Hyprland closed the event socket, exiting");
			process.exit(0);
		},
		error(_socket, error) {
			console.error(`layout-watch.ts: socket error: ${error.message}`);
			process.exit(1);
		},
	},
});

// Pick the right layout for what's connected right now (login case).
await runAuto();
