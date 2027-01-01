// User-app colors. Every color is a CSS variable (with the "Jojo Nuit" value as fallback), so
// StyleSheet.create can stay static and switching theme only rewrites the variables.
// Presets live in ./palettes, the visitor's choice in src/context/ThemeContext.
import { Platform } from 'react-native';
import { DEFAULT_TOKENS, rgba, Token, Tokens } from './palettes';

export const isWeb = Platform.OS === 'web';

const cssName = (token: Token) => `--jj-${token}`;

export const C = Object.fromEntries(
    (Object.keys(DEFAULT_TOKENS) as Token[]).map((token) => [
        token,
        isWeb ? `var(${cssName(token)}, ${DEFAULT_TOKENS[token]})` : DEFAULT_TOKENS[token],
    ]),
) as Tokens;

let applied: Tokens = DEFAULT_TOKENS;
const alphas = new Map<string, { token: Token; percent: number }>();

const setAlpha = (name: string, token: Token, percent: number) => {
    if (typeof document !== 'undefined') document.documentElement.style.setProperty(name, rgba(applied[token], percent / 100));
};

/** A theme color at `percent` % opacity. */
export const A = (token: Token, percent: number): string => {
    const fallback = rgba(DEFAULT_TOKENS[token], percent / 100);
    if (!isWeb) return fallback;
    const name = `--jj-a-${token}-${percent}`;
    if (!alphas.has(name)) {
        alphas.set(name, { token, percent });
        setAlpha(name, token, percent);
    }
    return `var(${name}, ${fallback})`;
};

/** Writes a palette into the CSS variables of the page (web only). */
export const applyTokens = (tokens: Tokens, dark: boolean) => {
    applied = tokens;
    if (!isWeb || typeof document === 'undefined') return;
    const root = document.documentElement;
    (Object.keys(tokens) as Token[]).forEach((token) => root.style.setProperty(cssName(token), tokens[token]));
    alphas.forEach(({ token, percent }, name) => setAlpha(name, token, percent));
    root.style.colorScheme = dark ? 'dark' : 'light';
    root.style.backgroundColor = tokens.bg;
    if (document.body) document.body.style.backgroundColor = tokens.bg;
    // Read by the slim scrollbar style (lib/webScrollbar).
    root.style.setProperty('--jj-scroll', rgba(tokens.ink, 0.16));
    root.style.setProperty('--jj-scroll-hover', rgba(tokens.ink, 0.3));
    root.style.setProperty('--jj-scroll-active', rgba(tokens.ink, 0.45));
    let meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
    if (!meta) {
        meta = document.createElement('meta');
        meta.name = 'theme-color';
        document.head.appendChild(meta);
    }
    meta.content = tokens.bg;
};

/** Ring around unseen stories and the creator avatar (gold → accent). */
export const RING_COLORS = [C.ring1, C.ring2, C.ring3, C.ring4] as const;

export const WIDE_BREAKPOINT = 768;
export const FEED_MAX_WIDTH = 480;
export const PROFILE_MAX_WIDTH = 935;
