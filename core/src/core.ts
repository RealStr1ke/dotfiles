import * as fs from 'fs';
import toml from 'toml';
import path from 'path';
import os from 'os';
import * as readline from 'readline/promises';
import * as utils from './utils/utils';

// One config.toml entry that applies to this machine
export interface Entry {
	name: string;
	source: string; // absolute path in the repo
	target: string; // absolute path where the link goes
	type?: 'file' | 'folder';
	platform?: string;
}

const MAX_ENTRIES = 1000;
const MAX_CONFIG_BYTES = 1024 * 1024;

// Paths a link must never point into
const LINUX_SYSTEM_DIRS = ['/etc', '/usr', '/bin', '/sbin', '/var', '/sys', '/proc'];
const WINDOWS_SYSTEM_DIRS = ['c:\\windows', 'c:\\program files', 'c:\\program files (x86)'];

class Dotfiles {
	private dotfilesPath: string;
	private homeDir: string;
	private entries: Entry[] | null = null;
	// Links created or replaced by the last install() call
	public lastChanges = 0;
	private backupRoot: string;

	constructor() {
		this.dotfilesPath = utils.getDotfilesDir();
		this.homeDir = os.homedir();
		// Only created when something is actually replaced
		this.backupRoot = path.join(this.dotfilesPath, 'backup', `backup-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`);
	}

	// Reads config.toml, checks every entry, and keeps the ones for this platform.
	// Throws on a bad config so nothing runs against it.
	loadConfig(): void {
		const configPath = path.join(this.dotfilesPath, 'src', 'config.toml');
		if (!fs.existsSync(configPath)) throw new Error(`config.toml not found at ${configPath}`);

		const content = fs.readFileSync(configPath, 'utf8');
		if (content.length > MAX_CONFIG_BYTES) throw new Error('config.toml is too large (max 1MB)');

		const parsed = toml.parse(content);
		const symlinks = parsed.symlinks ?? {};
		if (typeof symlinks !== 'object' || Array.isArray(symlinks)) throw new Error('config.toml: [symlinks] must be a table');

		const names = Object.keys(symlinks);
		if (names.length > MAX_ENTRIES) throw new Error(`Too many symlinks defined (max ${MAX_ENTRIES})`);

		const platform = utils.currentPlatform();
		const kept: Entry[] = [];
		const skipped: string[] = [];

		for (const name of names) {
			const item = symlinks[name];
			if (!item || typeof item !== 'object') throw new Error(`'${name}' must have source and target`);
			if (typeof item.source !== 'string' || !item.source) throw new Error(`'${name}' is missing a source`);
			if (typeof item.target !== 'string' || !item.target) throw new Error(`'${name}' is missing a target`);
			if (item.type !== undefined && !['file', 'folder'].includes(item.type)) throw new Error(`'${name}': type must be 'file' or 'folder'`);
			if (item.platform !== undefined && !utils.PLATFORMS.includes(item.platform)) {
				throw new Error(`Invalid platform for '${name}': '${item.platform}' (use ${utils.PLATFORMS.join(', ')})`);
			}

			// No platform key means every platform
			if (item.platform !== undefined && item.platform !== platform) {
				skipped.push(`${name} (${item.platform} only)`);
				continue;
			}

			const source = path.isAbsolute(item.source) ? item.source : path.resolve(this.dotfilesPath, item.source);
			const target = path.isAbsolute(item.target) ? item.target : path.resolve(this.homeDir, item.target.replace(/^~\//, ''));

			// Relative targets must stay inside the home folder
			if (!path.isAbsolute(item.target) && !this.isInside(target, this.homeDir)) {
				throw new Error(`'${name}': target resolves outside the home folder (${target})`);
			}
			if (this.isSystemPath(target)) throw new Error(`'${name}': target is a system directory (${target})`);

			kept.push({ name, source, target, type: item.type, platform: item.platform });
		}

		this.entries = kept;
		utils.log('info', `Platform: ${platform}. ${kept.length} entries apply, ${skipped.length} skipped`);
		if (skipped.length > 0) utils.log('info', `Skipped for this platform: ${skipped.join(', ')}`);
	}

	private getEntries(): Entry[] {
		if (!this.entries) throw new Error('Config not loaded. Call loadConfig() first.');
		return this.entries;
	}

	private isInside(child: string, parent: string): boolean {
		const rel = path.relative(parent, child);
		return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel));
	}

	private isSystemPath(p: string): boolean {
		if (utils.detectPlatform() === 'windows') {
			const lower = p.toLowerCase();
			return WINDOWS_SYSTEM_DIRS.some(dir => lower.startsWith(dir));
		}
		return LINUX_SYSTEM_DIRS.some(dir => p.startsWith(dir));
	}

	// What's wrong with one link, or null when it's correct.
	private linkProblem(source: string, target: string): string | null {
		if (!fs.existsSync(source)) return `source is missing (${source})`;

		let stat: fs.Stats;
		try {
			stat = fs.lstatSync(target);
		} catch {
			return `not linked yet (${target})`;
		}
		if (!stat.isSymbolicLink()) return `a real file or folder is in the way (${target})`;

		let actual: string;
		try {
			actual = fs.realpathSync(target);
		} catch {
			return `broken link (${target})`;
		}
		const expected = fs.realpathSync(source);
		return actual === expected ? null : `links to ${actual}, expected ${expected}`;
	}

	private backupDestination(target: string): string {
		const rel = this.isInside(target, this.homeDir) ? path.relative(this.homeDir, target) : path.basename(target);
		const dest = path.join(this.backupRoot, rel.replace(/\.\./g, '_'));
		if (!dest.startsWith(this.backupRoot + path.sep)) throw new Error(`Refusing to back up to ${dest}`);
		return dest;
	}

	private createLink(linkSource: string, target: string, type: 'dir' | 'file') {
		fs.mkdirSync(path.dirname(target), { recursive: true });
		try {
			fs.symlinkSync(linkSource, target, type);
		} catch (e: any) {
			if (utils.detectPlatform() === 'windows' && e.code === 'EPERM') {
				throw new Error(`Windows blocked the symlink for ${target}. Turn on Developer Mode (Settings > System > For developers), then run install again.`);
			}
			throw e;
		}
	}

	// Links every entry. Without force, it changes nothing if any link would replace a real file or a wrong link.
	install(opts: { force: boolean; dryRun: boolean }): boolean {
		const entries = this.getEntries();
		const { force, dryRun } = opts;

		const missing = new Set<string>();
		const conflicts: string[] = [];
		for (const entry of entries) {
			if (!fs.existsSync(entry.source)) {
				missing.add(entry.name);
				utils.log('error', `Source for '${entry.name}' is missing (${entry.source}). Skipping it.`);
				continue;
			}
			const problem = this.linkProblem(entry.source, entry.target);
			if (problem && !problem.startsWith('not linked yet')) conflicts.push(`${entry.name}: ${problem}`);
		}

		if (conflicts.length > 0 && !force) {
			utils.log('error', `Nothing was changed. ${conflicts.length} link(s) would replace existing files:`);
			for (const conflict of conflicts) utils.log('warn', conflict);
			utils.log('error', 'Run again with --force to replace them. Each one is backed up first.');
			process.exitCode = 1;
			return false;
		}

		let created = 0;
		let replaced = 0;
		let correct = 0;
		let errors = missing.size;

		for (const entry of entries) {
			if (missing.has(entry.name)) continue;
			try {
				const problem = this.linkProblem(entry.source, entry.target);
				if (problem === null) {
					correct++;
					continue;
				}

				const replacing = !problem.startsWith('not linked yet');
				if (replacing) {
					const dest = this.backupDestination(entry.target);
					if (dryRun) {
						utils.log('info', `Would back up ${entry.target} to ${dest}`);
					} else {
						fs.mkdirSync(path.dirname(dest), { recursive: true });
						fs.renameSync(entry.target, dest);
						utils.log('info', `Backed up ${entry.target} to ${dest}`);
					}
				}

				const linkSource = fs.realpathSync(entry.source);
				const isDir = entry.type ? entry.type === 'folder' : fs.statSync(linkSource).isDirectory();
				if (dryRun) {
					utils.log('info', `Would link ${entry.target} -> ${linkSource}`);
				} else {
					this.createLink(linkSource, entry.target, isDir ? 'dir' : 'file');
					utils.log('success', `Linked ${entry.target} -> ${linkSource}`);
				}
				if (replacing) replaced++;
				else created++;
			} catch (e: any) {
				errors++;
				utils.log('error', `Failed for '${entry.name}': ${e?.message || e}`);
			}
		}

		this.lastChanges = created + replaced;
		const verb = dryRun ? 'would be' : 'were';
		utils.log('info', `Summary: ${created} ${verb} linked, ${replaced} ${verb} replaced, ${correct} already correct, ${errors} error(s), ${entries.length} entries`);
		if (dryRun) utils.log('info', 'Dry run complete: nothing was changed.');
		if (errors > 0) process.exitCode = 1;
		return errors === 0;
	}

	// Checks every entry without changing anything. Returns true when all are good.
	status(): boolean {
		const entries = this.getEntries();
		const problems: string[] = [];
		for (const entry of entries) {
			const problem = this.linkProblem(entry.source, entry.target);
			if (problem) problems.push(`${entry.name}: ${problem}`);
		}

		utils.log('info', `${entries.length - problems.length} of ${entries.length} links are correct`);
		for (const problem of problems) utils.log('warn', problem);

		if (problems.length > 0) {
			utils.log('error', `${problems.length} problem(s). Run 'dots install --dry-run' to see what install would change.`);
			return false;
		}
		utils.log('info', 'Everything is linked.');
		return true;
	}

	// Lists the links this repo owns, then asks before removing them. --force answers yes.
	async uninstall(opts: { force: boolean; dryRun: boolean }): Promise<boolean> {
		const entries = this.getEntries();
		const { force, dryRun } = opts;

		// Only links that point at this repo's source. Anything else is left alone.
		const owned = entries.filter(entry => {
			try {
				return fs.lstatSync(entry.target).isSymbolicLink() && fs.realpathSync(entry.target) === fs.realpathSync(entry.source);
			} catch {
				return false;
			}
		});

		if (owned.length === 0) {
			utils.log('info', 'No dotfiles links found. Nothing to remove.');
			return true;
		}

		const count = `${owned.length} link${owned.length === 1 ? '' : 's'}`;
		utils.log('warn', `These ${count} will be removed:`);
		for (const entry of owned) console.log(`  ${entry.target}`);

		if (dryRun) {
			utils.log('info', 'Dry run: nothing was removed.');
			return true;
		}

		if (!force) {
			if (!process.stdin.isTTY) {
				utils.log('error', 'No terminal to ask on. Run with --force to remove them without asking.');
				process.exitCode = 1;
				return false;
			}
			const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
			const answer = await rl.question(`Remove ${count}? [y/N] `);
			rl.close();
			if (!/^y(es)?$/i.test(answer.trim())) {
				utils.log('info', 'Cancelled. Nothing was removed.');
				return true;
			}
		}

		let removed = 0;
		let errors = 0;
		for (const entry of owned) {
			try {
				fs.unlinkSync(entry.target);
				removed++;
			} catch (e: any) {
				errors++;
				utils.log('error', `Failed to remove ${entry.target}: ${e?.message || e}`);
			}
		}
		utils.log('info', `Removed ${removed} link(s), ${errors} error(s).`);
		if (errors > 0) process.exitCode = 1;
		return errors === 0;
	}
}

export default Dotfiles;
