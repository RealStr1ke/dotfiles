// Import AGS + modules + other imports
import GLib from 'gi://GLib';
import Gdk from 'gi://Gdk?version=3.0';
import { App, Utils, Service } from './modules/utils/imports.js';
import AppLauncher from './modules/applauncher/applauncher.js';
import Bar from './modules/bar/bar.js';
import { killOtherNotifDaemons } from './modules/utils/utils.js';
import SCSS from './modules/utils/scss.js';

// Setup
SCSS(); // Compile SCSS
killOtherNotifDaemons(); // Kill other notification daemons

// SCSS Watcher. One save fires several events, so wait until they stop for
// 250 ms before recompiling.
let scssTimer = 0;
Utils.subprocess([
	'inotifywait',
	'--quiet',
	'--recursive',
	'--event', 'create,modify,move,delete',
	'-m', App.configDir + '/assets/styles',
], () => {
	if (scssTimer) GLib.source_remove(scssTimer);
	scssTimer = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 250, () => {
		scssTimer = 0;
		SCSS();
		return GLib.SOURCE_REMOVE;
	});
});

const hyprland = await Service.import('hyprland');

let currentMonitorCount = hyprland.monitors.length;

// Monitor configurations - checks in order until a match is found
const monitorConfigs = [
	{
		name: 'docked-dual-monitor',
		enabled: true,
		condition: (monitors) => {
			const hasHdmi = monitors.some(m => m.name === 'HDMI-A-1' && !m.disabled);
			const hasLaptop = monitors.some(m => /^eDP-\d+$/.test(m.name) && !m.disabled);
			return hasHdmi && hasLaptop;
		},
		barMonitor: 'HDMI-A-1',
	},
	{
		name: 'hdmi-only',
		enabled: true,
		condition: (monitors) => monitors.some(m => m.name === 'HDMI-A-1' && !m.disabled),
		barMonitor: 'HDMI-A-1',
	},
	{
		name: 'laptop-primary',
		enabled: true,
		condition: (monitors) => monitors.some(m => m.name === 'eDP-1' && !m.disabled),
		barMonitor: 'eDP-1',
	},
	{
		name: 'laptop-fallback',
		enabled: true,
		condition: (monitors) => monitors.some(m => /^eDP-\d+$/.test(m.name) && !m.disabled),
		barMonitor: (monitors) => {
			const edp = monitors.find(m => /^eDP-\d+$/.test(m.name) && !m.disabled);
			return edp?.name || null;
		},
	},
	{
		name: 'fallback',
		enabled: true,
		condition: () => true,
		barMonitor: 0,
	},
];

// The bar takes a GDK monitor index, and GDK doesn't use Hyprland's order.
// Match by position instead: the GDK monitor at the same x/y as the Hyprland one.
function gdkIndexFor(name) {
	const mon = hyprland.monitors.find(m => m.name === name);
	if (!mon) return -1;
	const display = Gdk.Display.get_default();
	for (let i = 0; i < display.get_n_monitors(); i++) {
		const geo = display.get_monitor(i).get_geometry();
		if (geo.x === mon.x && geo.y === mon.y) return i;
	}
	return -1;
}

function getPreferredMonitorIndex() {
	const mons = hyprland.monitors;

	// Find the first matching configuration
	for (const config of monitorConfigs) {
		if (config.enabled && config.condition(mons)) {
			const monitorTarget = typeof config.barMonitor === 'function'
				? config.barMonitor(mons)
				: config.barMonitor;

			// If it's a string (monitor name), find its GDK index
			if (typeof monitorTarget === 'string') {
				const idx = gdkIndexFor(monitorTarget);
				if (idx !== -1) return idx;
			}
			// If it's a number, return it directly
			else if (typeof monitorTarget === 'number') {
				return monitorTarget;
			}
		}
	}

	// Ultimate fallback
	return 0;
}

let currentTargetIndex = getPreferredMonitorIndex();

function applyWindows(targetIdx) {
	App.config({
		windows: [
			Bar({ monitor: targetIdx }),
			AppLauncher(),
		],
	});
}

// Initial setup
applyWindows(currentTargetIndex);

function reloadBars() {
	const newMonitorCount = hyprland.monitors.length;
	const newTargetIndex = getPreferredMonitorIndex();

	// Reload if monitor count changed OR target monitor changed
	if (newMonitorCount !== currentMonitorCount || newTargetIndex !== currentTargetIndex) {
		currentMonitorCount = newMonitorCount;
		currentTargetIndex = newTargetIndex;

		// Close all windows
		const currentWindows = App.windows.slice();
		currentWindows.forEach((window) => {
			App.closeWindow(window.name);
			App.removeWindow(window);
		});

		// Add new windows
		applyWindows(currentTargetIndex);
	}
}

// Move the bar as soon as Hyprland reports a monitor change
hyprland.connect('monitor-added', reloadBars);
hyprland.connect('monitor-removed', reloadBars);
