// "18 and over only" refusal. `onRetry` lets someone who made a mistake go back and correct it.
import React from 'react';
import { StyleSheet, TouchableOpacity, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { LocalizedText as Text, useLanguage } from '../context/LanguageContext';
import { C } from './social/theme';
import { TYPE } from './social/type';

export const AccessDenied: React.FC<{ onHome?: () => void; onRetry?: () => void; site?: boolean }> = ({ onHome, onRetry, site }) => {
    const { language } = useLanguage();
    const en = language === 'en';
    return (
        <View style={styles.page}>
            <View style={styles.icon}><Feather name="slash" size={34} color={C.danger} /></View>
            <Text style={styles.title} accessibilityRole="header">{en ? 'Access denied' : 'Accès refusé'}</Text>
            <Text style={styles.text}>
                {site
                    ? (en ? 'This site is for adults only. You must be 18 or older to visit it.' : 'Ce site est réservé aux adultes. Vous devez avoir 18 ans ou plus pour y accéder.')
                    : (en ? 'You must be 18 or older to create an account.' : 'Vous devez avoir 18 ans ou plus pour créer un compte.')}
            </Text>
            {onRetry && (
                <TouchableOpacity style={styles.retry} onPress={onRetry} accessibilityRole="button">
                    <Text style={styles.retryText}>
                        {site
                            ? (en ? 'I made a mistake, go back' : 'Je me suis trompé·e, revenir')
                            : (en ? 'I made a mistake, correct my date' : 'Je me suis trompé·e, corriger ma date')}
                    </Text>
                </TouchableOpacity>
            )}
            {onHome && (
                <TouchableOpacity style={styles.button} onPress={onHome} accessibilityRole="button">
                    <Text style={styles.buttonText}>{en ? 'Back to home' : 'Retour à l’accueil'}</Text>
                </TouchableOpacity>
            )}
        </View>
    );
};

const styles = StyleSheet.create({
    page: { flex: 1, minHeight: '100%', alignItems: 'center', justifyContent: 'center', gap: 14, padding: 28, backgroundColor: C.bg },
    icon: {
        width: 72, height: 72, borderRadius: 36, alignItems: 'center', justifyContent: 'center',
        borderWidth: 2, borderColor: C.danger,
    },
    title: { ...TYPE.display, color: C.strong, textAlign: 'center' },
    text: { maxWidth: 360, color: C.soft, fontSize: 16, lineHeight: 24, textAlign: 'center' },
    retry: { marginTop: 8, paddingHorizontal: 24, paddingVertical: 13, borderRadius: 999, backgroundColor: C.accent },
    retryText: { color: C.onAccent, fontSize: 15, fontWeight: '700' },
    button: { marginTop: 2, paddingHorizontal: 24, paddingVertical: 13, borderRadius: 999, backgroundColor: C.raised },
    buttonText: { color: C.text, fontSize: 15, fontWeight: '700' },
});
