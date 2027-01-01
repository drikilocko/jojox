// "Paramètres" of the admin space: password, page profile, theme, language, sign out.
import React, { useState } from 'react';
import { StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { authErrorText, MIN_PASSWORD_LENGTH, updatePassword } from '../../lib/auth';
import { CustomTheme, ThemeGrid } from '../social/ThemePicker';
import { Button, Lang, Translate, colors, styles as ui } from './ui';

interface Props {
    demo: boolean;
    email: string | null;
    language: Lang;
    setLanguage: (language: Lang) => void;
    t: Translate;
    onPasswordChanged: () => void;
    onEditProfile: () => void;
    onSignOut: () => void;
    signingOut?: boolean;
}

export const SettingsPanel: React.FC<Props> = ({
    demo, email, language, setLanguage, t, onPasswordChanged, onEditProfile, onSignOut, signingOut,
}) => {
    const [password, setPassword] = useState('');
    const [confirm, setConfirm] = useState('');
    const [visible, setVisible] = useState(false);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const changePassword = async () => {
        if (busy) return;
        if (password.length < MIN_PASSWORD_LENGTH) {
            setError(t(`Au moins ${MIN_PASSWORD_LENGTH} caractères.`, `At least ${MIN_PASSWORD_LENGTH} characters.`));
            return;
        }
        if (password !== confirm) {
            setError(t('Les deux mots de passe sont différents.', 'The two passwords do not match.'));
            return;
        }
        setBusy(true);
        setError(null);
        try {
            // The demo only pretends.
            if (!demo) await updatePassword(password);
            setPassword('');
            setConfirm('');
            onPasswordChanged();
        } catch (updateError: unknown) {
            setError(authErrorText(updateError, language === 'en'));
        } finally {
            setBusy(false);
        }
    };

    const field = (value: string, onChange: (value: string) => void, placeholder: string) => (
        <TextInput
            style={ui.input}
            value={value}
            onChangeText={onChange}
            secureTextEntry={!visible}
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="new-password"
            placeholder={placeholder}
            placeholderTextColor={colors.faint}
            onSubmitEditing={() => { void changePassword(); }}
        />
    );

    return (
        <View style={styles.column}>
            <Text style={styles.title}>{t('Paramètres', 'Settings')}</Text>

            <View style={styles.card}>
                <Text style={styles.cardTitle}>{t('Changer le mot de passe', 'Change password')}</Text>
                {!!email && <Text style={ui.muted}>{email}</Text>}
                {field(password, setPassword, t('Nouveau mot de passe', 'New password'))}
                {field(confirm, setConfirm, t('Confirmer le mot de passe', 'Confirm password'))}
                <TouchableOpacity style={ui.row} onPress={() => setVisible((value) => !value)}>
                    <Feather name={visible ? 'eye-off' : 'eye'} size={16} color={colors.muted} />
                    <Text style={ui.muted}>{visible ? t('Masquer', 'Hide') : t('Afficher', 'Show')}</Text>
                </TouchableOpacity>
                {error && <Text accessibilityRole="alert" style={ui.error}>{error}</Text>}
                <Button label={busy ? t('Enregistrement…', 'Saving…') : t('Changer le mot de passe', 'Change password')} icon="key" kind="primary" onPress={() => { void changePassword(); }} disabled={busy} />
            </View>

            <View style={styles.card}>
                <Text style={styles.cardTitle}>{t('Ma page', 'My page')}</Text>
                <Button label={t('Modifier le profil', 'Edit profile')} icon="user" onPress={onEditProfile} />
            </View>

            <View style={styles.card}>
                <Text style={styles.cardTitle}>{t('Thème', 'Theme')}</Text>
                <Text style={ui.muted}>{t('Pour ton espace admin uniquement.', 'For your admin space only.')}</Text>
                <ThemeGrid groups={['classic', 'her', 'him']} />
                <Text style={ui.label}>{t('Personnalisé', 'Custom')}</Text>
                <CustomTheme />
            </View>

            <View style={styles.card}>
                <Text style={styles.cardTitle}>{t('Langue', 'Language')}</Text>
                <View style={ui.row}>
                    {(['fr', 'en'] as const).map((value) => (
                        <Button key={value} label={value === 'fr' ? 'Français' : 'English'} kind={language === value ? 'primary' : 'secondary'} onPress={() => setLanguage(value)} grow />
                    ))}
                </View>
            </View>

            <Button label={t('Se déconnecter', 'Sign out')} icon="log-out" kind="danger" onPress={onSignOut} disabled={signingOut} />
        </View>
    );
};

const styles = StyleSheet.create({
    column: { width: '100%', maxWidth: 520, alignSelf: 'center', gap: 14 },
    title: { color: colors.text, fontSize: 20, fontWeight: '800' },
    card: { gap: 10, padding: 16, borderRadius: 14, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
    cardTitle: { color: colors.text, fontSize: 15, fontWeight: '800' },
});
