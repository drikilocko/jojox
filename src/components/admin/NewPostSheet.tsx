import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Image, Platform, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import type { AdminApi, Audience, MediaType } from '../../lib/adminSocial';
import {
    MAX_PHOTO_SOURCE_SIZE,
    MAX_VIDEO_SIZE,
    createBlurredImageCover,
    createBlurredVideoCover,
    errorText,
    preparePhoto,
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

const FRAMES = [0, 0.25, 0.5, 0.75];
const mb = (bytes: number) => (bytes / (1024 * 1024)).toFixed(1);

/**
 * "Nouvelle publication": photo or video first.
 * Video: video → cover → caption and audience → Share.
 * Photo: picture → caption and audience → Share (its blurred teaser is made automatically).
 */
export const NewPostSheet: React.FC<Props> = ({ visible, api, t, onClose, onPublished }) => {
    const [step, setStep] = useState(1);
    const [kind, setKind] = useState<MediaType | null>(null);
    const [photo, setPhoto] = useState<File | null>(null);
    const [photoUrl, setPhotoUrl] = useState<string | null>(null);
    const [preparing, setPreparing] = useState(false);
    const [video, setVideo] = useState<File | null>(null);
    const [videoUrl, setVideoUrl] = useState<string | null>(null);
    const [cover, setCover] = useState<File | null>(null);
    const [coverUrl, setCoverUrl] = useState<string | null>(null);
    const [frame, setFrame] = useState(0);
    const [makingCover, setMakingCover] = useState(false);
    const [title, setTitle] = useState('');
    const [caption, setCaption] = useState('');
    const [visibility, setVisibility] = useState<Audience>('members');
    const [progress, setProgress] = useState<{ sent: number; total: number } | null>(null);
    const [error, setError] = useState<string | null>(null);
    const coverRequest = useRef(0);
    const busy = progress !== null;

    useEffect(() => {
        if (!visible) return;
        coverRequest.current += 1;
        setStep(1);
        setKind(null);
        setPhoto(null);
        setPreparing(false);
        setMakingCover(false);
        setVideo(null);
        setCover(null);
        setFrame(0);
        setTitle('');
        setCaption('');
        setVisibility('members');
        setProgress(null);
        setError(null);
    }, [visible]);

    useEffect(() => {
        if (!video || Platform.OS !== 'web') { setVideoUrl(null); return; }
        const url = URL.createObjectURL(video);
        setVideoUrl(url);
        return () => URL.revokeObjectURL(url);
    }, [video]);

    useEffect(() => {
        if (!cover || Platform.OS !== 'web') { setCoverUrl(null); return; }
        const url = URL.createObjectURL(cover);
        setCoverUrl(url);
        return () => URL.revokeObjectURL(url);
    }, [cover]);

    useEffect(() => {
        if (!photo || Platform.OS !== 'web') { setPhotoUrl(null); return; }
        const url = URL.createObjectURL(photo);
        setPhotoUrl(url);
        return () => URL.revokeObjectURL(url);
    }, [photo]);

    const makeCover = (task: Promise<File>) => {
        const request = ++coverRequest.current;
        setMakingCover(true);
        setError(null);
        task
            .then((file) => { if (coverRequest.current === request) setCover(file); })
            .catch((coverError: unknown) => { if (coverRequest.current === request) setError(errorText(coverError)); })
            .finally(() => { if (coverRequest.current === request) setMakingCover(false); });
    };

    const chooseVideo = async () => {
        if (Platform.OS !== 'web') {
            setError(t('La publication se fait depuis le site web.', 'Posting is available on the website.'));
            return;
        }
        const file = await pickFile('video/mp4,video/webm,video/quicktime');
        if (!file) return;
        if (!file.type.startsWith('video/')) { setError(t('Choisis une vidéo MP4, WebM ou QuickTime.', 'Choose an MP4, WebM or QuickTime video.')); return; }
        if (file.size === 0) { setError(t('Le fichier vidéo est vide.', 'The video file is empty.')); return; }
        if (file.size > MAX_VIDEO_SIZE) { setError(t('La vidéo dépasse la limite de 100 Mo.', 'The video is over the 100 MB limit.')); return; }
        setVideo(file);
        setCover(null);
        setFrame(0);
        makeCover(createBlurredVideoCover(file, 0));
    };

    const chooseFrame = (ratio: number) => {
        if (!video) return;
        setFrame(ratio);
        makeCover(createBlurredVideoCover(video, ratio));
    };

    const chooseImage = async () => {
        const file = await pickFile('image/jpeg,image/png,image/webp');
        if (!file) return;
        setFrame(-1);
        makeCover(createBlurredImageCover(file));
    };

    const choosePhoto = async () => {
        if (Platform.OS !== 'web') {
            setError(t('La publication se fait depuis le site web.', 'Posting is available on the website.'));
            return;
        }
        const file = await pickFile('image/jpeg,image/png,image/webp');
        if (!file) return;
        if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) { setError(t('Choisis une image JPEG, PNG ou WebP.', 'Choose a JPEG, PNG or WebP picture.')); return; }
        if (file.size === 0 || file.size > MAX_PHOTO_SOURCE_SIZE) { setError(t('La photo doit faire moins de 30 Mo.', 'The photo must be under 30 MB.')); return; }
        const request = ++coverRequest.current;
        setPreparing(true);
        setError(null);
        setPhoto(null);
        setCover(null);
        try {
            const prepared = await preparePhoto(file);
            // Without the teaser, visitors without access see a plain locked card.
            const teaser = await createBlurredImageCover(prepared).catch(() => null);
            if (coverRequest.current !== request) return;
            setPhoto(prepared);
            setCover(teaser);
        } catch (photoError: unknown) {
            if (coverRequest.current === request) setError(errorText(photoError));
        } finally {
            if (coverRequest.current === request) setPreparing(false);
        }
    };

    const chooseKind = (next: MediaType) => {
        setError(null);
        setKind(next);
        setStep(1);
        if (next === 'photo') void choosePhoto();
        else void chooseVideo();
    };

    const media = kind === 'photo' ? photo : video;
    const stages: Array<'media' | 'cover' | 'details'> = kind === 'photo' ? ['media', 'details'] : ['media', 'cover', 'details'];
    const stage = stages[step - 1];

    const share = async () => {
        if (!kind || !media || (kind === 'video' && !cover)) return;
        const fallback = kind === 'photo' ? t('Nouvelle photo', 'New photo') : t('Nouvelle vidéo', 'New video');
        const finalTitle = (title.trim() || caption.trim().split('\n')[0] || fallback).slice(0, 120);
        setError(null);
        setProgress({ sent: 0, total: media.size + (cover?.size ?? 0) });
        try {
            await api.createPost({
                mediaType: kind,
                media,
                cover,
                title: finalTitle,
                caption: caption.trim(),
                visibility,
                onProgress: (sent, total) => setProgress({ sent, total }),
            });
            setProgress(null);
            onPublished();
        } catch (shareError: unknown) {
            setError(errorText(shareError));
            setProgress(null);
        }
    };

    const next = () => {
        setError(null);
        if (stage === 'media' && !media) {
            setError(kind === 'photo' ? t('Choisis d’abord une photo.', 'Choose a photo first.') : t('Choisis d’abord une vidéo.', 'Choose a video first.'));
            return;
        }
        if (stage === 'cover' && (!cover || makingCover)) { setError(t('Attends la préparation de la couverture.', 'Wait for the cover to be ready.')); return; }
        setStep(step + 1);
    };

    const stageTitle = { media: kind === 'photo' ? 'Photo' : t('Vidéo', 'Video'), cover: t('Couverture', 'Cover'), details: t('Détails', 'Details') };
    const percent = progress ? Math.min(100, Math.floor((progress.sent / Math.max(1, progress.total)) * 100)) : 0;

    return (
        <Sheet visible={visible} onClose={() => { if (!busy) onClose(); }} title={t('Nouvelle publication', 'New post')} closeLabel={t('Fermer', 'Close')}>
            {!kind && (
                <View style={styles.kinds}>
                    {([['photo', 'image', 'Photo'], ['video', 'film', t('Vidéo', 'Video')]] as const).map(([value, icon, label]) => (
                        <TouchableOpacity key={value} style={[styles.picker, styles.kind]} onPress={() => chooseKind(value)} accessibilityRole="button">
                            <Feather name={icon} size={34} color={colors.gold} />
                            <Text style={styles.pickerTitle}>{label}</Text>
                        </TouchableOpacity>
                    ))}
                </View>
            )}

            {kind && <View style={styles.steps}>
                {stages.map((item, index) => (
                    <View key={item} style={styles.stepItem}>
                        <View style={[styles.stepBar, index < step && styles.stepBarActive]} />
                        <Text style={[styles.stepText, index + 1 === step && { color: colors.text }]}>{stageTitle[item]}</Text>
                    </View>
                ))}
            </View>}

            {kind === 'photo' && stage === 'media' && (
                <View style={{ gap: 10 }}>
                    {photoUrl ? (
                        <View style={styles.preview}>
                            <Image source={{ uri: photoUrl }} style={StyleSheet.absoluteFill} resizeMode="contain" />
                        </View>
                    ) : (
                        <TouchableOpacity style={styles.picker} onPress={() => { void choosePhoto(); }} disabled={preparing} accessibilityRole="button">
                            {preparing ? <ActivityIndicator color={colors.gold} /> : <Feather name="image" size={34} color={colors.gold} />}
                            <Text style={styles.pickerTitle}>{t('Sélectionner une photo', 'Select a photo')}</Text>
                            <Text style={ui.muted}>JPEG, PNG {t('ou', 'or')} WebP</Text>
                        </TouchableOpacity>
                    )}
                    {photo && (
                        <View style={ui.row}>
                            <Text style={[ui.muted, { flex: 1 }]}>{mb(photo.size)} {t('Mo', 'MB')}</Text>
                            <Button label={t('Changer', 'Change')} icon="refresh-cw" onPress={() => { void choosePhoto(); }} />
                        </View>
                    )}
                </View>
            )}

            {kind === 'video' && stage === 'media' && (
                <View style={{ gap: 10 }}>
                    {videoUrl ? (
                        <View style={styles.preview}>
                            {React.createElement('video', {
                                src: videoUrl,
                                controls: true,
                                muted: true,
                                playsInline: true,
                                preload: 'metadata',
                                style: { width: '100%', height: '100%', objectFit: 'contain', backgroundColor: '#000000' },
                            })}
                        </View>
                    ) : (
                        <TouchableOpacity style={styles.picker} onPress={() => { void chooseVideo(); }} accessibilityRole="button">
                            <Feather name="film" size={34} color={colors.gold} />
                            <Text style={styles.pickerTitle}>{t('Sélectionner une vidéo', 'Select a video')}</Text>
                            <Text style={ui.muted}>{t('MP4, WebM ou QuickTime · 100 Mo maximum', 'MP4, WebM or QuickTime · 100 MB max')}</Text>
                        </TouchableOpacity>
                    )}
                    {video && (
                        <View style={ui.row}>
                            <Text style={[ui.muted, { flex: 1 }]} numberOfLines={1}>{video.name} · {mb(video.size)} {t('Mo', 'MB')}</Text>
                            <Button label={t('Changer', 'Change')} icon="refresh-cw" onPress={() => { void chooseVideo(); }} />
                        </View>
                    )}
                </View>
            )}

            {stage === 'cover' && (
                <View style={{ gap: 12 }}>
                    <Text style={ui.muted}>
                        {t('La couverture est floutée : elle s’affiche aux visiteurs qui n’ont pas accès à la vidéo.', 'The cover is blurred: it is shown to visitors who cannot watch the video.')}
                    </Text>
                    <View style={styles.coverRow}>
                        <View style={styles.coverFrame}>
                            {coverUrl && !makingCover
                                ? <Image source={{ uri: coverUrl }} style={StyleSheet.absoluteFill} resizeMode="cover" />
                                : <ActivityIndicator color={colors.gold} />}
                        </View>
                        <View style={{ flex: 1, gap: 8 }}>
                            <Text style={ui.label}>{t('Image de la vidéo', 'Video frame')}</Text>
                            <View style={styles.frames}>
                                {FRAMES.map((ratio) => (
                                    <TouchableOpacity
                                        key={ratio}
                                        style={[styles.frame, frame === ratio && styles.frameActive]}
                                        onPress={() => chooseFrame(ratio)}
                                        disabled={makingCover}
                                    >
                                        <Text style={[styles.frameText, frame === ratio && { color: colors.onGold }]}>{Math.round(ratio * 100)} %</Text>
                                    </TouchableOpacity>
                                ))}
                            </View>
                            <Button label={t('Choisir une image', 'Choose a picture')} icon="image" onPress={() => { void chooseImage(); }} disabled={makingCover} />
                        </View>
                    </View>
                </View>
            )}

            {stage === 'details' && (
                <View style={{ gap: 10 }}>
                    <View style={ui.row}>
                        <View style={styles.thumb}>
                            {(photoUrl ?? coverUrl) && <Image source={{ uri: (photoUrl ?? coverUrl) as string }} style={StyleSheet.absoluteFill} resizeMode="cover" />}
                        </View>
                        <TextInput
                            style={[ui.input, styles.caption]}
                            value={caption}
                            onChangeText={setCaption}
                            maxLength={2200}
                            multiline
                            textAlignVertical="top"
                            placeholder={t('Écris une légende…', 'Write a caption…')}
                            placeholderTextColor={colors.faint}
                        />
                    </View>
                    <Text style={ui.label}>{t('Titre (facultatif)', 'Title (optional)')}</Text>
                    <TextInput
                        style={ui.input}
                        value={title}
                        onChangeText={setTitle}
                        maxLength={120}
                        placeholder={t('Par défaut : la première ligne de la légende', 'Default: first line of the caption')}
                        placeholderTextColor={colors.faint}
                    />
                    <AudiencePicker value={visibility} onChange={setVisibility} t={t} />
                </View>
            )}

            {error && <Text accessibilityRole="alert" style={ui.error}>{error}</Text>}
            {progress && (
                <View style={{ gap: 6 }}>
                    <Text style={ui.muted}>
                        {percent >= 100 ? t('Enregistrement…', 'Saving…') : `${t('Envoi', 'Uploading')} · ${percent} % · ${mb(progress.sent)} / ${mb(progress.total)} ${t('Mo', 'MB')}`}
                    </Text>
                    <View style={styles.track}><View style={[styles.fill, { width: `${percent}%` }]} /></View>
                </View>
            )}

            {kind && <View style={styles.actions}>
                <Button
                    label={t('Retour', 'Back')}
                    icon="arrow-left"
                    onPress={() => {
                        setError(null);
                        if (step > 1) { setStep(step - 1); return; }
                        coverRequest.current += 1;
                        setKind(null);
                        setPhoto(null);
                        setVideo(null);
                        setCover(null);
                        setPreparing(false);
                        setMakingCover(false);
                    }}
                    disabled={busy}
                />
                <View style={{ flex: 1 }} />
                {stage !== 'details'
                    ? <Button label={t('Suivant', 'Next')} icon="arrow-right" kind="primary" onPress={next} disabled={busy || makingCover || preparing} />
                    : <Button label={busy ? t('Partage…', 'Sharing…') : t('Partager', 'Share')} icon="send" kind="primary" onPress={() => { void share(); }} disabled={busy} />}
            </View>}
        </Sheet>
    );
};

const styles = StyleSheet.create({
    steps: {
        flexDirection: 'row',
        gap: 8,
    },
    stepItem: {
        flex: 1,
        gap: 5,
    },
    stepBar: {
        height: 3,
        borderRadius: 2,
        backgroundColor: colors.track,
    },
    stepBarActive: {
        backgroundColor: colors.gold,
    },
    stepText: {
        color: colors.muted,
        fontSize: 12,
        fontWeight: '700',
    },
    kinds: {
        flexDirection: 'row',
        gap: 12,
    },
    kind: {
        flex: 1,
        minHeight: 140,
    },
    picker: {
        minHeight: 240,
        alignItems: 'center',
        justifyContent: 'center',
        gap: 10,
        padding: 20,
        borderWidth: 1,
        borderStyle: 'dashed',
        borderColor: colors.goldLine,
        borderRadius: 16,
        backgroundColor: colors.goldFaint,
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
    coverRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 14,
    },
    coverFrame: {
        width: 150,
        aspectRatio: 3 / 4,
        overflow: 'hidden',
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: 12,
        backgroundColor: colors.surface2,
    },
    frames: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 6,
    },
    frame: {
        paddingHorizontal: 10,
        paddingVertical: 7,
        borderRadius: 8,
        borderWidth: 1,
        borderColor: colors.inputBorder,
    },
    frameActive: {
        backgroundColor: colors.gold,
        borderColor: colors.gold,
    },
    frameText: {
        color: colors.soft,
        fontSize: 12,
        fontWeight: '800',
    },
    thumb: {
        width: 64,
        aspectRatio: 3 / 4,
        overflow: 'hidden',
        alignSelf: 'flex-start',
        borderRadius: 8,
        backgroundColor: colors.surface2,
    },
    caption: {
        flex: 1,
        minHeight: 96,
    },
    track: {
        height: 8,
        overflow: 'hidden',
        borderRadius: 999,
        backgroundColor: colors.track,
    },
    fill: {
        height: '100%',
        borderRadius: 999,
        backgroundColor: colors.gold,
    },
    actions: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
    },
});
