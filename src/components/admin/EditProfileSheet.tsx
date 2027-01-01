import React, { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import type { AdminAccount, AdminApi } from '../../lib/adminSocial';
import { errorCode, errorText, prepareAvatar } from '../../lib/adminSocial';
import { pickFile } from './pickFile';
import { Avatar, Button, Sheet, Translate, colors, styles as ui } from './ui';

interface Props {
    visible: boolean;
    api: AdminApi;
    account: AdminAccount | null;
    t: Translate;
    onClose: () => void;
    onSaved: (account: AdminAccount) => void;
}

const USERNAME = /^[a-z0-9._]{3,30}$/;

/** Photo, username and bio of the page (update_my_profile). */
export const EditProfileSheet: React.FC<Props> = ({ visible, api, account, t, onClose, onSaved }) => {
    const [username, setUsername] = useState('');
    const [bio, setBio] = useState('');
    const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
    const [uploading, setUploading] = useState(false);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        if (!visible) return;
        setUsername(account?.username ?? '');
        setBio(account?.bio ?? '');
        setAvatarUrl(account?.avatarUrl ?? null);
        setError(null);
    }, [visible, account]);

    const changePhoto = async () => {
        const file = await pickFile('image/jpeg,image/png,image/webp');
        if (!file) return;
        setUploading(true);
        setError(null);
        try {
            const prepared = await prepareAvatar(file);
            setAvatarUrl(await api.uploadAvatar(prepared));
        } catch (uploadError: unknown) {
            setError(errorText(uploadError));
        } finally {
            setUploading(false);
        }
    };

    const save = async () => {
        const clean = username.trim().toLowerCase();
        if (!USERNAME.test(clean)) {
            setError(t('Nom d’utilisateur : 3 à 30 caractères (lettres minuscules, chiffres, points, tirets bas).', 'Username: 3 to 30 characters (lowercase letters, digits, dots, underscores).'));
            return;
        }
        setSaving(true);
        setError(null);
        try {
            const saved = await api.updateProfile(
                clean === account?.username ? null : clean,
                bio.trim(),
                avatarUrl === (account?.avatarUrl ?? null) ? null : avatarUrl ?? '',
            );
            onSaved(saved);
            onClose();
        } catch (saveError: unknown) {
            setError(errorCode(saveError) === '23505'
                ? t('Ce nom d’utilisateur est déjà pris.', 'This username is already taken.')
                : errorText(saveError));
        } finally {
            setSaving(false);
        }
    };

    return (
        <Sheet visible={visible} onClose={onClose} title={t('Modifier le profil', 'Edit profile')} closeLabel={t('Fermer', 'Close')}>
            <View style={styles.photoRow}>
                <Avatar uri={avatarUrl} name={username || 'jojo'} size={76} ring />
                <View style={{ flex: 1, gap: 6 }}>
                    <Text style={styles.name}>{username || 'jojo'}</Text>
                    <View style={ui.row}>
                        <TouchableOpacity onPress={() => { void changePhoto(); }} disabled={uploading}>
                            {uploading
                                ? <ActivityIndicator color={colors.gold} />
                                : <Text style={styles.link}>{t('Changer la photo', 'Change photo')}</Text>}
                        </TouchableOpacity>
                        {avatarUrl && !uploading && (
                            <TouchableOpacity onPress={() => setAvatarUrl(null)}>
                                <Text style={[styles.link, { color: colors.danger }]}>{t('Retirer', 'Remove')}</Text>
                            </TouchableOpacity>
                        )}
                    </View>
                </View>
            </View>

            <Text style={ui.label}>{t('Nom d’utilisateur', 'Username')}</Text>
            <TextInput
                style={ui.input}
                value={username}
                onChangeText={(value) => setUsername(value.toLowerCase().replace(/\s/g, ''))}
                autoCapitalize="none"
                autoCorrect={false}
                maxLength={30}
                placeholderTextColor={colors.faint}
            />
            <Text style={ui.label}>{t('Bio', 'Bio')}</Text>
            <TextInput
                style={[ui.input, { minHeight: 90 }]}
                value={bio}
                onChangeText={setBio}
                multiline
                maxLength={150}
                textAlignVertical="top"
                placeholder={t('Présente-toi en quelques mots', 'Introduce yourself in a few words')}
                placeholderTextColor={colors.faint}
            />
            <Text style={[ui.muted, { alignSelf: 'flex-end' }]}>{bio.length} / 150</Text>

            {error && <Text accessibilityRole="alert" style={ui.error}>{error}</Text>}
            <View style={ui.row}>
                <Button label={t('Annuler', 'Cancel')} onPress={onClose} grow />
                <Button label={saving ? t('Enregistrement…', 'Saving…') : t('Enregistrer', 'Save')} icon="check" kind="primary" onPress={() => { void save(); }} disabled={saving || uploading} grow />
            </View>
        </Sheet>
    );
};

const styles = StyleSheet.create({
    photoRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 16,
        padding: 12,
        borderRadius: 14,
        backgroundColor: colors.surface2,
    },
    name: {
        color: colors.text,
        fontSize: 16,
        fontWeight: '800',
    },
    link: {
        color: colors.gold,
        fontSize: 14,
        fontWeight: '800',
    },
});
