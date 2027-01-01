// First visit: 1. language, 2. "are you 18 or older?", 3. style. The "for whom" answer only
// picks which themes are suggested: it stays in this component and is never stored or sent.
import React, { useEffect, useState } from 'react';
import { Modal, Platform, ScrollView, StyleSheet, TouchableOpacity, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { Language, LocalizedText as Text, useLanguage } from '../../context/LanguageContext';
import { useTheme } from '../../context/ThemeContext';
import { useVip } from '../../context/VipContext';
import { confirmAge, denyAge, isAgeConfirmed } from '../../lib/age';
import { isDemoMode } from '../../lib/demo';
import { ThemeChoice, ThemeGroup } from '../social/palettes';
import { CustomTheme, ThemeGrid } from '../social/ThemePicker';
import { C } from '../social/theme';
import { fx } from '../social/motion';
import { TYPE } from '../social/type';

type Step = 'language' | 'age' | 'style';
type Audience = 'her' | 'him' | 'any';
const STEPS: Step[] = ['language', 'age', 'style'];

/** ?onboarding=1 replays the flow (also in ?demo). */
const forced = (): boolean =>
    Platform.OS === 'web' && typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('onboarding') === '1';

interface Props {
    /** Admin space: only the language is asked. */
    languageOnly?: boolean;
    /** "No" was answered to the age question. */
    onDenied: () => void;
}

export const Onboarding: React.FC<Props> = ({ languageOnly, onDenied }) => {
    const { language, setLanguage, languagePending, languageReady } = useLanguage();
    const en = language === 'en';
    const { account } = useVip();
    const { choice, setChoice } = useTheme();
    const [step, setStep] = useState<Step | null>(() => (forced() ? 'language' : null));
    const [firstVisit, setFirstVisit] = useState(forced);
    const [audience, setAudience] = useState<Audience>('any');
    const [customOpen, setCustomOpen] = useState(false);
    const [initial, setInitial] = useState<ThemeChoice>(choice);

    const needsAge = () => !languageOnly && (forced() || (!isDemoMode() && !account?.isAdmin && !isAgeConfirmed()));

    useEffect(() => {
        if (!languageReady) return;
        if (languagePending) {
            setFirstVisit(true);
            setStep('language');
        } else if (needsAge()) {
            setStep((current) => current ?? 'age');
        }
    }, [languageReady, languagePending, languageOnly]); // eslint-disable-line react-hooks/exhaustive-deps

    if (!step || (languageOnly && step !== 'language')) return null;

    const pickLanguage = (next: Language) => {
        setLanguage(next);
        setInitial(choice);
        setStep(languageOnly ? null : needsAge() ? 'age' : 'style');
    };

    const answerYes = () => {
        confirmAge();
        setInitial(choice);
        // Visitors who had already chosen their language only needed to confirm their age.
        setStep(firstVisit ? 'style' : null);
    };

    const answerNo = () => {
        denyAge(true);
        setStep(null);
        onDenied();
    };

    const audiences: { key: Audience; label: string }[] = [
        { key: 'her', label: en ? 'For her' : 'Pour elle' },
        { key: 'him', label: en ? 'For him' : 'Pour lui' },
        { key: 'any', label: en ? 'No preference' : 'Peu importe' },
    ];
    const groups: ThemeGroup[] = audience === 'any' ? ['classic', 'her', 'him'] : [audience];

    return (
        <Modal visible transparent animationType="fade" onRequestClose={() => undefined}>
            <View style={styles.overlay}>
                <View key={step} {...fx('rise1')} style={[styles.card, step === 'style' && styles.cardStyle]}>
                    <View style={styles.dots}>
                        {!languageOnly && firstVisit && STEPS.map((value) => (
                            <View key={value} style={[styles.dot, step === value && styles.dotActive]} />
                        ))}
                    </View>
                    {step === 'language' && (
                        <>
                            <Text style={styles.title}>Choose your language</Text>
                            <Text style={styles.subtitle}>Choisissez votre langue</Text>
                            <TouchableOpacity accessibilityRole="button" style={styles.primary} onPress={() => pickLanguage('en')}>
                                <Text style={styles.primaryText}>English</Text>
                            </TouchableOpacity>
                            <TouchableOpacity accessibilityRole="button" style={[styles.primary, styles.secondary]} onPress={() => pickLanguage('fr')}>
                                <Text style={[styles.primaryText, styles.secondaryText]}>Français</Text>
                            </TouchableOpacity>
                        </>
                    )}
                    {step === 'age' && (
                        <>
                            <Text style={styles.age}>18+</Text>
                            <Text style={styles.title}>{en ? 'This site is for adults only.' : 'Ce site est réservé aux adultes.'}</Text>
                            <Text style={styles.subtitle}>{en ? 'Are you 18 or older?' : 'Avez-vous 18 ans ou plus ?'}</Text>
                            <TouchableOpacity accessibilityRole="button" style={styles.primary} onPress={answerYes}>
                                <Text style={styles.primaryText}>{en ? 'Yes, I am 18 or older' : 'Oui, j’ai 18 ans ou plus'}</Text>
                            </TouchableOpacity>
                            <TouchableOpacity accessibilityRole="button" style={[styles.primary, styles.secondary]} onPress={answerNo}>
                                <Text style={[styles.primaryText, styles.secondaryText]}>{en ? 'No' : 'Non'}</Text>
                            </TouchableOpacity>
                        </>
                    )}
                    {step === 'style' && (
                        <>
                            <Text style={styles.title}>{en ? 'Choose your style' : 'Choisissez votre style'}</Text>
                            <Text style={styles.subtitle}>{en ? 'Who is it for? (optional)' : 'Pour qui ? (facultatif)'}</Text>
                            <View style={styles.chips}>
                                {audiences.map((item) => (
                                    <TouchableOpacity
                                        key={item.key}
                                        style={[styles.chip, audience === item.key && styles.chipActive]}
                                        onPress={() => setAudience(item.key)}
                                        accessibilityState={{ selected: audience === item.key }}
                                    >
                                        <Text style={[styles.chipText, audience === item.key && { color: C.onAccent }]}>{item.label}</Text>
                                    </TouchableOpacity>
                                ))}
                            </View>
                            <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent}>
                                <ThemeGrid groups={groups} />
                                <TouchableOpacity style={styles.customToggle} onPress={() => setCustomOpen((value) => !value)}>
                                    <Feather name="sliders" size={16} color={C.violet} />
                                    <Text style={styles.customText}>{en ? 'Customize' : 'Personnaliser'}</Text>
                                    <Feather name={customOpen ? 'chevron-up' : 'chevron-down'} size={16} color={C.violet} />
                                </TouchableOpacity>
                                {customOpen && <CustomTheme />}
                                <Text style={styles.hint}>
                                    {en ? 'Every theme stays available in Settings.' : 'Tous les thèmes restent disponibles dans les paramètres.'}
                                </Text>
                            </ScrollView>
                            <View style={styles.footer}>
                                <TouchableOpacity
                                    style={styles.skip}
                                    onPress={() => {
                                        setChoice(initial);
                                        setStep(null);
                                    }}
                                >
                                    <Text style={styles.skipText}>{en ? 'Skip' : 'Passer'}</Text>
                                </TouchableOpacity>
                                <TouchableOpacity style={[styles.primary, styles.done]} onPress={() => setStep(null)}>
                                    <Text style={styles.primaryText}>{en ? 'Done' : 'Terminer'}</Text>
                                </TouchableOpacity>
                            </View>
                        </>
                    )}
                </View>
            </View>
        </Modal>
    );
};

const styles = StyleSheet.create({
    overlay: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: 'rgba(8, 7, 5, 0.88)', padding: 14 },
    card: {
        width: '100%', maxWidth: 380, maxHeight: '100%', backgroundColor: C.card, borderColor: C.borderStrong,
        borderWidth: 1, borderRadius: 24, padding: 22,
    },
    cardStyle: { maxWidth: 620 },
    dots: { flexDirection: 'row', justifyContent: 'center', gap: 6, marginBottom: 12 },
    dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: C.raised },
    dotActive: { width: 20, backgroundColor: C.gold },
    age: { ...TYPE.hero, color: C.gold, textAlign: 'center', marginBottom: 6 },
    title: { ...TYPE.title, color: C.strong, textAlign: 'center' },
    subtitle: { color: C.slate, fontSize: 15, textAlign: 'center', marginTop: 4, marginBottom: 14 },
    primary: { alignItems: 'center', backgroundColor: C.accent, borderRadius: 999, paddingVertical: 14, paddingHorizontal: 10, marginTop: 10 },
    primaryText: { color: C.onAccent, fontSize: 16, fontWeight: '700', textAlign: 'center' },
    secondary: { backgroundColor: C.raised },
    secondaryText: { color: C.text },
    chips: { flexDirection: 'row', gap: 8, marginBottom: 12 },
    chip: { flex: 1, alignItems: 'center', justifyContent: 'center', minHeight: 40, borderRadius: 999, backgroundColor: C.raised, paddingHorizontal: 6 },
    chipActive: { backgroundColor: C.accent },
    chipText: { color: C.soft, fontSize: 13, fontWeight: '700', textAlign: 'center' },
    scroll: { flexGrow: 0, flexShrink: 1 },
    scrollContent: { gap: 12 },
    customToggle: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 8 },
    customText: { color: C.violet, fontSize: 14, fontWeight: '600' },
    hint: { color: C.faint, fontSize: 12, textAlign: 'center' },
    footer: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 10 },
    skip: { paddingHorizontal: 18, paddingVertical: 14 },
    skipText: { color: C.muted, fontSize: 15, fontWeight: '700' },
    done: { flex: 1, marginTop: 0 },
});
