// Jojo colors (dark + violet + gold), shared by the social screens.
import { Platform } from 'react-native';

export const C = {
    bg: '#07090f',
    surface: '#0d111b',
    card: '#111827',
    raised: '#1a2132',
    border: 'rgba(148, 163, 184, 0.16)',
    borderStrong: 'rgba(148, 163, 184, 0.3)',
    text: '#f8fafc',
    soft: '#e2e8f0',
    muted: '#94a3b8',
    faint: '#64748b',
    accent: '#8b5cf6',
    accentDeep: '#6d28d9',
    violet: '#a78bfa',
    lilac: '#c4b5fd',
    gold: '#fde68a',
    goldDeep: '#f5c542',
    like: '#f43f5e',
    success: '#34d399',
    danger: '#f87171',
};

/** Ring around unseen stories and the creator avatar (gold → violet). */
export const RING_COLORS = ['#fde68a', '#f5a3c7', '#a78bfa', '#6d28d9'] as const;

export const WIDE_BREAKPOINT = 768;
export const FEED_MAX_WIDTH = 480;
export const PROFILE_MAX_WIDTH = 935;

export const isWeb = Platform.OS === 'web';
