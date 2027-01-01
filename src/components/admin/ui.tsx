// Shared look for the admin (Jojo page owner) screens: dark surfaces, gold accent.
import React from 'react';
import { Image, Modal, Pressable, ScrollView, StyleSheet, Text, TouchableOpacity, View, useWindowDimensions } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import type { Audience, MemberPlan } from '../../lib/adminSocial';

export const colors = {
    bg: '#07090f',
    surface: '#0f1422',
    surface2: '#161d2f',
    border: 'rgba(148, 163, 184, 0.2)',
    text: '#ffffff',
    soft: '#e2e8f0',
    muted: '#94a3b8',
    gold: '#fbbf24',
    goldSoft: '#fde68a',
    violet: '#8b5cf6',
    violetSoft: '#c4b5fd',
    danger: '#f87171',
    dangerBg: 'rgba(239, 68, 68, 0.14)',
    success: '#34d399',
};

export type Lang = 'fr' | 'en';
export type Translate = (fr: string, en: string) => string;
export const translator = (language: Lang): Translate => (fr, en) => (language === 'en' ? en : fr);

export const compactNumber = (value: number, language: Lang) =>
    new Intl.NumberFormat(language === 'en' ? 'en-US' : 'fr-FR', { notation: 'compact', maximumFractionDigits: 1 }).format(value);

/** "3 min", "5 h", "2 j" / "2 d", then a date. */
export function timeAgo(value: string, language: Lang): string {
    const diff = Math.max(0, Date.now() - new Date(value).getTime());
    const minutes = Math.floor(diff / 60000);
    if (minutes < 1) return language === 'en' ? 'now' : 'à l’instant';
    if (minutes < 60) return `${minutes} min`;
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `${hours} h`;
    const days = Math.floor(hours / 24);
    if (days < 7) return language === 'en' ? `${days} d` : `${days} j`;
    return new Date(value).toLocaleDateString(language === 'en' ? 'en-GB' : 'fr-FR', { day: 'numeric', month: 'short' });
}

export const formatDate = (value: string | null, language: Lang) =>
    value
        ? new Date(value).toLocaleDateString(language === 'en' ? 'en-GB' : 'fr-FR', { day: 'numeric', month: 'short', year: 'numeric' })
        : '—';

export const audienceLabel = (value: Audience, t: Translate) =>
    value === 'public' ? t('Public', 'Public') : value === 'premium' ? 'Premium' : t('Membres', 'Members');

export const audienceColor = (value: Audience) =>
    value === 'public' ? '#10b981' : value === 'premium' ? '#f59e0b' : '#8b5cf6';

/** "Who can watch?" list, shared by new posts and new stories. */
export const AudiencePicker: React.FC<{ value: Audience; onChange: (value: Audience) => void; t: Translate }> = ({ value: selected, onChange, t }) => (
    <View style={{ gap: 10 }}>
        <Text style={styles.label}>{t('Qui peut regarder ?', 'Who can watch?')}</Text>
        {(['public', 'members', 'premium'] as const).map((value) => (
            <TouchableOpacity
                key={value}
                style={[styles.audience, selected === value && { borderColor: audienceColor(value), backgroundColor: `${audienceColor(value)}1f` }]}
                onPress={() => onChange(value)}
                accessibilityState={{ selected: selected === value }}
            >
                <Feather name={value === 'public' ? 'globe' : value === 'premium' ? 'star' : 'users'} size={18} color={audienceColor(value)} />
                <View style={{ flex: 1 }}>
                    <Text style={styles.audienceTitle}>{audienceLabel(value, t)}</Text>
                    <Text style={styles.muted}>
                        {value === 'public'
                            ? t('Tout le monde, même sans compte.', 'Everyone, even without an account.')
                            : value === 'premium'
                                ? t('Membres Premium uniquement.', 'Premium members only.')
                                : t('Membres Standard et Premium.', 'Standard and Premium members.')}
                    </Text>
                </View>
                <Feather name={selected === value ? 'check-circle' : 'circle'} size={18} color={selected === value ? audienceColor(value) : colors.muted} />
            </TouchableOpacity>
        ))}
    </View>
);

export const planLabel = (value: MemberPlan, t: Translate) =>
    value === 'premium' ? 'Premium' : value === 'standard' ? 'Standard' : t('Sans abonnement', 'No plan');

/** Round avatar; `ring` draws the gold-to-violet ring used for Jojo. */
export const Avatar: React.FC<{ uri: string | null; name: string | null; size: number; ring?: boolean }> = ({ uri, name, size, ring = false }) => {
    const inner = ring ? size - 8 : size;
    const face = uri ? (
        <Image source={{ uri }} style={{ width: inner, height: inner, borderRadius: inner / 2, backgroundColor: colors.surface2 }} />
    ) : (
        <View style={[styles.fallback, { width: inner, height: inner, borderRadius: inner / 2 }]}>
            <Text style={[styles.fallbackText, { fontSize: inner * 0.42 }]}>{(name ?? '?').slice(0, 1).toUpperCase()}</Text>
        </View>
    );
    if (!ring) return face;
    return (
        <LinearGradient
            colors={['#fde68a', '#f59e0b', '#8b5cf6']}
            start={{ x: 0, y: 1 }}
            end={{ x: 1, y: 0 }}
            style={{ width: size, height: size, borderRadius: size / 2, alignItems: 'center', justifyContent: 'center' }}
        >
            <View style={{ padding: 2, borderRadius: size / 2, backgroundColor: colors.bg }}>{face}</View>
        </LinearGradient>
    );
};

export const Pill: React.FC<{ label: string; color: string; small?: boolean }> = ({ label, color, small }) => (
    <View style={[styles.pill, { backgroundColor: `${color}26`, borderColor: `${color}66` }, small && styles.pillSmall]}>
        <Text style={[styles.pillText, { color }, small && { fontSize: 10 }]}>{label}</Text>
    </View>
);

export const Button: React.FC<{
    label: string;
    onPress: () => void;
    icon?: React.ComponentProps<typeof Feather>['name'];
    kind?: 'primary' | 'secondary' | 'danger';
    disabled?: boolean;
    grow?: boolean;
}> = ({ label, onPress, icon, kind = 'secondary', disabled, grow }) => (
    <TouchableOpacity
        onPress={onPress}
        disabled={disabled}
        accessibilityRole="button"
        style={[
            styles.button,
            kind === 'primary' && styles.buttonPrimary,
            kind === 'danger' && styles.buttonDanger,
            grow && { flex: 1 },
            disabled && { opacity: 0.5 },
        ]}
    >
        {icon && <Feather name={icon} size={15} color={kind === 'primary' ? '#1c1306' : kind === 'danger' ? colors.danger : colors.text} />}
        <Text style={[styles.buttonText, kind === 'primary' && { color: '#1c1306' }, kind === 'danger' && { color: colors.danger }]}>{label}</Text>
    </TouchableOpacity>
);

/** Bottom sheet on phones, centered card on wide screens. */
export const Sheet: React.FC<{
    visible: boolean;
    onClose: () => void;
    title: string;
    closeLabel: string;
    wide?: boolean;
    scroll?: boolean;
    children: React.ReactNode;
}> = ({ visible, onClose, title, closeLabel, wide, scroll = true, children }) => {
    const { width } = useWindowDimensions();
    const phone = width < 700;
    return (
        <Modal visible={visible} transparent animationType={phone ? 'slide' : 'fade'} onRequestClose={onClose}>
            <Pressable style={[styles.backdrop, phone && styles.backdropPhone]} onPress={onClose}>
                <Pressable
                    style={[styles.sheet, wide && styles.sheetWide, phone && styles.sheetPhone]}
                    onPress={() => undefined}
                >
                    {phone && <View style={styles.grabber} />}
                    <View style={styles.sheetHead}>
                        <Text style={styles.sheetTitle} numberOfLines={1}>{title}</Text>
                        <TouchableOpacity onPress={onClose} accessibilityLabel={closeLabel} style={styles.close}>
                            <Feather name="x" size={18} color={colors.text} />
                        </TouchableOpacity>
                    </View>
                    {scroll ? (
                        <ScrollView style={styles.sheetBody} contentContainerStyle={{ gap: 12, paddingBottom: 8 }} keyboardShouldPersistTaps="handled">
                            {children}
                        </ScrollView>
                    ) : children}
                </Pressable>
            </Pressable>
        </Modal>
    );
};

export const confirmAction = (message: string): boolean => {
    if (typeof window !== 'undefined' && typeof window.confirm === 'function') return window.confirm(message);
    return true;
};

export const styles = StyleSheet.create({
    fallback: {
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: '#33265b',
    },
    fallbackText: {
        color: colors.text,
        fontWeight: '800',
    },
    pill: {
        alignSelf: 'flex-start',
        paddingHorizontal: 9,
        paddingVertical: 4,
        borderRadius: 999,
        borderWidth: 1,
    },
    pillSmall: {
        paddingHorizontal: 7,
        paddingVertical: 2,
    },
    pillText: {
        fontSize: 11,
        fontWeight: '800',
        letterSpacing: 0.3,
    },
    button: {
        minHeight: 38,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 7,
        paddingHorizontal: 14,
        paddingVertical: 8,
        borderRadius: 10,
        backgroundColor: 'rgba(255, 255, 255, 0.09)',
        borderWidth: 1,
        borderColor: 'rgba(255, 255, 255, 0.12)',
    },
    buttonPrimary: {
        backgroundColor: colors.gold,
        borderColor: colors.gold,
    },
    buttonDanger: {
        backgroundColor: colors.dangerBg,
        borderColor: 'rgba(248, 113, 113, 0.35)',
    },
    buttonText: {
        color: colors.text,
        fontSize: 13,
        fontWeight: '700',
    },
    backdrop: {
        flex: 1,
        backgroundColor: 'rgba(2, 4, 10, 0.78)',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 16,
    },
    backdropPhone: {
        justifyContent: 'flex-end',
        padding: 0,
    },
    sheet: {
        width: '100%',
        maxWidth: 520,
        maxHeight: '92%',
        gap: 12,
        padding: 18,
        borderRadius: 18,
        backgroundColor: '#111827',
        borderWidth: 1,
        borderColor: colors.border,
    },
    sheetWide: {
        maxWidth: 980,
    },
    sheetPhone: {
        maxWidth: '100%',
        maxHeight: '94%',
        borderBottomLeftRadius: 0,
        borderBottomRightRadius: 0,
        paddingTop: 8,
    },
    grabber: {
        alignSelf: 'center',
        width: 40,
        height: 4,
        borderRadius: 2,
        backgroundColor: 'rgba(255, 255, 255, 0.25)',
    },
    sheetHead: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 12,
    },
    sheetTitle: {
        flex: 1,
        color: colors.text,
        fontSize: 17,
        fontWeight: '800',
    },
    close: {
        width: 34,
        height: 34,
        borderRadius: 17,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: 'rgba(255, 255, 255, 0.08)',
    },
    sheetBody: {
        flexGrow: 0,
    },
    input: {
        color: colors.text,
        fontSize: 16,
        borderColor: '#334155',
        borderWidth: 1,
        borderRadius: 10,
        backgroundColor: '#0b1220',
        paddingHorizontal: 12,
        paddingVertical: 10,
    },
    label: {
        color: colors.soft,
        fontSize: 13,
        fontWeight: '700',
    },
    muted: {
        color: colors.muted,
        fontSize: 13,
        lineHeight: 19,
    },
    error: {
        color: '#fecaca',
        backgroundColor: 'rgba(239, 68, 68, 0.14)',
        borderRadius: 9,
        padding: 10,
        fontSize: 13,
    },
    audience: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        padding: 12,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#334155',
    },
    audienceTitle: {
        color: colors.text,
        fontSize: 14,
        fontWeight: '800',
    },
    row: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
    },
});
