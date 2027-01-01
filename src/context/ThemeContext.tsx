// The visitor's theme: kept in localStorage and applied as CSS variables (web).
import React, { createContext, useCallback, useContext, useLayoutEffect, useMemo, useState } from 'react';
import { applyTokens, C, isWeb } from '../components/social/theme';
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

const isThemeId = (value: unknown): value is ThemeId =>
    value === 'custom' || PRESETS.some((item) => item.id === value);

const readChoice = (): ThemeChoice => {
    // ?demo=fr&theme=rose previews a preset without saving it.
    const forced = demoParam('theme');
    if (isThemeId(forced)) return { ...DEFAULT_CHOICE, id: forced };
    if (!isWeb || typeof window === 'undefined') return DEFAULT_CHOICE;
    try {
        const saved = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? 'null') as Partial<ThemeChoice> | null;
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
if (isWeb && typeof window !== 'undefined' && !window.location.pathname.startsWith('/admin')) {
    const saved = resolveTheme(readChoice());
    applyTokens(saved.tokens, saved.dark);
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

/** `forceDefault` keeps the admin space on its own, unthemed look. */
export const ThemeProvider: React.FC<{ forceDefault?: boolean; children: React.ReactNode }> = ({ forceDefault, children }) => {
    const [choice, setChoiceState] = useState<ThemeChoice>(readChoice);
    const resolved = useMemo(() => resolveTheme(forceDefault ? DEFAULT_CHOICE : choice), [choice, forceDefault]);

    useLayoutEffect(() => {
        applyTokens(resolved.tokens, resolved.dark);
    }, [resolved]);

    const setChoice = useCallback((next: ThemeChoice) => {
        setChoiceState(next);
        if (demoParam('theme') || !isWeb || typeof window === 'undefined') return;
        try {
            window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
        } catch (error: unknown) {
            console.error('Unable to save the theme.', error);
        }
    }, []);

    const value = useMemo<ThemeContextValue>(() => ({
        colors: C,
        choice,
        dark: forceDefault ? true : resolved.dark,
        setChoice,
        setTheme: (id) => setChoice({ ...choice, id }),
        setCustom: (accent, mode) => setChoice({ id: 'custom', accent, mode }),
    }), [choice, resolved, forceDefault, setChoice]);

    return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
};

export const useTheme = (): ThemeContextValue => {
    const context = useContext(ThemeContext);
    if (!context) {
        throw new Error('useTheme must be used within a ThemeProvider');
    }
    return context;
};
