// Username and bio editor, used by "Mon espace" and by the settings.
import React, { useState } from 'react';
import { ActivityIndicator, StyleSheet, TextInput, TouchableOpacity, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { LocalizedText as Text, useLanguage } from '../../context/LanguageContext';
import { useSocial } from '../../context/SocialContext';
import { useVip } from '../../context/VipContext';
import { SocialError, updateMyProfile } from '../../lib/social';
import { isValidUsername, normalizeUsername } from '../../lib/auth';
import { C } from './theme';

const BIO_MAX = 150;

export const ProfileEditForm: React.FC<{ onDone: () => void }> = ({ onDone }) => {
    const { language } = useLanguage();
    const en = language === 'en';
    const { account, setAccount } = useVip();
    const { toast } = useSocial();
    const [username, setUsername] = useState(account?.username ?? '');
    const [bio, setBio] = useState(account?.bio ?? '');
    const [saving, setSaving] = useState(false);
    const [formError, setFormError] = useState<string | null>(null);

    if (!account) return null;

    const saveProfile = async () => {
        setFormError(null);
        if (!isValidUsername(username)) {
            setFormError(en
                ? 'Username: 3 to 30 characters, lowercase letters, numbers, dots or underscores.'
                : 'Nom d’utilisateur : 3 à 30 caractères, lettres minuscules, chiffres, points ou tirets bas.');
            return;
        }
        setSaving(true);
        try {
            setAccount(await updateMyProfile({ username, bio: bio.trim(), avatarUrl: account.avatarUrl }));
            toast(en ? 'Profile updated' : 'Profil mis à jour');
            onDone();
        } catch (saveError: unknown) {
            console.error('Unable to update the profile.', saveError);
            setFormError(saveError instanceof SocialError && saveError.code === '23505'
                ? en ? 'This username is already taken.' : 'Ce nom d’utilisateur est déjà pris.'
                : en ? 'The profile could not be saved.' : 'Le profil n’a pas pu être enregistré.');
        } finally {
            setSaving(false);
        }
    };

    return (
        <View style={styles.form}>
            <Text style={styles.label}>{en ? 'Username' : 'Nom d’utilisateur'}</Text>
            <TextInput
                style={styles.input}
                value={username}
                onChangeText={(text) => setUsername(normalizeUsername(text))}
                autoCapitalize="none"
                autoCorrect={false}
                maxLength={30}
                placeholderTextColor={C.faint}
            />
            <Text style={styles.label}>Bio</Text>
            <TextInput
                style={[styles.input, styles.textArea]}
                value={bio}
                onChangeText={(text) => setBio(text.slice(0, BIO_MAX))}
                multiline
                maxLength={BIO_MAX}
                placeholder={en ? 'A few words about you' : 'Quelques mots sur vous'}
                placeholderTextColor={C.faint}
            />
            <Text style={styles.counter}>{bio.length}/{BIO_MAX}</Text>
            {formError && <Text style={styles.error}>{formError}</Text>}
            <TouchableOpacity onPress={() => { void saveProfile(); }} disabled={saving}>
                <LinearGradient colors={[C.accent, C.accentDeep]} style={styles.saveButton}>
                    {saving ? <ActivityIndicator color={C.onAccent} /> : <Text style={styles.saveText}>{en ? 'Save' : 'Enregistrer'}</Text>}
                </LinearGradient>
            </TouchableOpacity>
        </View>
    );
};

const styles = StyleSheet.create({
    form: { gap: 6 },
    label: { color: C.muted, fontSize: 13, fontWeight: '600', marginTop: 4 },
    input: {
        color: C.text, fontSize: 16, fontFamily: 'Montserrat_400Regular', borderWidth: 1, borderColor: C.border,
        borderRadius: 10, paddingHorizontal: 12, paddingVertical: 11, backgroundColor: C.bg,
    },
    textArea: { minHeight: 80, textAlignVertical: 'top' },
    counter: { color: C.faint, fontSize: 12, textAlign: 'right' },
    error: { color: C.danger, fontSize: 13 },
    saveButton: { alignItems: 'center', justifyContent: 'center', height: 44, borderRadius: 10, marginTop: 6 },
    saveText: { color: C.onAccent, fontSize: 15, fontWeight: '800' },
});
