#!/usr/bin/env bun
// Screenshot helper for Hyprland. Ported from screenshot.mjs (zx) to Bun.
// Usage: screenshot.ts <full | slurp | flameshot | swappy | satty>
//
// Only "flameshot" is implemented. The others print "not yet implemented".

import { $ } from "bun";
import { existsSync } from "fs";
import { mkdir } from "fs/promises";
import { homedir } from "os";
import { join } from "path";

const SHOT_DIR = join(homedir(), "Pictures", "Screenshots");
const UNIMPLEMENTED = ["full", "slurp", "swappy", "satty"];
const USAGE = "Usage: screenshot.ts <full | slurp | flameshot | swappy | satty>";

const color = {
	yellow: (s: string) => `\x1b[33m${s}\x1b[0m`,
	green: (s: string) => `\x1b[32m${s}\x1b[0m`,
	gray: (s: string) => `\x1b[90m${s}\x1b[0m`,
	red: (s: string) => `\x1b[31m${s}\x1b[0m`,
};

// Screenshot-[2026-01-31]-(14-05-09).png
function fileName(): string {
	const now = new Date();
	const date = now.toISOString().split("T")[0];
	const time = now.toTimeString().split(" ")[0].replace(/:/g, "-");
	return `Screenshot-[${date}]-(${time}).png`;
}

async function flameshot() {
	await mkdir(SHOT_DIR, { recursive: true });
	// Never overwrite an earlier shot taken in the same second
	const base = fileName();
	let file = join(SHOT_DIR, base);
	for (let n = 2; existsSync(file); n++) {
		file = join(SHOT_DIR, base.replace(/\.png$/, `-${n}.png`));
	}

	// Flameshot picks its own desktop integration from this
	process.env.XDG_CURRENT_DESKTOP = "sway";

	console.log(color.gray("Taking screenshot with Flameshot..."));
	// Flameshot exits non-zero when the selection is cancelled, so don't throw here.
	// A missing file is the real signal.
	await $`flameshot gui --path ${file}`.quiet().nothrow();

	if (!existsSync(file)) {
		console.log(color.yellow("Screenshot aborted. No region was selected."));
		await $`notify-send "Screenshot aborted." "No region was selected."`.quiet().nothrow();
		return;
	}

	console.log(color.green(`Screenshot taken! Saved to ${SHOT_DIR}`));

	// Copy the PNG bytes to the clipboard
	const copy = Bun.spawn(["wl-copy", "--type", "image/png"], { stdin: Bun.file(file) });
	await copy.exited;

	await $`notify-send "Screenshot Taken!" ${`Saved to ${SHOT_DIR}`} -i ${file}`.quiet().nothrow();
}

const mode = process.argv[2];

if (mode === "flameshot") {
	await flameshot();
} else if (mode && UNIMPLEMENTED.includes(mode)) {
	console.log(color.yellow("This feature is not yet implemented."));
	process.exit(1);
} else {
	console.log(color.red("Invalid argument."));
	console.log(color.yellow(USAGE));
	process.exit(2);
}
