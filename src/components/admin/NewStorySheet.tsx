import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Image, Platform, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import type { AdminApi, Audience, MediaType } from '../../lib/adminSocial';
import {
    MAX_PHOTO_SOURCE_SIZE,
    MAX_STORY_VIDEO_SECONDS,
    MAX_VIDEO_SIZE,
    errorText,
    preparePhoto,
    videoDuration,
} from '../../lib/adminSocial';
import { pickFile } from './pickFile';
import { AudiencePicker, Button, Sheet, Translate, colors, styles as ui } from './ui';

interface Props {
    visible: boolean;
    api: AdminApi;
    t: Translate;
    onClose: () => void;
    onPublished: () => void;
}

/** "Nouvelle story": photo or short video → audience → Publish. Visible 24 h. */
export const NewStorySheet: React.FC<Props> = ({ visible, api, t, onClose, onPublished }) => {
    const [file, setFile] = useState<{ file: File; mediaType: MediaType } | null>(null);
    const [previewUrl, setPreviewUrl] = useState<string | null>(null);
    const [visibility, setVisibility] = useState<Audience>('public');
    const [preparing, setPreparing] = useState(false);
    const [percent, setPercent] = useState<number | null>(null);
    const [error, setError] = useState<string | null>(null);
    const request = useRef(0);
    const busy = percent !== null;

    useEffect(() => {
        if (!visible) return;
        request.current += 1;
        setFile(null);
        setVisibility('public');
        setPreparing(false);
        setPercent(null);
        setError(null);
    }, [visible]);

    useEffect(() => {
        if (!file || Platform.OS !== 'web') { setPreviewUrl(null); return; }
        const url = URL.createObjectURL(file.file);
        setPreviewUrl(url);
        return () => URL.revokeObjectURL(url);
    }, [file]);

    const choose = async () => {
        if (Platform.OS !== 'web') {
            setError(t('La publication se fait depuis le site web.', 'Posting is available on the website.'));
            return;
        }
        const picked = await pickFile('image/jpeg,image/png,image/webp,video/mp4,video/webm,video/quicktime');
        if (!picked) return;
        const current = ++request.current;
        const isVideo = picked.type.startsWith('video/');
        setError(null);
        setFile(null);
        setPreparing(true);
        try {
            if (isVideo) {
                if (picked.size === 0 || picked.size > MAX_VIDEO_SIZE) throw new Error(t('La vidéo doit faire moins de 100 Mo.', 'The video must be under 100 MB.'));
                const seconds = await videoDuration(picked);
                if (seconds !== null && seconds > MAX_STORY_VIDEO_SECONDS + 1) {
                    throw new Error(t('Une vidéo de story dure 60 secondes maximum.', 'A story video lasts 60 seconds at most.'));
                }
                if (request.current === current) setFile({ file: picked, mediaType: 'video' });
            } else {
                if (!picked.type.startsWith('image/') || picked.size === 0 || picked.size > MAX_PHOTO_SOURCE_SIZE) {
                    throw new Error(t('Choisis une image JPEG, PNG ou WebP de moins de 30 Mo.', 'Choose a JPEG, PNG or WebP picture under 30 MB.'));
                }
                const prepared = await preparePhoto(picked);
                if (request.current === current) setFile({ file: prepared, mediaType: 'photo' });
            }
        } catch (pickError: unknown) {
            if (request.current === current) setError(errorText(pickError));
        } finally {
            if (request.current === current) setPreparing(false);
        }
    };

    const publish = async () => {
        if (!file) return;
        setError(null);
        setPercent(0);
        try {
            await api.createStory({
                file: file.file,
                mediaType: file.mediaType,
                visibility,
                onProgress: (sent, total) => setPercent(Math.min(100, Math.floor((sent / Math.max(1, total)) * 100))),
            });
            setPercent(null);
            onPublished();
        } catch (publishError: unknown) {
            setError(errorText(publishError));
            setPercent(null);
        }
    };

    return (
        <Sheet visible={visible} onClose={() => { if (!busy) onClose(); }} title={t('Nouvelle story', 'New story')} closeLabel={t('Fermer', 'Close')}>
            <Text style={ui.muted}>{t('Une story disparaît après 24 heures.', 'A story disappears after 24 hours.')}</Text>
            {previewUrl && file ? (
                <View style={styles.preview}>
                    {file.mediaType === 'video'
                        ? React.createElement('video', {
                            src: previewUrl,
                            controls: true,
                            playsInline: true,
                            preload: 'metadata',
                            style: { width: '100%', height: '100%', objectFit: 'contain' },
                        })
                        : <Image source={{ uri: previewUrl }} style={StyleSheet.absoluteFill} resizeMode="contain" />}
                </View>
            ) : (
                <TouchableOpacity style={styles.picker} onPress={() => { void choose(); }} disabled={preparing} accessibilityRole="button">
                    {preparing ? <ActivityIndicator color={colors.gold} /> : <Feather name="plus-circle" size={34} color={colors.gold} />}
                    <Text style={styles.pickerTitle}>{t('Photo ou vidéo courte', 'Photo or short video')}</Text>
                    <Text style={ui.muted}>{t('Vidéo : 60 secondes maximum', 'Video: 60 seconds max')}</Text>
                </TouchableOpacity>
            )}
            {file && <Button label={t('Changer', 'Change')} icon="refresh-cw" onPress={() => { void choose(); }} disabled={busy} />}
            <AudiencePicker value={visibility} onChange={setVisibility} t={t} />
            {error && <Text accessibilityRole="alert" style={ui.error}>{error}</Text>}
            {busy && <Text style={ui.muted}>{t('Envoi', 'Uploading')} · {percent} %</Text>}
            <Button
                label={busy ? t('Publication…', 'Publishing…') : t('Publier', 'Publish')}
                icon="send"
                kind="primary"
                onPress={() => { void publish(); }}
                disabled={busy || !file}
            />
        </Sheet>
    );
};

const styles = StyleSheet.create({
    picker: {
        minHeight: 180,
        alignItems: 'center',
        justifyContent: 'center',
        gap: 10,
        padding: 20,
        borderWidth: 1,
        borderStyle: 'dashed',
        borderColor: 'rgba(251, 191, 36, 0.5)',
        borderRadius: 16,
        backgroundColor: 'rgba(251, 191, 36, 0.05)',
    },
    pickerTitle: {
        color: colors.text,
        fontSize: 15,
        fontWeight: '800',
    },
    preview: {
        width: '100%',
        height: 320,
        overflow: 'hidden',
        borderRadius: 14,
        backgroundColor: '#000000',
    },
});
