#!/usr/bin/env bun
// Battery daemon: watches the battery and sends smart notifications.
// Ported from batteryd.mjs (zx) to Bun. Battery sources, in order: upower, sysfs, acpi.
//
// Usage: batteryd.ts [--debug|-d] [--interval <s>] [--critical <%>] [--low <%>] [--full <%>]

import { $ } from "bun";
import { readdirSync } from "fs";

const CONFIG = {
	thresholds: { critical: 10, low: 30, full: 95 },
	checkInterval: 60, // seconds
	notificationCooldown: 300, // seconds, so the same alert doesn't repeat
	icons: { full: "󰁹", charging: "󰂄", low: "󰁺", critical: "󰁻", unknown: "󰁽" },
	debug: false,
};

type Battery = {
	percentage: number;
	isCharging: boolean;
	isFull: boolean;
	isDischarging: boolean;
	timeRemaining: string | null;
	source: "upower" | "sysfs" | "acpi";
};

type Level = "info" | "error" | "debug";

let lastNotification: string | null = null;
let lastNotificationTime = 0;
let shuttingDown = false;
let wakeSleep: (() => void) | null = null;

function log(level: Level, message: string, ...args: unknown[]) {
	if (level === "debug" && !CONFIG.debug) return;
	console.log(`[${new Date().toISOString()}] [${level.toUpperCase()}] ${message}`, ...args);
}

// Interruptible sleep, so a shutdown signal doesn't wait out the full interval
function sleep(ms: number): Promise<void> {
	return new Promise((resolve) => {
		const timer = setTimeout(resolve, ms);
		wakeSleep = () => {
			clearTimeout(timer);
			resolve();
		};
	});
}

function field(lines: string[], key: string): string | undefined {
	const line = lines.find((l) => l.trim().startsWith(key));
	return line?.split(":").slice(1).join(":").trim();
}

async function batteryFromUpower(): Promise<Battery> {
	const devices = (await $`upower -e`.quiet().text()).split("\n");
	const device = devices.find((line) => line.includes("BAT") || line.includes("battery"));
	if (!device) throw new Error("No battery devices found");

	const lines = (await $`upower -i ${device.trim()}`.quiet().text()).split("\n");
	const percentage = parseInt(field(lines, "percentage") ?? "0", 10) || 0;
	const state = field(lines, "state");

	return {
		percentage,
		isCharging: state === "charging",
		isFull: state === "fully-charged" || percentage >= 100,
		isDischarging: state === "discharging",
		timeRemaining: field(lines, "time to") ?? null,
		source: "upower",
	};
}

async function batteryFromSysfs(): Promise<Battery> {
	const supply = "/sys/class/power_supply";
	const name = readdirSync(supply).find((entry) => entry.startsWith("BAT"));
	if (!name) throw new Error("No BAT* device in sysfs");
	const base = `${supply}/${name}`;

	const capacity = parseInt((await $`cat ${base}/capacity`.quiet().text()).trim(), 10);
	const status = (await $`cat ${base}/status`.quiet().text()).trim().toLowerCase();

	return {
		percentage: capacity,
		isCharging: status === "charging",
		isFull: status === "full" || capacity >= 100,
		isDischarging: status === "discharging",
		timeRemaining: null,
		source: "sysfs",
	};
}

async function batteryFromAcpi(): Promise<Battery> {
	const line = (await $`acpi -b`.quiet().text()).trim();
	const match = line.match(/(\d+)%/);

	return {
		percentage: match ? parseInt(match[1], 10) : 0,
		isCharging: line.includes("Charging"),
		isFull: line.includes("Full"),
		isDischarging: line.includes("Discharging"),
		timeRemaining: null,
		source: "acpi",
	};
}

async function getBattery(): Promise<Battery> {
	const methods = [batteryFromUpower, batteryFromSysfs, batteryFromAcpi];
	for (const method of methods) {
		try {
			const battery = await method();
			log("debug", `Battery info from ${battery.source}:`, battery);
			return battery;
		} catch (error) {
			log("debug", `${method.name} failed:`, (error as Error).message);
		}
	}
	throw new Error("All battery detection methods failed");
}

// Don't repeat the same alert within the cooldown
function shouldNotify(type: string): boolean {
	const recent = Date.now() - lastNotificationTime < CONFIG.notificationCooldown * 1000;
	return !(lastNotification === type && recent);
}

async function sendNotification(urgency: "low" | "normal" | "critical", title: string, body: string, icon = "") {
	try {
		const heading = icon ? `${icon} ${title}` : title;
		await $`notify-send -u ${urgency} ${heading} ${body}`.quiet();
		log("info", `Notification sent: ${title}`);
	} catch (error) {
		log("error", "Failed to send notification:", (error as Error).message);
	}
}

function markNotified(type: string) {
	lastNotification = type;
	lastNotificationTime = Date.now();
}

async function handleBattery(battery: Battery) {
	const { percentage, isCharging, isFull, isDischarging } = battery;

	if (isFull && isCharging && shouldNotify("full")) {
		await sendNotification("low", "Battery is full", "Please unplug the AC adapter to preserve battery health.", CONFIG.icons.full);
		markNotified("full");
		return;
	}

	if (percentage <= CONFIG.thresholds.critical && isDischarging && shouldNotify("critical")) {
		await sendNotification("critical", "Battery critically low!", `Only ${percentage}% remaining. Please plug in the AC adapter immediately.`, CONFIG.icons.critical);
		markNotified("critical");
		return;
	}

	if (percentage <= CONFIG.thresholds.low && isDischarging && shouldNotify("low")) {
		await sendNotification("critical", "Battery low", `${percentage}% remaining. Please plug in the AC adapter soon.`, CONFIG.icons.low);
		markNotified("low");
		return;
	}

	// Back in a good state, so the next alert can fire again
	if (isCharging || percentage > CONFIG.thresholds.low) {
		lastNotification = null;
	}
}

async function monitor() {
	log("info", "Battery daemon started");
	log("info", "Configuration:", CONFIG);

	while (!shuttingDown) {
		try {
			await handleBattery(await getBattery());
		} catch (error) {
			log("error", "Error monitoring battery:", (error as Error).message);
		}
		await sleep(CONFIG.checkInterval * 1000);
	}

	log("info", "Battery daemon stopped");
}

function stop(signal: string) {
	log("info", `Received ${signal}, shutting down gracefully...`);
	shuttingDown = true;
	wakeSleep?.();
}

function printHelp() {
	console.log(
		[
			"Battery Daemon - Smart battery monitoring for Hyprland",
			"",
			"Usage: batteryd.ts [options]",
			"",
			"Options:",
			"  --debug, -d           Enable debug logging",
			`  --interval <seconds>  Check interval (default: ${CONFIG.checkInterval})`,
			`  --critical <percent>  Critical threshold (default: ${CONFIG.thresholds.critical})`,
			`  --low <percent>       Low threshold (default: ${CONFIG.thresholds.low})`,
			`  --full <percent>      Full threshold (default: ${CONFIG.thresholds.full})`,
			"  --help, -h            Show this help message",
			"",
			"Examples:",
			"  batteryd.ts                    # Start with default settings",
			"  batteryd.ts --debug            # Start with debug logging",
			"  batteryd.ts --interval 30      # Check every 30 seconds",
			"  batteryd.ts --critical 5       # Critical at 5%",
		].join("\n"),
	);
}

function parseArgs(args: string[]) {
	if (args.includes("--help") || args.includes("-h")) {
		printHelp();
		process.exit(0);
	}

	CONFIG.debug = args.includes("--debug") || args.includes("-d");

	const numberAfter = (flag: string): number | undefined => {
		const i = args.indexOf(flag);
		if (i === -1 || !args[i + 1]) return undefined;
		const value = parseInt(args[i + 1], 10);
		return Number.isNaN(value) ? undefined : value;
	};

	CONFIG.checkInterval = numberAfter("--interval") ?? CONFIG.checkInterval;
	CONFIG.thresholds.critical = numberAfter("--critical") ?? CONFIG.thresholds.critical;
	CONFIG.thresholds.low = numberAfter("--low") ?? CONFIG.thresholds.low;
	CONFIG.thresholds.full = numberAfter("--full") ?? CONFIG.thresholds.full;
}

async function main() {
	parseArgs(process.argv.slice(2));
	process.on("SIGINT", () => stop("SIGINT"));
	process.on("SIGTERM", () => stop("SIGTERM"));
	process.on("SIGHUP", () => stop("SIGHUP"));

	try {
		const battery = await getBattery();
		log("info", `Battery detected using ${battery.source}: ${battery.percentage}%`);
	} catch (error) {
		log("error", "Failed to start battery daemon:", (error as Error).message);
		process.exit(1);
	}

	await monitor();
}

main().catch((error) => {
	log("error", "Unhandled error:", error);
	process.exit(1);
});
