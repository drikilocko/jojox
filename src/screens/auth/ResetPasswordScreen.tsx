// Landing of the password-reset email link: choose a new password.
import React, { useState } from 'react';
import { StyleSheet, TouchableOpacity } from 'react-native';
import { LocalizedText as Text, useLanguage } from '../../context/LanguageContext';
import { useVip } from '../../context/VipContext';
import { authErrorText, MIN_PASSWORD_LENGTH, updatePassword } from '../../lib/auth';
import { C } from '../../components/social/theme';
import { TYPE } from '../../components/social/type';
import { AuthFrame, Field, PrimaryButton } from './AuthScreen';

export const ResetPasswordScreen: React.FC = () => {
    const { language } = useLanguage();
    const en = language === 'en';
    const { finishRecovery, status, openAuth } = useVip();
    const [password, setPassword] = useState('');
    const [confirm, setConfirm] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [done, setDone] = useState(false);

    const save = async () => {
        setError(null);
        if (password.length < MIN_PASSWORD_LENGTH) {
            setError(en
                ? `The password needs at least ${MIN_PASSWORD_LENGTH} characters.`
                : `Le mot de passe doit contenir au moins ${MIN_PASSWORD_LENGTH} caractères.`);
            return;
        }
        if (password !== confirm) {
            setError(en ? 'The two passwords are different.' : 'Les deux mots de passe sont différents.');
            return;
        }
        setBusy(true);
        try {
            await updatePassword(password);
            setDone(true);
        } catch (updateError: unknown) {
            setError(authErrorText(updateError, en));
        } finally {
            setBusy(false);
        }
    };

    // The link session could not be opened (expired link): ask for a new one.
    if (status === 'signed-out') {
        return (
            <AuthFrame>
                <Text style={styles.title}>{en ? 'Link expired' : 'Lien expiré'}</Text>
                <Text style={styles.subtitle}>
                    {en ? 'This reset link is invalid or has expired. Ask for a new one.' : 'Ce lien de réinitialisation est invalide ou a expiré. Demandez-en un nouveau.'}
                </Text>
                <PrimaryButton
                    label={en ? 'Get a new link' : 'Recevoir un nouveau lien'}
                    onPress={() => { finishRecovery(); openAuth('forgot'); }}
                />
            </AuthFrame>
        );
    }

    if (done) {
        return (
            <AuthFrame>
                <Text style={styles.title}>{en ? 'Password changed' : 'Mot de passe modifié'}</Text>
                <Text style={styles.subtitle}>{en ? 'Your new password is saved.' : 'Votre nouveau mot de passe est enregistré.'}</Text>
                <PrimaryButton label={en ? 'Continue' : 'Continuer'} onPress={finishRecovery} />
            </AuthFrame>
        );
    }

    return (
        <AuthFrame>
            <Text style={styles.title}>{en ? 'New password' : 'Nouveau mot de passe'}</Text>
            <Text style={styles.subtitle}>{en ? 'Choose a new password for your account.' : 'Choisissez un nouveau mot de passe pour votre compte.'}</Text>
            <Field icon="lock" secure value={password} onChangeText={setPassword} placeholder={en ? 'New password' : 'Nouveau mot de passe'} autoCapitalize="none" autoComplete="new-password" />
            <Field icon="lock" secure value={confirm} onChangeText={setConfirm} placeholder={en ? 'Confirm the password' : 'Confirmez le mot de passe'} autoCapitalize="none" autoComplete="new-password" onSubmitEditing={() => { void save(); }} />
            {error && <Text style={styles.error}>{error}</Text>}
            <PrimaryButton label={en ? 'Save the password' : 'Enregistrer le mot de passe'} onPress={() => { void save(); }} busy={busy} />
            <TouchableOpacity onPress={finishRecovery} style={styles.linkRow}>
                <Text style={styles.link}>{en ? 'Cancel' : 'Annuler'}</Text>
            </TouchableOpacity>
        </AuthFrame>
    );
};

const styles = StyleSheet.create({
    title: { ...TYPE.title, fontSize: 25, lineHeight: 32, color: C.strong, textAlign: 'center' },
    subtitle: { color: C.muted, fontSize: 14, lineHeight: 20, textAlign: 'center', marginBottom: 6 },
    error: { color: C.danger, fontSize: 13, lineHeight: 19 },
    linkRow: { alignItems: 'center', paddingVertical: 6 },
    link: { color: C.muted, fontSize: 14, fontWeight: '700' },
});
