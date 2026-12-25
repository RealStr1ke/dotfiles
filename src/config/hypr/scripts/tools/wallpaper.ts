#!/usr/bin/env bun
// Sets the wallpaper with awww, starting awww-daemon if it isn't running.
//
// Usage:
//   wallpaper.ts                  set the default wallpaper
//   wallpaper.ts set <image>      set an image (falls back to the default if it isn't one)
//   wallpaper.ts random [dir]     set a random image from dir (default: assets/wallpapers/current)
//   wallpaper.ts shuffle [dir]    change to a random image every 20s, until stopped

import { readdirSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { extname, join, resolve } from "node:path";

const DOTFILES = process.env.DOTFILES_DIR ?? join(homedir(), ".dotfiles");
const DEFAULT_DIR = join(DOTFILES, "assets/wallpapers/current");
const DEFAULT_IMAGE = join(DOTFILES, "assets/wallpapers/collection/catppuccin/cat-sound.png");
const IMAGE_EXTENSIONS = new Set([".png", ".jpg", ".jpeg", ".webp", ".gif", ".bmp"]);
const SHUFFLE_INTERVAL_MS = 20_000;

const USAGE = `Usage:
  wallpaper.ts                  set the default wallpaper
  wallpaper.ts set <image>      set an image (falls back to the default if it isn't one)
  wallpaper.ts random [dir]     set a random image from dir (default: ${DEFAULT_DIR})
  wallpaper.ts shuffle [dir]    change to a random image every 20s, until stopped`;

function isImage(path: string): boolean {
	try {
		// statSync follows symlinks, so a link to an image counts.
		return statSync(path).isFile() && IMAGE_EXTENSIONS.has(extname(path).toLowerCase());
	} catch {
		return false;
	}
}

// Runs a command and returns whether it succeeded, plus its output.
async function run(cmd: string[]): Promise<{ ok: boolean; output: string }> {
	const proc = Bun.spawn(cmd, { stdout: "pipe", stderr: "pipe" });
	const [stdout, stderr, code] = await Promise.all([
		new Response(proc.stdout).text(),
		new Response(proc.stderr).text(),
		proc.exited,
	]);
	return { ok: code === 0, output: (stdout + stderr).trim() };
}

async function daemonRunning(): Promise<boolean> {
	return (await run(["awww", "query"])).ok;
}

// Starts awww-daemon if needed, then waits until it answers (up to 5s).
async function ensureDaemon(): Promise<void> {
	if (await daemonRunning()) return;

	Bun.spawn(["awww-daemon"], { stdin: "ignore", stdout: "ignore", stderr: "ignore" }).unref();

	for (let attempt = 0; attempt < 50; attempt++) {
		await Bun.sleep(100);
		if (await daemonRunning()) return;
	}
	throw new Error("awww-daemon didn't start within 5 seconds");
}

async function setWallpaper(path: string): Promise<void> {
	await ensureDaemon();

	const result = await run([
		"awww", "img", path,
		"--transition-type", "grow",
		"--transition-fps", "144",
		"--transition-duration", "5",
		"--transition-step", "255",
		"--transition-bezier", "0.32,0.0,0.67,0.0",
	]);
	if (!result.ok) throw new Error(`awww img failed for ${path}: ${result.output}`);

	console.log(`Set wallpaper to ${path}`);
}

function pickRandom(dir: string): string {
	let entries: string[];
	try {
		entries = readdirSync(dir);
	} catch {
		throw new Error(`can't read wallpaper folder: ${dir}`);
	}

	const images = entries.map((name) => join(dir, name)).filter(isImage);
	if (images.length === 0) throw new Error(`no images found in ${dir}`);

	return images[Math.floor(Math.random() * images.length)];
}

async function main(): Promise<void> {
	const [command, argument] = process.argv.slice(2);

	switch (command) {
		case undefined:
			await setWallpaper(DEFAULT_IMAGE);
			return;

		case "set": {
			const path = argument ? resolve(argument) : "";
			if (path && isImage(path)) {
				await setWallpaper(path);
			} else {
				console.error(`wallpaper.ts: not an image: ${argument ?? "(none)"}, using the default`);
				await setWallpaper(DEFAULT_IMAGE);
			}
			return;
		}

		case "random":
			await setWallpaper(pickRandom(argument ? resolve(argument) : DEFAULT_DIR));
			return;

		case "shuffle": {
			const dir = argument ? resolve(argument) : DEFAULT_DIR;
			while (true) {
				await setWallpaper(pickRandom(dir));
				await Bun.sleep(SHUFFLE_INTERVAL_MS);
			}
		}

		default:
			console.error(USAGE);
			process.exit(2);
	}
}

main().catch((error: unknown) => {
	console.error(`wallpaper.ts: ${error instanceof Error ? error.message : error}`);
	process.exit(1);
});
