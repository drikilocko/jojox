// Theme presets of the user app, and how each one expands into the full set of color tokens.
// Plain hex values only (no react-native import): the theme previews read them directly.

/** "Jojo Nuit", the default look: deep black, champagne gold first, violet as a second touch. */
export const DEFAULT_TOKENS = {
    bg: '#0a0908',
    surface: '#12100e',
    card: '#171411',
    raised: '#231f19',
    border: 'rgba(226, 204, 160, 0.13)',
    borderStrong: 'rgba(226, 204, 160, 0.27)',
    text: '#f7f3ea',
    /** Titles (pure white on dark themes). */
    strong: '#fffcf6',
    soft: '#e9e2d4',
    slate: '#d0c8b9',
    muted: '#a8a091',
    faint: '#7f776a',
    /** Base of the translucent separators laid on the page. */
    line: '#c3ad82',
    /** Base of the translucent overlays laid on the page. */
    ink: '#ffffff',
    /** Primary action color; text on it uses `onAccent`. */
    accent: '#dfc48f',
    accentAlt: '#d3b47a',
    accentDeep: '#c09c5e',
    indigo: '#bd9a5e',
    indigo2: '#ceae73',
    /** Accent used as text or icon on the page. */
    violet: '#dcc08a',
    lilac: '#ecdab0',
    paleText: '#f6ecd4',
    paleText2: '#efe0bd',
    onAccent: '#1b150a',
    deep: '#1c1710',
    deep2: '#3b2f1b',
    deepSel: '#4a3b20',
    panel: '#141210',
    panel2: '#201c16',
    header: '#0e0c0a',
    gold: '#ecd8a6',
    goldDeep: '#dcbc78',
    goldEnd: '#b8914d',
    onGold: '#1b150a',
    amber: '#e6bc66',
    like: '#f0506e',
    success: '#34d399',
    successText: '#d1fae5',
    successText2: '#a7f3d0',
    green: '#10b981',
    greenDeep: '#059669',
    danger: '#f87171',
    dangerText: '#fecaca',
    dangerBg: '#7f1d1d',
    /** Second, discreet color (ambient glows). */
    secondary: '#8f72d8',
    ring1: '#fbeec6',
    ring2: '#d9b568',
    ring3: '#fff6dc',
    ring4: '#a37f3f',
    // Colors laid over photos and videos: they stay dark / light whatever the theme.
    scrim: '#0a0908',
    mediaFrom: '#46371b',
    mediaTo: '#17130c',
    media3: '#2a2114',
    mediaAccent: '#ecdab0',
    mediaViolet: '#dcc08a',
    mediaGold: '#ecd8a6',
    pale: '#f6ecd4',
    pale2: '#efe0bd',
    reelBar: '#000000',
};

export type Token = keyof typeof DEFAULT_TOKENS;
export type Tokens = Record<Token, string>;

const channels = (hex: string): [number, number, number] =>
    [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number];

export const rgba = (hex: string, alpha: number): string => `rgba(${channels(hex).join(', ')}, ${alpha})`;

/** `amount` of `b` mixed into `a`. */
const mix = (a: string, b: string, amount: number): string => {
    const from = channels(a);
    const to = channels(b);
    return `#${from.map((v, i) => Math.round(v + (to[i] - v) * amount).toString(16).padStart(2, '0')).join('')}`;
};

interface Base {
    dark: boolean;
    bg: string;
    surface: string;
    card: string;
    raised: string;
    text: string;
    soft: string;
    muted: string;
    faint: string;
    accent: string;
    accent2: string;
    gold: string;
    goldDeep: string;
}

const expand = (p: Base): Tokens => {
    const { dark, accent, accent2 } = p;
    const white = '#ffffff';
    const line = dark ? p.muted : '#64748b';
    const pale = mix(accent, white, 0.86);
    const pale2 = mix(accent, white, 0.74);
    const mediaAccent = mix(accent, white, 0.52);
    const mediaViolet = mix(accent, white, 0.22);
    return {
        bg: p.bg,
        surface: p.surface,
        card: p.card,
        raised: p.raised,
        border: rgba(line, dark ? 0.16 : 0.22),
        borderStrong: rgba(line, dark ? 0.3 : 0.4),
        text: p.text,
        strong: dark ? white : p.text,
        soft: p.soft,
        slate: mix(p.soft, p.muted, 0.35),
        muted: p.muted,
        faint: p.faint,
        line,
        ink: dark ? white : '#0f172a',
        accent,
        accentAlt: mix(accent, accent2, 0.5),
        accentDeep: accent2,
        indigo: accent2,
        indigo2: mix(accent, accent2, 0.4),
        violet: dark ? mediaViolet : accent,
        lilac: dark ? mediaAccent : accent2,
        paleText: dark ? pale : accent2,
        paleText2: dark ? pale2 : accent2,
        onAccent: white,
        deep: dark ? mix(p.bg, accent2, 0.28) : mix(white, accent, 0.14),
        deep2: dark ? mix(p.bg, accent2, 0.7) : mix(white, accent, 0.28),
        deepSel: dark ? mix(p.bg, accent2, 0.85) : mix(white, accent, 0.34),
        panel: dark ? p.card : white,
        panel2: dark ? p.raised : '#f1f2f7',
        header: p.surface,
        gold: p.gold,
        goldDeep: p.goldDeep,
        goldEnd: mix(p.goldDeep, '#92400e', 0.4),
        onGold: '#1c1917',
        amber: dark ? '#fbbf24' : '#b45309',
        like: '#f43f5e',
        success: dark ? '#34d399' : '#059669',
        successText: dark ? '#d1fae5' : '#065f46',
        successText2: dark ? '#a7f3d0' : '#047857',
        green: dark ? '#10b981' : '#047857',
        greenDeep: '#059669',
        danger: dark ? '#f87171' : '#dc2626',
        dangerText: dark ? '#fecaca' : '#991b1b',
        dangerBg: dark ? '#7f1d1d' : '#ef4444',
        secondary: mediaViolet,
        ring1: dark ? p.gold : p.goldDeep,
        ring2: mix(p.goldDeep, '#92400e', dark ? 0.15 : 0.35),
        ring3: mix(p.goldDeep, white, 0.45),
        ring4: mix(p.goldDeep, accent, 0.45),
        scrim: dark ? p.bg : '#0b0d14',
        mediaFrom: mix('#000000', accent2, 0.7),
        mediaTo: mix('#07090f', accent2, 0.3),
        media3: mix('#07090f', accent2, 0.45),
        mediaAccent,
        mediaViolet,
        mediaGold: dark ? p.gold : '#fde68a',
        pale,
        pale2,
        reelBar: dark ? '#000000' : p.bg,
    };
};

export type PresetId = 'nuit' | 'rose' | 'lavande' | 'champagne' | 'bleu' | 'graphite' | 'emeraude' | 'clair';
export type ThemeId = PresetId | 'custom';
export type ThemeGroup = 'classic' | 'her' | 'him';
export type ThemeMode = 'dark' | 'light';

export interface Preset {
    id: PresetId;
    name: { fr: string; en: string };
    group: ThemeGroup;
    dark: boolean;
    tokens: Tokens;
}

const preset = (id: PresetId, fr: string, en: string, group: ThemeGroup, base: Base): Preset =>
    ({ id, name: { fr, en }, group, dark: base.dark, tokens: expand(base) });

export const PRESETS: Preset[] = [
    { id: 'nuit', name: { fr: 'Jojo Nuit', en: 'Jojo Night' }, group: 'classic', dark: true, tokens: DEFAULT_TOKENS },
    preset('clair', 'Clair', 'Light', 'classic', {
        dark: false, bg: '#f7f7fb', surface: '#ffffff', card: '#ffffff', raised: '#eaecf3',
        text: '#111827', soft: '#273044', muted: '#566075', faint: '#7c869a',
        accent: '#7c3aed', accent2: '#5b21b6', gold: '#a8690a', goldDeep: '#f5c542',
    }),
    preset('rose', 'Rose poudré', 'Powder rose', 'her', {
        dark: true, bg: '#140c11', surface: '#1c1218', card: '#24171f', raised: '#32212b',
        text: '#fdf4f7', soft: '#f3dfe6', muted: '#c0a0ae', faint: '#8d6f7d',
        accent: '#d0608a', accent2: '#a23a68', gold: '#f8d5c0', goldDeep: '#eeb897',
    }),
    preset('lavande', 'Lavande', 'Lavender', 'her', {
        dark: true, bg: '#110f1b', surface: '#191627', card: '#201c31', raised: '#2d2844',
        text: '#f7f5ff', soft: '#e5e0f6', muted: '#aaa2c6', faint: '#767092',
        accent: '#9a7fd6', accent2: '#6f54b0', gold: '#f2e2b8', goldDeep: '#e9cb85',
    }),
    preset('champagne', 'Champagne', 'Champagne', 'her', {
        dark: true, bg: '#12100c', surface: '#1a1712', card: '#221e17', raised: '#302a20',
        text: '#fbf7ef', soft: '#eee5d5', muted: '#b6aa94', faint: '#837863',
        accent: '#a98248', accent2: '#7f5f30', gold: '#f5e2b6', goldDeep: '#e8c87e',
    }),
    preset('bleu', 'Bleu nuit', 'Midnight blue', 'him', {
        dark: true, bg: '#060b16', surface: '#0b1222', card: '#0f182c', raised: '#18243f',
        text: '#f4f8ff', soft: '#dbe6f8', muted: '#93a4c2', faint: '#627292',
        accent: '#2f74e6', accent2: '#1d4aa8', gold: '#fbdc93', goldDeep: '#f2bd4a',
    }),
    preset('graphite', 'Graphite', 'Graphite', 'him', {
        dark: true, bg: '#0c0d0f', surface: '#131518', card: '#191c20', raised: '#262a30',
        text: '#f6f7f8', soft: '#dfe2e6', muted: '#9ba1aa', faint: '#6b717a',
        accent: '#66768d', accent2: '#424e61', gold: '#e9d8ac', goldDeep: '#d9b967',
    }),
    preset('emeraude', 'Émeraude', 'Emerald', 'him', {
        dark: true, bg: '#06100d', surface: '#0b1814', card: '#0f201a', raised: '#172e26',
        text: '#f2fbf7', soft: '#d8eee5', muted: '#8fb0a3', faint: '#5f7f73',
        accent: '#0f9a72', accent2: '#0a6a50', gold: '#f3dc9b', goldDeep: '#e6bd55',
    }),
];

/** Accent choices of the "Personnalisé" theme (readable under white text). */
export const ACCENT_SWATCHES = [
    '#8b5cf6', '#6366f1', '#2f74e6', '#0e84a8', '#0f9a72', '#4d8a0f',
    '#a87410', '#d9600f', '#d63a3a', '#d63a7e', '#b136c4', '#64748b',
];

export const customTokens = (accent: string, mode: ThemeMode): Tokens => {
    const dark = mode === 'dark';
    const tint = (base: string, amount: number) => mix(base, accent, amount);
    return expand({
        dark,
        bg: dark ? tint('#08090d', 0.05) : tint('#f8f8fa', 0.03),
        surface: dark ? tint('#0f1118', 0.07) : '#ffffff',
        card: dark ? tint('#141720', 0.09) : '#ffffff',
        raised: dark ? tint('#1e222e', 0.12) : tint('#eceef3', 0.07),
        text: dark ? '#f8fafc' : '#111827',
        soft: dark ? '#e2e8f0' : '#273044',
        muted: dark ? '#9aa3b5' : '#566075',
        faint: dark ? '#697286' : '#7c869a',
        accent,
        accent2: mix(accent, '#000000', 0.25),
        gold: dark ? '#fde68a' : '#a8690a',
        goldDeep: '#f5c542',
    });
};

export interface ThemeChoice {
    id: ThemeId;
    /** Used by the custom theme. */
    accent: string;
    mode: ThemeMode;
}

export const DEFAULT_CHOICE: ThemeChoice = { id: 'nuit', accent: ACCENT_SWATCHES[0], mode: 'dark' };

export const resolveTheme = (choice: ThemeChoice): { tokens: Tokens; dark: boolean } => {
    if (choice.id === 'custom') return { tokens: customTokens(choice.accent, choice.mode), dark: choice.mode === 'dark' };
    const found = PRESETS.find((item) => item.id === choice.id) ?? PRESETS[0];
    return { tokens: found.tokens, dark: found.dark };
};
