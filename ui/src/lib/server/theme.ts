import type { Theme } from '@hom3lab/tenant-kit-ui';
import { RETURN_PATH_PATTERN } from './constants.js';

// The kit's THEMES, which its package exports to Svelte only; e2e/unit/theme.spec.ts holds the two equal.
export const THEMES = ['light', 'dark', 'auto'] as const satisfies readonly Theme[];

// Only light, dark or auto: anything else is no choice, where the kit's parseTheme reads it as auto.
export const parseTheme = (raw: unknown): Theme | null => THEMES.find((t) => t === raw) ?? null;

export const returnPath = (raw: unknown): string =>
	typeof raw === 'string' && RETURN_PATH_PATTERN.test(raw) ? raw : '/';
