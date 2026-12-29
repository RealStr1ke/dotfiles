// Central, reactive settings handler for AGS.
//
// All settings live in settings.json (JSON with optional // and /* */ comments).
// Each top-level section is wrapped in an AGS Variable so the UI updates
// automatically whenever the file is saved — no AGS restart required.
//
// Usage:
//   import settings from './utils/settings.js';
//   settings.global.classReplacements.value   // reactive Variable value
//   settings.get('global.classReplacements')  // plain value
//   settings.set('global.classReplacements', { ... }) // set + persist to disk
//   settings.save()                            // persist current state to disk
//   settings.reload()                          // re-read from disk

import { App, Variable } from './imports.js';
import GLib from 'gi://GLib';

const SETTINGS_FILE = `${App.configDir}/settings.json`;
const POLL_MS = 2000;

function stripComments(text) {
	return text
		.replace(/\/\/[^\n\r]*/g, '')
		.replace(/\/\*[\s\S]*?\*\//g, '');
}

function readSettings() {
	try {
		const [ok, raw] = GLib.file_get_contents(SETTINGS_FILE);
		if (!ok) return {};
		return JSON.parse(stripComments(new TextDecoder().decode(raw)));
	} catch (error) {
		console.log(`[settings] failed to load ${SETTINGS_FILE}: ${error.message}`);
		return {};
	}
}

function writeSettings(data) {
	try {
		const content = JSON.stringify(data, null, 2) + '\n';
		const [ok] = GLib.file_set_contents(SETTINGS_FILE, content, content.length);
		if (!ok) throw new Error('file_set_contents returned false');
	} catch (error) {
		console.log(`[settings] failed to save ${SETTINGS_FILE}: ${error.message}`);
	}
}

function toPlain(sections) {
	const out = {};
	for (const [key, variable] of Object.entries(sections)) {
		out[key] = variable.value;
	}
	return out;
}

export function createSettings() {
	const sections = {};
	const initial = readSettings();
	for (const [key, value] of Object.entries(initial)) {
		sections[key] = Variable(value, {});
	}

	const settings = new Proxy(sections, {
		get(target, prop) {
			if (prop === 'get') {
				return (path) => {
					const parts = path.split('.');
					const section = target[parts[0]];
					if (!section) return undefined;
					let val = section.value;
					for (let i = 1; i < parts.length; i++) {
						val = val?.[parts[i]];
						if (val === undefined) return undefined;
					}
					return val;
				};
			}
			if (prop === 'set') {
				return (path, value) => {
					const parts = path.split('.');
					const sectionVar = target[parts[0]];
					if (!sectionVar) return;
					const obj = { ...sectionVar.value };
					let cursor = obj;
					for (let i = 1; i < parts.length - 1; i++) {
						cursor[parts[i]] = { ...cursor[parts[i]] };
						cursor = cursor[parts[i]];
					}
					cursor[parts[parts.length - 1]] = value;
					sectionVar.value = obj;
					writeSettings(toPlain(target));
				};
			}
			if (prop === 'save') {
				return () => { writeSettings(toPlain(target)); };
			}
			if (prop === 'reload') {
				return () => {
					const next = readSettings();
					const current = toPlain(target);
					if (JSON.stringify(next) === JSON.stringify(current)) return;
					for (const [key, value] of Object.entries(next)) {
						if (target[key]) {
							if (JSON.stringify(target[key].value) !== JSON.stringify(value)) {
								target[key].value = value;
							}
						} else {
							target[key] = Variable(value, {});
						}
					}
					for (const key of Object.keys(target)) {
						if (!(key in next)) delete target[key];
					}
				};
			}
			return target[prop];
		},
	});

	// Poll for external edits to settings.json and push them into the Variables.
	GLib.timeout_add(GLib.PRIORITY_DEFAULT, POLL_MS, () => {
		const next = readSettings();
		const current = toPlain(sections);
		if (JSON.stringify(next) !== JSON.stringify(current)) {
			console.log('[settings] settings.json changed, reloading...');
			for (const [key, value] of Object.entries(next)) {
				if (sections[key]) {
					if (JSON.stringify(sections[key].value) !== JSON.stringify(value)) {
						sections[key].value = value;
					}
				} else {
					sections[key] = Variable(value, {});
				}
			}
			for (const key of Object.keys(sections)) {
				if (!(key in next)) delete sections[key];
			}
		}
		return GLib.SOURCE_CONTINUE;
	});

	return settings;
}

export const settings = createSettings();
export default settings;
