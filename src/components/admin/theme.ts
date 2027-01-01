// Admin colors. Like the user app (../social/theme), every color is a CSS variable, here with
// the admin's original look as fallback, so styles stay static and a theme only rewrites them.
import { DEFAULT_TOKENS, rgba, Tokens } from '../social/palettes';
import { isWeb } from '../social/theme';

/** The original admin look ("Jojo Nuit"). */
const ORIGINAL = {
    bg: '#07090f',
    surface: '#0f1422',
    surface2: '#161d2f',
    border: 'rgba(148, 163, 184, 0.2)',
    text: '#ffffff',
    soft: '#e2e8f0',
    slate: '#cbd5e1',
    muted: '#94a3b8',
    faint: '#64748b',
    gold: '#fbbf24',
    goldSoft: '#fde68a',
    onGold: '#1c1306',
    onGoldDim: 'rgba(28, 19, 6, 0.65)',
    violet: '#8b5cf6',
    violetSoft: '#c4b5fd',
    onViolet: '#1c1306',
    danger: '#f87171',
    dangerBg: 'rgba(239, 68, 68, 0.14)',
    dangerBorder: 'rgba(248, 113, 113, 0.35)',
    success: '#34d399',
    errorText: '#fecaca',
    noticeText: '#a7f3d0',
    // Audiences and plans.
    public: '#10b981',
    premium: '#f59e0b',
    members: '#8b5cf6',
    // Controls.
    sheet: '#111827',
    input: '#0b1220',
    inputBorder: '#334155',
    overlay: 'rgba(255, 255, 255, 0.09)',
    overlayBorder: 'rgba(255, 255, 255, 0.12)',
    close: 'rgba(255, 255, 255, 0.08)',
    grabber: 'rgba(255, 255, 255, 0.25)',
    hover: 'rgba(255, 255, 255, 0.04)',
    track: '#263244',
    switchOn: '#b45309',
    switchOff: '#334155',
    switchThumb: '#e2e8f0',
    goldFaint: 'rgba(251, 191, 36, 0.05)',
    goldWash: 'rgba(251, 191, 36, 0.08)',
    goldTint: 'rgba(251, 191, 36, 0.1)',
    goldLine: 'rgba(251, 191, 36, 0.5)',
    avatarBg: '#33265b',
    ring1: '#fde68a',
    ring2: '#f59e0b',
    ring3: '#8b5cf6',
    // Navigation.
    topBar: 'rgba(7, 9, 15, 0.96)',
    reelBar: '#000000',
    // Statistics dashboard.
    dashBorder: 'rgba(148, 163, 184, 0.22)',
    panelBorder: 'rgba(148, 163, 184, 0.18)',
    separator: 'rgba(148, 163, 184, 0.14)',
    refreshBorder: 'rgba(255, 255, 255, 0.14)',
    dashErrorBg: 'rgba(239, 68, 68, 0.12)',
    heroFrom: '#2a2140',
    heroMid: '#161226',
    heroTo: '#0b0a14',
    heroBorder: 'rgba(251, 191, 36, 0.22)',
    heroLabel: '#e7d7b0',
    heroValue: '#fff8ec',
    heroSub: '#d6c7a3',
    rowHover: 'rgba(167, 139, 250, 0.08)',
    link: '#a78bfa',
    statBlue: '#60a5fa',
    amber: '#fbbf24',
    modal: '#121829',
    activeBg: 'rgba(52, 211, 153, 0.14)',
    idleBg: 'rgba(148, 163, 184, 0.16)',
    requestsBg: 'rgba(76, 29, 149, 0.25)',
    requestsBorder: 'rgba(253, 230, 138, 0.25)',
    action: 'rgba(109, 92, 232, 0.6)',
    loginErrorBg: '#451a1a',
};

type AdminToken = keyof typeof ORIGINAL;
type AdminTokens = Record<AdminToken, string>;

/** The admin colors of another theme, derived from its palette. */
const fromTheme = (t: Tokens, dark: boolean): AdminTokens => {
    // Accent used as text: light tint on dark themes, deep shade on light ones.
    const accentText = t.lilac;
    return {
        bg: t.bg,
        surface: t.surface,
        surface2: t.raised,
        border: t.border,
        text: t.strong,
        soft: t.soft,
        slate: t.slate,
        muted: t.muted,
        faint: t.faint,
        gold: t.accent,
        goldSoft: accentText,
        onGold: t.onAccent,
        onGoldDim: rgba(t.onAccent, 0.75),
        violet: t.accent,
        violetSoft: accentText,
        onViolet: dark ? '#1c1306' : '#ffffff',
        danger: t.danger,
        dangerBg: rgba(t.danger, 0.14),
        dangerBorder: rgba(t.danger, 0.35),
        success: t.success,
        errorText: t.dangerText,
        noticeText: t.successText2,
        public: t.green,
        premium: t.amber,
        members: dark ? '#8b5cf6' : '#6d28d9',
        sheet: t.card,
        input: t.bg,
        inputBorder: t.borderStrong,
        overlay: rgba(t.ink, 0.07),
        overlayBorder: rgba(t.ink, 0.12),
        close: rgba(t.ink, 0.08),
        grabber: rgba(t.ink, 0.25),
        hover: rgba(t.ink, 0.05),
        track: t.raised,
        switchOn: t.accentDeep,
        switchOff: dark ? '#334155' : '#cbd5e1',
        switchThumb: dark ? '#e2e8f0' : '#ffffff',
        goldFaint: rgba(t.accent, 0.05),
        goldWash: rgba(t.accent, 0.1),
        goldTint: rgba(t.accent, 0.12),
        goldLine: rgba(t.accent, 0.5),
        avatarBg: t.deep2,
        ring1: t.ring1,
        ring2: t.ring2,
        ring3: t.ring4,
        topBar: rgba(t.bg, 0.96),
        reelBar: t.reelBar,
        dashBorder: t.border,
        panelBorder: t.border,
        separator: t.border,
        refreshBorder: t.borderStrong,
        dashErrorBg: rgba(t.danger, 0.12),
        heroFrom: t.deep,
        heroMid: t.card,
        heroTo: t.card,
        heroBorder: rgba(t.accent, 0.3),
        heroLabel: accentText,
        heroValue: t.strong,
        heroSub: t.soft,
        rowHover: rgba(t.accent, 0.08),
        link: accentText,
        statBlue: dark ? '#60a5fa' : '#1d4ed8',
        amber: t.amber,
        modal: t.card,
        activeBg: rgba(t.success, 0.14),
        idleBg: rgba(t.muted, 0.16),
        requestsBg: rgba(t.accent, 0.14),
        requestsBorder: rgba(t.accent, 0.35),
        action: t.accentDeep,
        loginErrorBg: rgba(t.danger, 0.14),
    };
};

const cssName = (token: string) => `--jja-${token}`;

export const colors = Object.fromEntries(
    (Object.keys(ORIGINAL) as AdminToken[]).map((token) => [
        token,
        isWeb ? `var(${cssName(token)}, ${ORIGINAL[token]})` : ORIGINAL[token],
    ]),
) as AdminTokens;

let applied: AdminTokens = ORIGINAL;
const alphas = new Map<string, { token: AdminToken; amount: number }>();

const setAlpha = (name: string, token: AdminToken, amount: number) => {
    if (typeof document !== 'undefined') document.documentElement.style.setProperty(name, rgba(applied[token], amount));
};

/** A color with a hex alpha suffix ('26'), for plain hex values and for the variables above. */
export const alpha = (color: string, hex: string): string => {
    const token = /^var\(--jja-(\w+)/.exec(color)?.[1] as AdminToken | undefined;
    if (!token) return `${color}${hex}`;
    const amount = Math.round((parseInt(hex, 16) / 255) * 100) / 100;
    const name = `--jja-a-${token}-${hex}`;
    if (!alphas.has(name)) {
        alphas.set(name, { token, amount });
        setAlpha(name, token, amount);
    }
    return `var(${name}, ${rgba(ORIGINAL[token], amount)})`;
};

/** Writes the admin colors of a theme into the CSS variables of the page (web only). */
export const applyAdminTokens = (tokens: Tokens, dark: boolean) => {
    // The default theme keeps the admin exactly as it was designed.
    applied = tokens === DEFAULT_TOKENS ? ORIGINAL : fromTheme(tokens, dark);
    if (!isWeb || typeof document === 'undefined') return;
    const root = document.documentElement;
    (Object.keys(applied) as AdminToken[]).forEach((token) => root.style.setProperty(cssName(token), applied[token]));
    alphas.forEach(({ token, amount }, name) => setAlpha(name, token, amount));
};
