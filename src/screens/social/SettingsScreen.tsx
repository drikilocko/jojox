// Settings of the signed-in member: account, subscription, appearance, privacy, help.
import React, { useState } from 'react';
import { ScrollView, StyleSheet, TouchableOpacity, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { LocalizedText as Text, useLanguage } from '../../context/LanguageContext';
import { useSocial } from '../../context/SocialContext';
import { useTheme } from '../../context/ThemeContext';
import { useVip } from '../../context/VipContext';
import { ProfileEditForm } from '../../components/social/ProfileEditForm';
import { SubscriptionCard } from '../../components/social/SubscriptionCard';
import { CustomTheme, ThemeGrid } from '../../components/social/ThemePicker';
import { PRESETS } from '../../components/social/palettes';
import { C } from '../../components/social/theme';
import { TYPE } from '../../components/social/type';
import { authErrorText, MIN_PASSWORD_LENGTH, updatePassword } from '../../lib/auth';
import { Field, PrimaryButton } from '../auth/AuthScreen';

export type SettingsPage = 'main' | 'profile' | 'password' | 'appearance';

type IconName = React.ComponentProps<typeof Feather>['name'];

const Row: React.FC<{
    icon: IconName;
    label: string;
    value?: string;
    onPress?: () => void;
    danger?: boolean;
    children?: React.ReactNode;
}> = ({ icon, label, value, onPress, danger, children }) => {
    const content = (
        <>
            <Feather name={icon} size={19} color={danger ? C.danger : C.gold} />
            <View style={styles.rowBody}>
                <Text style={[styles.rowLabel, danger && { color: C.danger }]}>{label}</Text>
                {!!value && <Text style={styles.rowValue} numberOfLines={1}>{value}</Text>}
            </View>
            {children}
            {onPress && !danger && <Feather name="chevron-right" size={18} color={C.faint} />}
        </>
    );
    // A row without action is a plain view, so the controls it holds stay clickable.
    return onPress
        ? <TouchableOpacity style={styles.row} onPress={onPress} accessibilityRole="button">{content}</TouchableOpacity>
        : <View style={styles.row}>{content}</View>;
};

const Section: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) => (
    <View style={styles.section}>
        <Text style={styles.sectionTitle}>{title}</Text>
        <View style={styles.box}>{children}</View>
    </View>
);

const PasswordForm: React.FC<{ onDone: () => void }> = ({ onDone }) => {
    const { language } = useLanguage();
    const en = language === 'en';
    const { toast } = useSocial();
    const [password, setPassword] = useState('');
    const [confirm, setConfirm] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const submit = async () => {
        if (busy) return;
        if (password.length < MIN_PASSWORD_LENGTH) {
            setError(en ? `At least ${MIN_PASSWORD_LENGTH} characters.` : `Au moins ${MIN_PASSWORD_LENGTH} caractères.`);
            return;
        }
        if (password !== confirm) {
            setError(en ? 'The two passwords do not match.' : 'Les deux mots de passe sont différents.');
            return;
        }
        setBusy(true);
        setError(null);
        try {
            await updatePassword(password);
            toast(en ? 'Password changed' : 'Mot de passe modifié');
            onDone();
        } catch (updateError: unknown) {
            setError(authErrorText(updateError, en));
        } finally {
            setBusy(false);
        }
    };

    return (
        <View style={styles.form}>
            <Text style={styles.note}>{en ? `At least ${MIN_PASSWORD_LENGTH} characters.` : `Au moins ${MIN_PASSWORD_LENGTH} caractères.`}</Text>
            <Field icon="lock" secure value={password} onChangeText={setPassword} placeholder={en ? 'New password' : 'Nouveau mot de passe'} autoCapitalize="none" />
            <Field icon="lock" secure value={confirm} onChangeText={setConfirm} placeholder={en ? 'Confirm password' : 'Confirmer le mot de passe'} autoCapitalize="none" onSubmitEditing={() => { void submit(); }} />
            {error && <Text style={styles.error}>{error}</Text>}
            <PrimaryButton label={en ? 'Change password' : 'Changer le mot de passe'} onPress={() => { void submit(); }} busy={busy} />
        </View>
    );
};

export const SettingsScreen: React.FC<{ page: SettingsPage; onNavigate: (page: SettingsPage | null) => void }> = ({ page, onNavigate }) => {
    const { language, setLanguage } = useLanguage();
    const en = language === 'en';
    const { account, openPayment, signOut } = useVip();
    const { openChat } = useSocial();
    const { choice } = useTheme();

    if (!account) return null;

    const themeName = PRESETS.find((preset) => preset.id === choice.id)?.name[language] ?? (en ? 'Custom' : 'Personnalisé');
    const titles: Record<SettingsPage, string> = {
        main: en ? 'Settings' : 'Paramètres',
        profile: en ? 'Edit profile' : 'Modifier le profil',
        password: en ? 'Change password' : 'Changer le mot de passe',
        appearance: en ? 'Theme' : 'Thème',
    };
    const back = () => onNavigate(page === 'main' ? null : 'main');

    return (
        <ScrollView key={page} style={styles.page} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
            <View style={styles.column}>
                <View style={styles.head}>
                    <TouchableOpacity onPress={back} style={styles.back} accessibilityLabel={en ? 'Back' : 'Retour'}>
                        <Feather name="arrow-left" size={22} color={C.text} />
                    </TouchableOpacity>
                    <Text style={styles.title}>{titles[page]}</Text>
                </View>

                {page === 'profile' && <ProfileEditForm onDone={() => onNavigate('main')} />}
                {page === 'password' && <PasswordForm onDone={() => onNavigate('main')} />}
                {page === 'appearance' && (
                    <>
                        <Text style={styles.sectionTitle}>{en ? 'CLASSIC' : 'CLASSIQUES'}</Text>
                        <ThemeGrid groups={['classic']} />
                        <Text style={styles.sectionTitle}>{en ? 'FOR HER' : 'POUR ELLE'}</Text>
                        <ThemeGrid groups={['her']} />
                        <Text style={styles.sectionTitle}>{en ? 'FOR HIM' : 'POUR LUI'}</Text>
                        <ThemeGrid groups={['him']} />
                        <Text style={styles.sectionTitle}>{en ? 'CUSTOM' : 'PERSONNALISÉ'}</Text>
                        <CustomTheme />
                    </>
                )}

                {page === 'main' && (
                    <>
                        <Section title={en ? 'ACCOUNT' : 'COMPTE'}>
                            <Row icon="user" label={titles.profile} value={account.username ?? ''} onPress={() => onNavigate('profile')} />
                            <Row icon="mail" label={en ? 'Email' : 'E-mail'} value={account.email} />
                            <Row icon="key" label={titles.password} onPress={() => onNavigate('password')} />
                        </Section>

                        <View style={styles.section}>
                            <Text style={styles.sectionTitle}>{en ? 'SUBSCRIPTION' : 'ABONNEMENT'}</Text>
                            {account.isAdmin ? (
                                <View style={styles.box}>
                                    <Row icon="shield" label={en ? 'Full access' : 'Accès complet'} value={en ? 'Page owner account' : 'Compte de la page'} />
                                </View>
                            ) : <SubscriptionCard />}
                        </View>

                        <Section title={en ? 'APPEARANCE' : 'APPARENCE'}>
                            <Row icon="droplet" label={titles.appearance} value={themeName} onPress={() => onNavigate('appearance')} />
                            <Row icon="globe" label={en ? 'Language' : 'Langue'}>
                                <View style={styles.segment}>
                                    {(['fr', 'en'] as const).map((code) => (
                                        <TouchableOpacity
                                            key={code}
                                            style={[styles.segmentItem, language === code && styles.segmentActive]}
                                            onPress={() => setLanguage(code)}
                                            accessibilityState={{ selected: language === code }}
                                        >
                                            <Text style={[styles.segmentText, language === code && { color: C.onAccent }]}>{code.toUpperCase()}</Text>
                                        </TouchableOpacity>
                                    ))}
                                </View>
                            </Row>
                        </Section>

                        <Section title={en ? 'PRIVACY' : 'CONFIDENTIALITÉ'}>
                            <Row icon="clock" label={en ? 'Messages disappear after 24 h' : 'Les messages disparaissent après 24 h'} />
                        </Section>

                        {!account.isAdmin && (
                            <Section title={en ? 'HELP' : 'AIDE'}>
                                <Row icon="star" label={en ? 'Custom request' : 'Demande sur mesure'} onPress={() => openPayment('custom')} />
                                <Row icon="message-circle" label={en ? 'Contact Jojo' : 'Contacter Jojo'} onPress={openChat} />
                            </Section>
                        )}

                        <View style={[styles.section, styles.box]}>
                            <Row icon="log-out" label={en ? 'Sign out' : 'Se déconnecter'} danger onPress={() => { void signOut(); }} />
                        </View>
                    </>
                )}
            </View>
        </ScrollView>
    );
};

const styles = StyleSheet.create({
    page: { flex: 1, backgroundColor: C.bg },
    content: { padding: 16, paddingBottom: 40 },
    column: { width: '100%', maxWidth: 600, alignSelf: 'center', gap: 12 },
    head: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    back: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
    title: { ...TYPE.title, flex: 1, color: C.strong },
    section: { gap: 6, marginTop: 6 },
    sectionTitle: { ...TYPE.eyebrow, color: C.muted, marginTop: 4, marginLeft: 4 },
    box: { borderRadius: 18, backgroundColor: C.surface, borderWidth: 1, borderColor: C.border, overflow: 'hidden' },
    row: { flexDirection: 'row', alignItems: 'center', gap: 13, paddingHorizontal: 14, minHeight: 54, paddingVertical: 10 },
    rowBody: { flex: 1, minWidth: 0 },
    rowLabel: { color: C.text, fontSize: 15, fontWeight: '500' },
    rowValue: { color: C.muted, fontSize: 13 },
    segment: { flexDirection: 'row', backgroundColor: C.raised, borderRadius: 10, padding: 3 },
    segmentItem: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 8 },
    segmentActive: { backgroundColor: C.accent },
    segmentText: { color: C.muted, fontSize: 13, fontWeight: '700' },
    form: { gap: 12 },
    note: { color: C.muted, fontSize: 13 },
    error: { color: C.danger, fontSize: 13 },
});
