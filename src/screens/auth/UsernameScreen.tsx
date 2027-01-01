// Shown when the signed-in account has no username yet (taken or invalid at sign-up).
import React, { useState } from 'react';
import { StyleSheet, TouchableOpacity } from 'react-native';
import { LocalizedText as Text, useLanguage } from '../../context/LanguageContext';
import { useVip } from '../../context/VipContext';
import { isValidUsername, normalizeUsername } from '../../lib/auth';
import { SocialError, updateMyProfile } from '../../lib/social';
import { C } from '../../components/social/theme';
import { TYPE } from '../../components/social/type';
import { AuthFrame, Field, PrimaryButton } from './AuthScreen';

export const UsernameScreen: React.FC = () => {
    const { language } = useLanguage();
    const en = language === 'en';
    const { account, setAccount, signOut } = useVip();
    const [username, setUsername] = useState(() => normalizeUsername(account?.email.split('@')[0] ?? ''));
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const save = async () => {
        if (!account) return;
        setError(null);
        if (!isValidUsername(username)) {
            setError(en
                ? '3 to 30 characters: lowercase letters, numbers, dots or underscores.'
                : '3 à 30 caractères : lettres minuscules, chiffres, points ou tirets bas.');
            return;
        }
        setBusy(true);
        try {
            setAccount(await updateMyProfile({ username, bio: account.bio, avatarUrl: account.avatarUrl }));
        } catch (saveError: unknown) {
            console.error('Unable to save the username.', saveError);
            setError(saveError instanceof SocialError && saveError.code === '23505'
                ? en ? 'This username is already taken. Try another one.' : 'Ce nom d’utilisateur est déjà pris. Essayez-en un autre.'
                : en ? 'The username could not be saved.' : 'Le nom d’utilisateur n’a pas pu être enregistré.');
        } finally {
            setBusy(false);
        }
    };

    return (
        <AuthFrame>
            <Text style={styles.title}>{en ? 'Choose your username' : 'Choisissez votre nom d’utilisateur'}</Text>
            <Text style={styles.subtitle}>
                {en ? 'It is shown next to your likes and comments. You can change it later.' : 'Il s’affiche à côté de vos j’aime et commentaires. Vous pourrez le changer plus tard.'}
            </Text>
            <Field
                icon="at-sign"
                value={username}
                onChangeText={(text) => setUsername(normalizeUsername(text))}
                placeholder={en ? 'Username' : 'Nom d’utilisateur'}
                autoCapitalize="none"
                autoCorrect={false}
                maxLength={30}
                onSubmitEditing={() => { void save(); }}
            />
            {error && <Text style={styles.error}>{error}</Text>}
            <PrimaryButton label={en ? 'Continue' : 'Continuer'} onPress={() => { void save(); }} busy={busy} />
            <TouchableOpacity onPress={() => { void signOut(); }} style={styles.linkRow}>
                <Text style={styles.link}>{en ? 'Sign out' : 'Se déconnecter'}</Text>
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
