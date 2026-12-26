import { platform, homedir } from 'os';
import { join } from 'path';

// Types
export type Platform = 'linux' | 'macos' | 'windows' | 'unknown';
export type LogLevel = 'info' | 'warn' | 'error' | 'success' | 'debug';

// Platforms a config entry can be limited to (see the `platform` key in config.toml)
export const PLATFORMS = ['linux', 'windows', 'macos'];

export function detectPlatform(): Platform {
	switch (platform()) {
		case 'linux': return 'linux';
		case 'darwin': return 'macos';
		case 'win32': return 'windows';
		default: return 'unknown';
	}
}

// The platform used to pick config entries. DOTS_PLATFORM overrides it, so the
// Windows entries can be dry-run on Linux. OS-specific code still uses the real OS.
export function currentPlatform(): string {
	const override = process.env.DOTS_PLATFORM;
	if (override) {
		if (!PLATFORMS.includes(override)) {
			throw new Error(`DOTS_PLATFORM must be one of: ${PLATFORMS.join(', ')}`);
		}
		return override;
	}
	return detectPlatform();
}

// Logging
export function log(level: LogLevel, message: string, ...args: any[]): void {
	const timestamp = new Date().toLocaleTimeString();
	const colors = {
		info: '\x1b[36m', // cyan
		warn: '\x1b[33m', // yellow
		error: '\x1b[31m', // red
		success: '\x1b[32m', // green
		debug: '\x1b[35m', // magenta
	};
	const reset = '\x1b[0m';

	const prefix = `${colors[level]}[${timestamp}] ${level.toUpperCase()}${reset}`;
	console.log(`${prefix} ${message}`, ...args);
}

function getEnv(key: string, defaultValue: string = ''): string {
	return process.env[key] || defaultValue;
}

function expandHome(path: string): string {
	if (!path) return path;
	if (path.startsWith('~/')) return join(homedir(), path.slice(2));
	if (path.includes('%USERPROFILE%')) return path.replace('%USERPROFILE%', homedir());
	return path;
}

// The repo location: DOTFILES_DIR if set, otherwise ~/.dotfiles on every OS
export function getDotfilesDir(): string {
	const envDir = getEnv('DOTFILES_DIR');

	if (envDir) {
		const expandedDir = expandHome(envDir);
		if (expandedDir.includes('..') || expandedDir.startsWith('/etc') || expandedDir.startsWith('/usr')) {
			log('warn', 'DOTFILES_DIR environment variable points to unsafe location, using default');
		} else {
			return expandedDir;
		}
	}

	return join(homedir(), '.dotfiles');
}
