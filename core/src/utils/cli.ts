import * as fs from 'fs';
import * as readline from 'readline';
import * as path from 'path';
import Dotfiles from '../core';
import * as utils from './utils';

interface CliOptions {
	force: boolean;
	dryRun: boolean;
	verbose: boolean;
	yes: boolean;
}

class CLI {
	private options: CliOptions = { force: false, dryRun: false, verbose: false, yes: false };
	private dotfiles = new Dotfiles();

	public async run(args: string[]) {
		const [command = 'help', ...flags] = args;

		if (command === 'theme') {
			await this.handleThemeCommand(args);
			return;
		}

		switch (command) {
			case 'install':
				this.parseFlags(flags);
				return this.install();
			case 'status':
				this.parseFlags(flags);
				return this.status();
			case 'uninstall':
				this.parseFlags(flags);
				return this.uninstall();
			case 'help':
			case '--help':
			case '-h':
				return this.help();
			default:
				console.error(`Unknown command: ${command}`);
				console.error('Commands: install, status, uninstall, theme, help');
				process.exit(2);
		}
	}

	private async handleThemeCommand(args: string[]) {
		// Parse options for theme command more flexibly
		const themeArgs: string[] = [];
		const options: CliOptions & {
			accent?: string;
			apps?: string;
			themeMode?: string;
		} = {
			force: false,
			dryRun: false,
			verbose: false,
			yes: false,
		};

		// Skip 'theme' command itself
		for (let i = 1; i < args.length; i++) {
			const arg = args[i];
			switch (arg) {
				case '--dry-run':
					options.dryRun = true;
					break;
				case '--verbose':
					options.verbose = true;
					break;
				case '--dark':
					options.themeMode = 'dark';
					break;
				case '--light':
					options.themeMode = 'light';
					break;
				default:
					// Handle --accent flag
					if (arg.startsWith('--accent=')) {
						options.accent = arg.split('=')[1];
					} else if (arg === '--accent' && i + 1 < args.length) {
						options.accent = args[i + 1];
						i++; // Skip next arg since we consumed it
					} else if (arg.startsWith('--apps=')) {
						options.apps = arg.split('=')[1];
					} else if (arg === '--apps' && i + 1 < args.length) {
						options.apps = args[i + 1];
						i++; // Skip next arg since we consumed it
					} else if (arg.startsWith('--')) {
						console.error(`Unknown option: ${arg}`);
						process.exit(1);
					} else {
						// Otherwise, it's a theme command argument
						themeArgs.push(arg);
					}
					break;
			}
		}

		Object.assign(this.options, options);

		// Import theme engine and handle theme commands
		const { ThemeEngine } = await import('./theme');
		const themeEngine = new ThemeEngine();

		const subcommand = themeArgs[0] || 'help';
		const subArgs = themeArgs.slice(1);

		await this.handleThemeSubcommand(themeEngine, subcommand, subArgs, options);
	}

	private async handleThemeSubcommand(themeEngine: any, subcommand: string, args: string[], options: any): Promise<void> {
		try {
			switch (subcommand) {
				case 'list':
					await this.listThemes(themeEngine);
					break;
				case 'current':
					await this.showCurrentTheme(themeEngine);
					break;
				case 'set':
				case 'apply':
					if (!args[0]) {
						console.error('❌ Theme name required. Usage: dots theme set <theme-name> [--accent color]');
						process.exit(1);
					}
					await this.applyTheme(themeEngine, args[0], options);
					break;
				case 'preview':
					if (!args[0]) {
						console.error('❌ Theme name required. Usage: dots theme preview <theme-name> [--accent color]');
						process.exit(1);
					}
					await this.previewTheme(themeEngine, args[0], options);
					break;
				case 'help':
					this.showThemeHelp();
					break;
				default:
					console.error(`❌ Unknown theme subcommand: ${subcommand}`);
					this.showThemeHelp();
					process.exit(1);
			}
		} catch (error: any) {
			console.error('❌ Theme command failed:', error.message);
			process.exit(1);
		}
	}

	private async listThemes(themeEngine: any): Promise<void> {
		console.log('🎨 Available themes:');
		console.log('');

		const themes = await themeEngine.listThemes();

		if (themes.length === 0) {
			console.log('No themes found. Make sure theme presets exist in core/src/themes/presets/');
			return;
		}

		const currentTheme = await themeEngine.getCurrentTheme();

		themes.forEach((theme: string) => {
			const isCurrent = currentTheme?.name === theme;
			const marker = isCurrent ? '→' : ' ';
			console.log(`  ${marker} ${theme}`);
		});

		console.log('');
		console.log(`Total: ${themes.length} themes`);
		if (currentTheme) {
			console.log(`Current: ${currentTheme.name}${currentTheme.accent ? ` (accent: ${currentTheme.accent})` : ''}`);
		}
	}

	private async showCurrentTheme(themeEngine: any): Promise<void> {
		const currentTheme = await themeEngine.getCurrentTheme();

		if (!currentTheme) {
			console.log('No theme is currently active.');
			return;
		}

		console.log('🎨 Current theme:');
		console.log('');
		console.log(`Name: ${currentTheme.name}`);
		if (currentTheme.accent) {
			console.log(`Accent: ${currentTheme.accent}`);
		}
		console.log('');
		console.log('To change theme: dots theme set <theme-name> [--accent color]');
		console.log('To change accent: dots theme set <current-theme> --accent <color>');
	}

	private async applyTheme(themeEngine: any, themeName: string, options: any): Promise<void> {
		const modeStr = options.themeMode ? ` (${options.themeMode} mode)` : '';
		console.log(`🎨 Applying theme: ${themeName}${options.accent ? ` with accent: ${options.accent}` : ''}${modeStr}`);

		try {
			// Load theme with accent override and theme mode
			const theme = await themeEngine.loadTheme(themeName, options.accent, options.themeMode);

			// Apply to specified applications or default to AGS
			const applications = options.apps ? options.apps.split(',') : ['ags'];

			for (const app of applications) {
				await themeEngine.applyTheme(theme, app);
			}

			// Save current theme state with comprehensive info
			await this.saveThemeState(theme.fell_back_to ?? themeName, options.accent || theme.resolved_accent, options.themeMode, theme);

			if (theme.fell_back_to) {
				console.log(`⚠️  Colour extraction from the wallpaper failed, so ${theme.fell_back_to} was applied instead.`);
			} else {
				console.log('✅ Theme applied successfully!');
			}
			console.log(`Applied to: ${applications.join(', ')}`);

			if (options.accent) {
				console.log(`Using custom accent: ${theme.accent.base}`);
			} else if (theme.accent_source === 'extracted') {
				console.log(`Using extracted accent: ${theme.accent.base}`);
			}
		} catch (error: any) {
			console.error('❌ Failed to apply theme:', error.message);
			process.exit(1);
		}
	}

	private async previewTheme(themeEngine: any, themeName: string, options: any): Promise<void> {
		const modeStr = options.themeMode ? ` (${options.themeMode} mode)` : '';
		console.log(`👀 Previewing theme: ${themeName}${options.accent ? ` with accent: ${options.accent}` : ''}${modeStr}`);

		try {
			// Load theme with accent override and theme mode
			const theme = await themeEngine.loadTheme(themeName, options.accent, options.themeMode);

			console.log('✅ Preview successful!');
			console.log('');
			console.log('Theme details:');
			console.log(`  Name: ${theme.name}`);
			console.log(`  Background: ${theme.background.primary}`);
			console.log(`  Text: ${theme.text.primary}`);
			console.log(`  Accent: ${theme.accent.base}`);
			console.log(`  - Light: ${theme.accent.light}`);
			console.log(`  - Dark: ${theme.accent.dark}`);
			console.log(`  - Dim: ${theme.accent.dim}`);
			console.log('');
			console.log('To apply this theme, run:');
			const cmdOptions = [
				options.accent ? `--accent ${options.accent}` : '',
				options.themeMode ? `--${options.themeMode}` : ''
			].filter(Boolean).join(' ');
			console.log(`  dots theme set ${themeName}${cmdOptions ? ` ${cmdOptions}` : ''}`);
		} catch (error: any) {
			console.error('❌ Preview failed:', error.message);
		}
	}

	private async saveThemeState(themeName: string, accent?: string, themeMode?: string, resolvedTheme?: any): Promise<void> {
		try {
			const fs = await import('fs/promises');
			const path = await import('path');
			const toml = await import('toml');

			const configPath = path.join(utils.getDotfilesDir(), 'src/config.active.toml');

			// Read existing config to preserve other sections
			let existingData: any = {};
			try {
				const existingContent = await fs.readFile(configPath, 'utf-8');
				existingData = toml.parse(existingContent);
			} catch {
				// File doesn't exist or is empty
			}

			// Update theme section
			const isWallpaper = themeName.includes('/') || themeName.endsWith('.jpg') || themeName.endsWith('.png');
			
			existingData.theme = {
				name: themeName,
				timestamp: Date.now(),
				theme_type: isWallpaper ? 'wallpaper' : 'preset'
			};

			if (accent) {
				existingData.theme.accent = accent;
				
				// Use accent source from resolved theme
				existingData.theme.accent_source = resolvedTheme?.accent_source || 'custom';
			}

			if (isWallpaper) {
				existingData.theme.wallpaper_path = themeName;
				if (themeMode) {
					existingData.theme.theme_mode = themeMode;
				}
			}

			// Generate complete multi-section TOML
			let content = `# Multi-component active state file\n# Auto-generated by dotfiles system\n\n`;

			// Preserve symlinks section
			if (existingData.symlinks) {
				content += `[symlinks]\n`;
				content += `version = "${existingData.symlinks.version || 'unknown'}"\n`;
				content += `timestamp = ${existingData.symlinks.timestamp || Date.now()}\n\n`;

				Object.entries(existingData.symlinks).forEach(([key, value]) => {
					if (typeof value === 'object' && value !== null && key !== 'version' && key !== 'timestamp') {
						const safeName = key.replace(/[^\w.-]/g, '_');
						content += `[symlinks.${safeName}]\n`;
						const item = value as any;
						content += `source = "${item.source.replace(/"/g, '\\"')}"\n`;
						content += `target = "${item.target.replace(/"/g, '\\"')}"\n`;
						if (item.type) {
							content += `type = "${item.type.replace(/"/g, '\\"')}"\n`;
						}
						content += `\n`;
					}
				});
			}

			// Theme section
			content += `[theme]\n`;
			Object.entries(existingData.theme).forEach(([key, value]) => {
				if (typeof value === 'string') {
					content += `${key} = "${value.replace(/"/g, '\\"')}"\n`;
				} else {
					content += `${key} = ${value}\n`;
				}
			});

			content += `\n# Last updated: ${new Date().toISOString()}\n`;

			// Ensure directory exists
			await fs.mkdir(path.dirname(configPath), { recursive: true });

			// Write config
			await fs.writeFile(configPath, content);
		} catch (error: any) {
			console.warn(`Warning: Could not save theme state: ${error.message}`);
		}
	}

	private showThemeHelp(): void {
		console.log('🎨 Theme management commands:');
		console.log('');
		console.log('Usage: dots theme <command> [options]');
		console.log('');
		console.log('Commands:');
		console.log('  list                    List all available themes');
		console.log('  current                 Show current theme information');
		console.log('  set <theme-name>        Apply a theme');
		console.log('  preview <theme-name>    Preview a theme without applying');
		console.log('  help                    Show this help');
		console.log('');
		console.log('Options:');
		console.log('  --accent <color>        Override accent color (hex or palette name)');
		console.log('  --apps <app1,app2>      Apply only to specific applications');
		console.log('  --dark                  Force dark theme (for wallpaper themes)');
		console.log('  --light                 Force light theme (for wallpaper themes)');
		console.log('  --dry-run              Preview changes without applying');
		console.log('');
		console.log('Examples:');
		console.log('  dots theme list');
		console.log('  dots theme set catppuccin-mocha');
		console.log('  dots theme set rose-pine --accent "#ff79c6"');
		console.log('  dots theme set catppuccin-mocha --accent blue');
		console.log('  dots theme set ~/wallpaper.jpg                # Auto-detect light/dark');
		console.log('  dots theme set ~/wallpaper.jpg --dark         # Force dark theme');
		console.log('  dots theme set ~/wallpaper.jpg --accent blue  # Custom accent');
		console.log('  dots theme preview ~/wallpaper.jpg --light    # Preview light theme');
	}

	private parseFlags(flags: string[]) {
		for (const flag of flags) {
			switch (flag) {
				case '--dry-run':
				case '-d':
					this.options.dryRun = true;
					break;
				case '--force':
				case '-f':
					this.options.force = true;
					break;
				case '--verbose':
				case '-v':
					this.options.verbose = true;
					break;
				case '--yes':
				case '-y':
				case '--headless':
					// Skip the preview and the y/n question
					this.options.yes = true;
					break;
				default:
					console.error(`Unknown option: ${flag}`);
					console.error('Run "dots help" to see the options.');
					process.exit(2);
			}
		}
	}

	// ----- COMMANDS -----
	private loadConfig(): boolean {
		try {
			this.dotfiles.loadConfig();
			return true;
		} catch (error: any) {
			console.error(`❌ ${error?.message || error}`);
			process.exitCode = 1;
			return false;
		}
	}

	private async install() {
		if (!this.loadConfig()) return;
		const { force, dryRun, verbose, yes } = this.options;
		if (verbose) console.log(`Options: force=${force}, dryRun=${dryRun}, yes=${yes}`);

		// Dry run, or --yes/--headless: no preview and no question
		if (dryRun || yes) {
			console.log(dryRun ? '🔍 Checking what install would change...' : '🚀 Installing dotfiles...');
			const ok = this.dotfiles.install({ force, dryRun });
			if (ok) await this.ensureDefaultTheme();
			return;
		}

		// Default: show what would change, then ask before linking
		console.log('🔍 Checking what install would change...');
		const previewOk = this.dotfiles.install({ force, dryRun: true });
		if (!previewOk) return; // conflicts or errors were already printed; nothing changed

		if (this.dotfiles.lastChanges === 0) {
			console.log('Nothing to link. Everything is already in place.');
		} else {
			const input = this.questionInput();
			if (!input) {
				console.error('❌ No terminal to ask on. Run again with --yes (or --headless) to link without the question.');
				process.exitCode = 1;
				return;
			}
			const rl = readline.createInterface({ input, output: process.stdout });
			const answer = await new Promise<string>((resolve) => rl.question('Link these now? [y/N] ', resolve));
			rl.close();
			if (!/^y(es)?$/i.test(answer.trim())) {
				console.log('Cancelled. Nothing was changed.');
				return;
			}
		}

		console.log('🚀 Installing dotfiles...');
		const ok = this.dotfiles.install({ force, dryRun: false });
		if (ok) await this.ensureDefaultTheme();
	}

	// Where to read the y/n answer from. When install.sh is piped from curl, stdin isn't the
	// terminal, so use /dev/tty if it's there.
	private questionInput(): NodeJS.ReadableStream | null {
		if (process.stdin.isTTY) return process.stdin;
		try {
			return fs.createReadStream('', { fd: fs.openSync('/dev/tty', 'r') });
		} catch {
			return null; // no controlling terminal (cron, CI, or a pipe with no tty)
		}
	}

	// AGS needs themes/active.scss, which is gitignored, so a fresh clone has none.
	// Set the default theme only when that file is missing, so an existing theme is never replaced.
	private async ensureDefaultTheme() {
		const activeTheme = path.join(utils.getDotfilesDir(), 'src/config/ags/assets/styles/themes/active.scss');
		if (fs.existsSync(activeTheme)) return;

		if (this.options.dryRun) {
			console.log('Would set the default theme (catppuccin-mocha), since no theme is set yet.');
			return;
		}
		console.log('No theme is set yet, so using catppuccin-mocha.');
		await this.handleThemeCommand(['theme', 'set', 'catppuccin-mocha']);
	}

	private status() {
		if (!this.loadConfig()) return;
		console.log('📊 Checking dotfiles status...');
		if (!this.dotfiles.status()) process.exitCode = 1;
	}

	private async uninstall() {
		if (!this.loadConfig()) return;
		console.log('🗑️  Removing dotfiles links...');
		await this.dotfiles.uninstall({ force: this.options.force, dryRun: this.options.dryRun });
	}

	private help() {
		console.log('🔧 Dotfiles Management CLI');
		console.log('');
		console.log('Usage: dots <command> [options]');
		console.log('');
		console.log('Commands:');
		console.log('  install     Link the dotfiles. Changes nothing if a link would replace a file');
		console.log('  status      Show which links are correct and which are not');
		console.log('  uninstall   Remove the links this repo owns (asks first)');
		console.log('  theme       Manage themes (use "theme help" for details)');
		console.log('  help        Show this help message');
		console.log('');
		console.log('Options:');
		console.log('  --dry-run, -d   Show what would change; change nothing');
		console.log('  --force, -f     Replace existing files (each is backed up first). For uninstall, answer yes');
		console.log('  --yes, -y       Skip the preview and the y/n question (also --headless)');
		console.log('  --verbose, -v   Show more output');
		console.log('');
		console.log('Examples:');
		console.log('  dots install --dry-run');
		console.log('  dots install --force');
		console.log('  dots status');
		console.log('  dots uninstall');
	}
}

export default CLI;
