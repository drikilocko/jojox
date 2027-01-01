// The visitor's theme: kept in localStorage and applied as CSS variables (web).
import React, { createContext, useCallback, useContext, useLayoutEffect, useMemo, useState } from 'react';
import { applyTokens, C, isWeb } from '../components/social/theme';
import { applyAdminTokens } from '../components/admin/theme';
import {
    ACCENT_SWATCHES,
    DEFAULT_CHOICE,
    PRESETS,
    resolveTheme,
    ThemeChoice,
    ThemeId,
    ThemeMode,
    Tokens,
} from '../components/social/palettes';
import { demoParam } from '../lib/demo';

const STORAGE_KEY = '@jojo/theme';
// The admin picks its own look on /admin.
const ADMIN_STORAGE_KEY = '@jojo/admin-theme';

const isThemeId = (value: unknown): value is ThemeId =>
    value === 'custom' || PRESETS.some((item) => item.id === value);

const readChoice = (key: string): ThemeChoice => {
    // ?demo=fr&theme=rose previews a preset without saving it.
    const forced = demoParam('theme');
    if (isThemeId(forced)) return { ...DEFAULT_CHOICE, id: forced };
    if (!isWeb || typeof window === 'undefined') return DEFAULT_CHOICE;
    try {
        const saved = JSON.parse(window.localStorage.getItem(key) ?? 'null') as Partial<ThemeChoice> | null;
        if (!saved || !isThemeId(saved.id)) return DEFAULT_CHOICE;
        return {
            id: saved.id,
            accent: ACCENT_SWATCHES.includes(saved.accent ?? '') ? saved.accent as string : DEFAULT_CHOICE.accent,
            mode: saved.mode === 'light' ? 'light' : 'dark',
        };
    } catch {
        return DEFAULT_CHOICE;
    }
};

// Applied as soon as the app loads, so the saved theme shows before the first screen.
if (isWeb && typeof window !== 'undefined') {
    const admin = window.location.pathname.startsWith('/admin');
    const saved = resolveTheme(readChoice(admin ? ADMIN_STORAGE_KEY : STORAGE_KEY));
    applyTokens(saved.tokens, saved.dark);
    if (admin) applyAdminTokens(saved.tokens, saved.dark);
}

interface ThemeContextValue {
    /** The themed palette, safe to use in StyleSheet.create as well as inline. */
    colors: Tokens;
    choice: ThemeChoice;
    dark: boolean;
    setChoice: (choice: ThemeChoice) => void;
    setTheme: (id: ThemeId) => void;
    setCustom: (accent: string, mode: ThemeMode) => void;
}

const ThemeContext = createContext<ThemeContextValue | undefined>(undefined);

/** `admin` switches to the theme the admin chose for its own space. */
export const ThemeProvider: React.FC<{ admin?: boolean; children: React.ReactNode }> = ({ admin, children }) => {
    const [userChoice, setUserChoice] = useState<ThemeChoice>(() => readChoice(STORAGE_KEY));
    const [adminChoice, setAdminChoice] = useState<ThemeChoice>(() => readChoice(ADMIN_STORAGE_KEY));
    const choice = admin ? adminChoice : userChoice;
    const resolved = useMemo(() => resolveTheme(choice), [choice]);

    useLayoutEffect(() => {
        applyTokens(resolved.tokens, resolved.dark);
        if (admin) applyAdminTokens(resolved.tokens, resolved.dark);
    }, [resolved, admin]);

    const setChoice = useCallback((next: ThemeChoice) => {
        (admin ? setAdminChoice : setUserChoice)(next);
        if (demoParam('theme') || !isWeb || typeof window === 'undefined') return;
        try {
            window.localStorage.setItem(admin ? ADMIN_STORAGE_KEY : STORAGE_KEY, JSON.stringify(next));
        } catch (error: unknown) {
            console.error('Unable to save the theme.', error);
        }
    }, [admin]);

    const value = useMemo<ThemeContextValue>(() => ({
        colors: C,
        choice,
        dark: resolved.dark,
        setChoice,
        setTheme: (id) => setChoice({ ...choice, id }),
        setCustom: (accent, mode) => setChoice({ id: 'custom', accent, mode }),
    }), [choice, resolved, setChoice]);

    return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
};

export const useTheme = (): ThemeContextValue => {
    const context = useContext(ThemeContext);
    if (!context) {
        throw new Error('useTheme must be used within a ThemeProvider');
    }
    return context;
};
