import js from '@eslint/js';
import globals from 'globals';
import tseslint from 'typescript-eslint';

// Correctness only. Formatting is handled by Prettier (.prettierrc.js).
export default tseslint.config(
	{
		ignores: [
			'**/node_modules/**',
			'**/dist/**',
			'**/build/**',
			'**/coverage/**',
			'**/.nuxt/**',
			'**/.output/**',
		],
	},
	js.configs.recommended,
	...tseslint.configs.recommended,
	{
		languageOptions: {
			globals: { ...globals.node, ...globals.browser },
		},
		rules: {
			'eqeqeq': ['error', 'always'],
			'no-var': 'error',
			'prefer-const': 'error',
			'curly': ['error', 'multi-line'],
			'no-shadow': ['error', { allow: ['err', 'resolve', 'reject'] }],
			'no-lonely-if': 'error',
			'no-console': 'off',
			'yoda': 'error',
			'no-empty-function': ['error', { allow: ['arrowFunctions'] }],
			'max-nested-callbacks': ['error', { max: 4 }],

			'@typescript-eslint/no-unused-vars': ['warn', { argsIgnorePattern: '^_' }],
			'@typescript-eslint/no-explicit-any': 'off',
			'@typescript-eslint/no-inferrable-types': 'off',
			'no-undef': 'off',
			'no-useless-escape': 'off',
		},
	},
);
