// Formatting for JS/TS (and everything else Prettier supports).
// Values mirror the formatting rules that used to live in eslint.config.mjs.

/** @type {import("prettier").Config} */
const config = {
	useTabs: true,
	tabWidth: 4,
	semi: true,
	singleQuote: true,
	trailingComma: 'all',
	bracketSpacing: true,
	bracketSameLine: true,
	endOfLine: 'lf',
};

module.exports = config;
