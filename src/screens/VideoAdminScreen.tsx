import React, { useEffect, useRef, useState } from 'react';
import {
    ActivityIndicator,
    ImageBackground,
    Modal,
    Platform,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    View,
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useVip } from '../context/VipContext';
import { useLanguage } from '../context/LanguageContext';
import { AdminDashboard } from '../components/AdminDashboard';
import { supabase, supabasePublishableKey, supabaseUrl } from '../lib/supabase';

type VideoVisibility = 'public' | 'members' | 'premium';

interface AdminVideo {
    id: string;
    title: string;
    description: string;
    objectPath: string;
    coverPath: string | null;
    coverUrl: string | null;
    videoUrl: string | null;
    visibility: VideoVisibility;
    createdAt: string;
}

interface UploadProgress {
    transferredBytes: number;
    totalBytes: number;
}

const ADMIN_EMAIL = 'jojo@gmail.com';
const MAX_VIDEO_SIZE = 100 * 1024 * 1024;

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function errorText(error: unknown): string {
    if (error instanceof Error) return error.message;
    if (isRecord(error) && typeof error.message === 'string') return error.message;
    return 'Une erreur inattendue est survenue.';
}

function formatMegabytes(bytes: number): string {
    return (bytes / (1024 * 1024)).toFixed(2);
}

async function fetchAdminVideos(): Promise<AdminVideo[]> {
    const { data, error } = await supabase
        .from('vip_videos')
        .select('id,title,description,object_path,cover_path,visibility,created_at')
        .order('created_at', { ascending: false });
    if (error) throw error;
    if (!Array.isArray(data)) throw new Error('Réponse vidéo invalide.');

    const videos = data.map((row): AdminVideo => {
        if (
            !isRecord(row)
            || typeof row.id !== 'string'
            || typeof row.title !== 'string'
            || typeof row.description !== 'string'
            || typeof row.object_path !== 'string'
            || (row.cover_path !== null && typeof row.cover_path !== 'string')
            || (row.visibility !== 'public' && row.visibility !== 'members' && row.visibility !== 'premium')
            || typeof row.created_at !== 'string'
        ) {
            throw new Error('Une vidéo contient des informations invalides.');
        }
        return {
            id: row.id,
            title: row.title,
            description: row.description,
            objectPath: row.object_path,
            coverPath: row.cover_path,
            coverUrl: null,
            videoUrl: null,
            visibility: row.visibility,
            createdAt: row.created_at,
        };
    });

    return Promise.all(videos.map(async (video) => {
        const [videoResult, coverResult] = await Promise.all([
            supabase.storage.from('vip-videos').createSignedUrl(video.objectPath, 60 * 60),
            video.coverPath
                ? supabase.storage.from('vip-videos').createSignedUrl(video.coverPath, 60 * 60)
                : Promise.resolve({ data: null, error: null }),
        ]);
        if (videoResult.error) throw videoResult.error;
        if (coverResult.error) throw coverResult.error;
        return {
            ...video,
            videoUrl: videoResult.data.signedUrl,
            coverUrl: coverResult.data?.signedUrl ?? null,
        };
    }));
}

function createBlurredVideoCover(source: File): Promise<File> {
    return new Promise((resolve, reject) => {
        const video = document.createElement('video');
        const sourceUrl = URL.createObjectURL(source);
        let settled = false;
        const timeout = window.setTimeout(() => {
            fail('Impossible de créer l’aperçu de cette vidéo.');
        }, 30000);

        const cleanup = () => {
            window.clearTimeout(timeout);
            video.onloadeddata = null;
            video.onerror = null;
            video.removeAttribute('src');
            video.load();
            URL.revokeObjectURL(sourceUrl);
        };

        const fail = (message: string) => {
            if (settled) return;
            settled = true;
            cleanup();
            reject(new Error(message));
        };

        video.onloadeddata = () => {
            try {
                if (!video.videoWidth || !video.videoHeight) {
                    fail('La vidéo ne contient aucune image exploitable pour sa couverture.');
                    return;
                }

                const scale = Math.min(1, 720 / Math.max(video.videoWidth, video.videoHeight));
                const canvas = document.createElement('canvas');
                canvas.width = Math.max(1, Math.round(video.videoWidth * scale));
                canvas.height = Math.max(1, Math.round(video.videoHeight * scale));
                const context = canvas.getContext('2d');
                if (!context) {
                    fail('Le navigateur ne peut pas préparer la couverture vidéo.');
                    return;
                }

                context.fillStyle = '#0b1220';
                context.fillRect(0, 0, canvas.width, canvas.height);
                context.filter = 'blur(12px)';
                if (context.filter !== 'blur(12px)') {
                    fail('Ce navigateur ne prend pas en charge la création de couvertures floutées.');
                    return;
                }
                context.drawImage(video, 0, 0, canvas.width, canvas.height);
                context.filter = 'none';
                const finish = (blob: Blob | null) => {
                    if (!blob) {
                        fail('Impossible de créer la couverture floutée.');
                        return;
                    }

                    if (settled) return;
                    settled = true;
                    cleanup();
                    const webp = blob.type === 'image/webp';
                    resolve(new File([blob], webp ? 'cover.webp' : 'cover.jpg', { type: webp ? 'image/webp' : 'image/jpeg' }));
                };
                // WebP is about 30 % lighter than JPEG at the same quality; browsers that
                // cannot encode WebP return another format, so those fall back to JPEG.
                canvas.toBlob((blob) => {
                    if (blob && blob.type === 'image/webp') {
                        finish(blob);
                    } else {
                        canvas.toBlob(finish, 'image/jpeg', 0.82);
                    }
                }, 'image/webp', 0.8);
            } catch (error: unknown) {
                fail(errorText(error));
            }
        };
        video.onerror = () => fail('Le navigateur ne peut pas lire cette vidéo pour créer sa couverture.');
        video.preload = 'auto';
        video.muted = true;
        video.playsInline = true;
        video.src = sourceUrl;
        video.load();
    });
}

async function uploadVideoWithProgress(
    file: Blob,
    objectPath: string,
    onProgress: (transferredBytes: number, totalBytes: number) => void
): Promise<void> {
    const { data, error } = await supabase.auth.getSession();
    if (error) throw error;
    if (!data.session) throw new Error('La session administrateur a expiré. Reconnecte-toi.');

    const encodedPath = objectPath.split('/').map(encodeURIComponent).join('/');
    await new Promise<void>((resolve, reject) => {
        const request = new XMLHttpRequest();
        request.open('POST', `${supabaseUrl}/storage/v1/object/vip-videos/${encodedPath}`);
        request.setRequestHeader('apikey', supabasePublishableKey);
        request.setRequestHeader('Authorization', `Bearer ${data.session.access_token}`);
        request.setRequestHeader('Content-Type', file.type);
        request.setRequestHeader('cache-control', 'max-age=3600');
        request.setRequestHeader('x-upsert', 'false');
        request.upload.onprogress = (event) => {
            onProgress(event.loaded, event.lengthComputable ? event.total : file.size);
        };
        request.onload = () => {
            if (request.status >= 200 && request.status < 300) {
                onProgress(file.size, file.size);
                resolve();
                return;
            }

            let message = `Échec de l’envoi vidéo (HTTP ${request.status}).`;
            try {
                const response: unknown = JSON.parse(request.responseText);
                if (isRecord(response) && typeof response.message === 'string') {
                    message = response.message;
                } else if (isRecord(response) && typeof response.error === 'string') {
                    message = response.error;
                }
            } catch {
                // Keep the HTTP error when the storage response is not JSON.
            }
            reject(new Error(message));
        };
        request.onerror = () => reject(new Error('Connexion interrompue pendant l’envoi de la vidéo.'));
        request.onabort = () => reject(new Error('Envoi de la vidéo annulé.'));
        request.send(file);
    });
}

export const VideoAdminScreen: React.FC = () => {
    const { navigateTo } = useVip();
    const { language, setLanguage } = useLanguage();
    const [email, setEmail] = useState(ADMIN_EMAIL);
    const [password, setPassword] = useState('');
    const [isAdmin, setIsAdmin] = useState(false);
    const [checkingSession, setCheckingSession] = useState(true);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [videos, setVideos] = useState<AdminVideo[]>([]);
    const [title, setTitle] = useState('');
    const [description, setDescription] = useState('');
    const [visibility, setVisibility] = useState<VideoVisibility>('members');
    const [selectedFile, setSelectedFile] = useState<File | null>(null);
    const [selectedCoverFile, setSelectedCoverFile] = useState<File | null>(null);
    const [videoPreviewUrl, setVideoPreviewUrl] = useState<string | null>(null);
    const [generatingCover, setGeneratingCover] = useState(false);
    const [addModalVisible, setAddModalVisible] = useState(false);
    const [addStep, setAddStep] = useState(1);
    const [editingVideo, setEditingVideo] = useState<AdminVideo | null>(null);
    const [actionVideo, setActionVideo] = useState<AdminVideo | null>(null);
    const [previewVideo, setPreviewVideo] = useState<AdminVideo | null>(null);
    const [editTitle, setEditTitle] = useState('');
    const [editDescription, setEditDescription] = useState('');
    const [editVisibility, setEditVisibility] = useState<VideoVisibility>('members');
    const [uploadProgress, setUploadProgress] = useState<UploadProgress | null>(null);
    const coverRequestId = useRef(0);
    const t = (fr: string, en: string) => language === 'en' ? en : fr;

    useEffect(() => {
        if (!selectedFile || Platform.OS !== 'web') {
            setVideoPreviewUrl(null);
            return;
        }
        const previewUrl = URL.createObjectURL(selectedFile);
        setVideoPreviewUrl(previewUrl);
        return () => URL.revokeObjectURL(previewUrl);
    }, [selectedFile]);

    useEffect(() => {
        if (Platform.OS !== 'web' || typeof document === 'undefined') return;
        const rootOverflow = document.documentElement.style.overflowX;
        const bodyOverflow = document.body.style.overflowX;
        document.documentElement.style.overflowX = 'hidden';
        document.body.style.overflowX = 'hidden';
        return () => {
            document.documentElement.style.overflowX = rootOverflow;
            document.body.style.overflowX = bodyOverflow;
        };
    }, []);

    const refreshVideos = async () => {
        const rows = await fetchAdminVideos();
        setVideos(rows);
    };

    const verifyAdmin = async (userId: string) => {
        const { data, error: profileError } = await supabase
            .from('profiles')
            .select('role')
            .eq('id', userId)
            .maybeSingle();
        if (profileError) throw profileError;
        if (!data || data.role !== 'admin') {
            await supabase.auth.signOut();
            throw new Error('Ce compte n’a pas les droits administrateur.');
        }
        setIsAdmin(true);
        await refreshVideos();
    };

    useEffect(() => {
        let mounted = true;
        supabase.auth.getSession()
            .then(async ({ data, error: sessionError }) => {
                if (sessionError) throw sessionError;
                if (data.session) await verifyAdmin(data.session.user.id);
            })
            .catch((sessionError: unknown) => {
                if (mounted) setError(errorText(sessionError));
            })
            .finally(() => {
                if (mounted) setCheckingSession(false);
            });

        return () => {
            mounted = false;
        };
    }, []);

    const handleLogin = async () => {
        setBusy(true);
        setError(null);
        try {
            const { data, error: loginError } = await supabase.auth.signInWithPassword({
                email: email.trim(),
                password,
            });
            if (loginError) throw loginError;
            if (!data.user) throw new Error('Connexion administrateur impossible.');
            await verifyAdmin(data.user.id);
        } catch (loginError: unknown) {
            setError(errorText(loginError));
        } finally {
            setBusy(false);
            setCheckingSession(false);
        }
    };

    const handleLogout = async () => {
        setBusy(true);
        setError(null);
        try {
            const { error: logoutError } = await supabase.auth.signOut();
            if (logoutError) throw logoutError;
            setIsAdmin(false);
            setVideos([]);
            setPassword('');
            navigateTo('gate');
        } catch (logoutError: unknown) {
            setError(errorText(logoutError));
        } finally {
            setBusy(false);
        }
    };

    const handlePickVideo = () => {
        if (Platform.OS !== 'web' || typeof document === 'undefined') {
            setError('L’upload vidéo est disponible depuis le site web.');
            return;
        }
        const input = document.createElement('input');
        input.type = 'file';
        input.accept = 'video/mp4,video/webm,video/quicktime';
        input.onchange = () => {
            const file = input.files?.[0];
            if (!file) return;
            if (!file.type.startsWith('video/')) {
                setError('Choisis un fichier vidéo MP4, WebM ou QuickTime.');
                return;
            }
            if (file.size === 0) {
                setError('Le fichier vidéo est vide.');
                return;
            }
            if (file.size > MAX_VIDEO_SIZE) {
                setError('La vidéo dépasse la limite de 100 Mo.');
                return;
            }
            const requestId = ++coverRequestId.current;
            setSelectedFile(file);
            setSelectedCoverFile(null);
            setGeneratingCover(true);
            setError(null);
            void createBlurredVideoCover(file)
                .then((cover) => {
                    if (coverRequestId.current === requestId) setSelectedCoverFile(cover);
                })
                .catch((coverError: unknown) => {
                    if (coverRequestId.current === requestId) setError(errorText(coverError));
                })
                .finally(() => {
                    if (coverRequestId.current === requestId) setGeneratingCover(false);
                });
        };
        input.click();
    };

    const openAddModal = () => {
        coverRequestId.current += 1;
        setTitle('');
        setDescription('');
        setVisibility('members');
        setSelectedFile(null);
        setSelectedCoverFile(null);
        setAddStep(1);
        setError(null);
        setAddModalVisible(true);
    };

    const openEditModal = (video: AdminVideo) => {
        setEditTitle(video.title);
        setEditDescription(video.description);
        setEditVisibility(video.visibility);
        setEditingVideo(video);
        setError(null);
    };

    const handleSaveEdit = async () => {
        if (!editingVideo || !editTitle.trim()) {
            setError('Saisis un titre pour cette vidéo.');
            return;
        }

        setBusy(true);
        setError(null);
        try {
            const { error: updateError } = await supabase
                .from('vip_videos')
                .update({
                    title: editTitle.trim(),
                    description: editDescription.trim(),
                    visibility: editVisibility,
                })
                .eq('id', editingVideo.id);
            if (updateError) throw updateError;
            await refreshVideos();
            setEditingVideo(null);
        } catch (updateError: unknown) {
            setError(errorText(updateError));
        } finally {
            setBusy(false);
        }
    };

    const handleUpload = async () => {
        if (!selectedFile || !selectedCoverFile || !title.trim()) {
            setError('Choisis une vidéo, attends la préparation de sa couverture et saisis un titre.');
            return;
        }

        setBusy(true);
        setError(null);
        const totalBytes = selectedFile.size + selectedCoverFile.size;
        setUploadProgress({ transferredBytes: 0, totalBytes });
        const safeName = selectedFile.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(-100) || 'video';
        const objectPath = `${Date.now()}-${Math.random().toString(36).slice(2, 10)}/${safeName}`;
        const coverPath = `${objectPath}.cover.${selectedCoverFile.type === 'image/webp' ? 'webp' : 'jpg'}`;
        const uploadedPaths: string[] = [];
        let metadataSaved = false;

        try {
            await uploadVideoWithProgress(selectedFile, objectPath, (transferredBytes) => {
                setUploadProgress({ transferredBytes, totalBytes });
            });
            uploadedPaths.push(objectPath);
            await uploadVideoWithProgress(selectedCoverFile, coverPath, (transferredBytes) => {
                setUploadProgress({
                    transferredBytes: selectedFile.size + transferredBytes,
                    totalBytes,
                });
            });
            uploadedPaths.push(coverPath);

            const { error: metadataError } = await supabase.from('vip_videos').insert({
                title: title.trim(),
                description: description.trim(),
                object_path: objectPath,
                cover_path: coverPath,
                visibility,
            });
            if (metadataError) throw metadataError;
            metadataSaved = true;

            await refreshVideos();
            setTitle('');
            setDescription('');
            setSelectedFile(null);
            setSelectedCoverFile(null);
            setVisibility('members');
            setAddModalVisible(false);
            setAddStep(1);
        } catch (uploadError: unknown) {
            let message = errorText(uploadError);
            if (!metadataSaved && uploadedPaths.length > 0) {
                const { error: cleanupError } = await supabase.storage
                    .from('vip-videos')
                    .remove(uploadedPaths);
                if (cleanupError) {
                    console.error('Unable to remove orphaned video upload files.', cleanupError);
                    message += ' Les fichiers vidéo temporaires n’ont pas pu être supprimés.';
                }
            }
            setError(message);
        } finally {
            setBusy(false);
            setUploadProgress(null);
        }
    };

    const handleDelete = async (video: AdminVideo) => {
        if (Platform.OS === 'web' && !window.confirm(`Supprimer « ${video.title} » ?`)) return;
        setBusy(true);
        setError(null);
        try {
            const { error: deleteError } = await supabase
                .from('vip_videos')
                .delete()
                .eq('id', video.id);
            if (deleteError) throw deleteError;

            const { error: storageError } = await supabase.storage
                .from('vip-videos')
                .remove([video.objectPath, ...(video.coverPath ? [video.coverPath] : [])]);
            if (storageError) {
                setError(`La vidéo a été retirée de la bibliothèque, mais son fichier n’a pas pu être supprimé : ${storageError.message}`);
            }
            await refreshVideos();
        } catch (deleteError: unknown) {
            setError(errorText(deleteError));
        } finally {
            setBusy(false);
        }
    };

    // Local demo of the dashboard with sample figures (dev builds only):
    // http://localhost:8081/admin?demo=fr or ?demo=en
    const demoLanguage = __DEV__ && typeof window !== 'undefined'
        ? new URLSearchParams(window.location.search).get('demo')
        : null;
    useEffect(() => {
        if (demoLanguage === 'fr' || demoLanguage === 'en') setLanguage(demoLanguage);
    }, [demoLanguage]);

    if (demoLanguage !== null) {
        return (
            <ScrollView contentContainerStyle={styles.page}>
                <AdminDashboard language={language} demo />
            </ScrollView>
        );
    }

    if (checkingSession) {
        return (
            <View style={styles.centered}>
                <ActivityIndicator size="large" color="#a78bfa" />
                <Text style={styles.muted}>{t('Vérification de la session admin…', 'Checking admin session…')}</Text>
            </View>
        );
    }

    if (!isAdmin) {
        return (
            <ScrollView
                horizontal={false}
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.loginPage}
            >
                <View style={styles.loginCard}>
                    <Feather name="shield" size={30} color="#a78bfa" />
                    <Text style={styles.heading}>{t('Administration vidéo', 'Video administration')}</Text>
                    <Text style={styles.muted}>{t('Connecte-toi avec le compte administrateur.', 'Sign in with the administrator account.')}</Text>
                    <Text style={styles.label}>{t('E-mail', 'Email')}</Text>
                    <TextInput
                        style={styles.input}
                        value={email}
                        onChangeText={setEmail}
                        autoCapitalize="none"
                        autoCorrect={false}
                        keyboardType="email-address"
                        placeholder="jojo@gmail.com"
                        placeholderTextColor="#64748b"
                    />
                    <Text style={styles.label}>{t('Mot de passe', 'Password')}</Text>
                    <TextInput
                        style={styles.input}
                        value={password}
                        onChangeText={setPassword}
                        secureTextEntry
                        placeholder={t('Mot de passe administrateur', 'Administrator password')}
                        placeholderTextColor="#64748b"
                        onSubmitEditing={handleLogin}
                    />
                    {error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
                    <TouchableOpacity style={styles.primaryButton} onPress={handleLogin} disabled={busy}>
                        {busy
                            ? <ActivityIndicator color="#ffffff" />
                            : <Text style={styles.primaryButtonText}>{t('Se connecter', 'Sign in')}</Text>}
                    </TouchableOpacity>
                    <TouchableOpacity style={styles.linkButton} onPress={() => navigateTo('gate')}>
                        <Text style={styles.linkText}>{t('Retour à l’accueil', 'Back to home')}</Text>
                    </TouchableOpacity>
                </View>
            </ScrollView>
        );
    }

    return (
        <ScrollView
            horizontal={false}
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.page}
        >
            <View style={styles.header}>
                <View>
                    <Text style={styles.heading}>{t('Gestion des vidéos', 'Video library')}</Text>
                    <Text style={styles.muted}>
                        {t('Ajoute et organise les vidéos de ton espace VIP.', 'Add and organize videos for your VIP library.')}
                    </Text>
                </View>
                <View style={styles.headerActions}>
                    <View style={styles.languageSwitcher}>
                        {(['fr', 'en'] as const).map((value) => (
                            <TouchableOpacity
                                key={value}
                                style={[styles.languageOption, language === value && styles.languageOptionActive]}
                                onPress={() => setLanguage(value)}
                                accessibilityRole="button"
                                accessibilityLabel={value === 'fr' ? 'Français' : 'English'}
                                accessibilityState={{ selected: language === value }}
                            >
                                <Text style={[styles.languageOptionText, language === value && styles.languageOptionTextActive]}>
                                    {value.toUpperCase()}
                                </Text>
                            </TouchableOpacity>
                        ))}
                    </View>
                    <TouchableOpacity style={styles.secondaryButton} onPress={handleLogout} disabled={busy}>
                        <Text style={styles.secondaryButtonText}>{t('Déconnexion', 'Sign out')}</Text>
                    </TouchableOpacity>
                </View>
            </View>

            {error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}

            <AdminDashboard language={language} />

            <View style={styles.librarySection}>
                <View style={styles.listHeader}>
                    <View>
                        <Text style={styles.sectionTitle}>{t('Vos vidéos', 'Your videos')}</Text>
                        <Text style={styles.muted}>
                            {videos.length} {t(videos.length === 1 ? 'vidéo enregistrée' : 'vidéos enregistrées', videos.length === 1 ? 'video saved' : 'videos saved')}
                        </Text>
                    </View>
                    <View style={styles.libraryActions}>
                        <TouchableOpacity
                            style={styles.addButton}
                            onPress={openAddModal}
                            disabled={busy}
                            accessibilityLabel={t('Ajouter une vidéo', 'Add a video')}
                        >
                            <Feather name="plus" size={23} color="#ffffff" />
                        </TouchableOpacity>
                        <TouchableOpacity
                            style={styles.refreshButton}
                            onPress={() => { void refreshVideos().catch((loadError: unknown) => setError(errorText(loadError))); }}
                            accessibilityLabel={t('Actualiser les vidéos', 'Refresh videos')}
                        >
                            <Feather name="refresh-cw" size={17} color="#cbd5e1" />
                        </TouchableOpacity>
                    </View>
                </View>
                {videos.length === 0
                    ? (
                        <TouchableOpacity style={styles.emptyState} onPress={openAddModal} activeOpacity={0.85}>
                            <View style={styles.emptyIcon}>
                                <Feather name="video" size={26} color="#c4b5fd" />
                            </View>
                            <Text style={styles.emptyTitle}>{t('Aucune vidéo pour l’instant', 'No videos yet')}</Text>
                            <Text style={styles.muted}>{t('Appuie ici ou sur + pour ajouter ta première vidéo.', 'Tap here or + to add your first video.')}</Text>
                        </TouchableOpacity>
                    ) : (
                        <View style={styles.videoGrid}>
                            {videos.map((video) => (
                                <View
                                    key={video.id}
                                    style={[styles.videoCard, actionVideo?.id === video.id && styles.videoCardMenuOpen]}
                                >
                                    <TouchableOpacity
                                        style={styles.videoCover}
                                        onPress={() => {
                                            setActionVideo(null);
                                            setPreviewVideo(video);
                                        }}
                                        activeOpacity={0.9}
                                        accessibilityRole="button"
                                        accessibilityLabel={t(`Aperçu de ${video.title}`, `Preview ${video.title}`)}
                                    >
                                        {video.coverUrl ? (
                                            <ImageBackground
                                                source={{ uri: video.coverUrl }}
                                                style={styles.videoCoverImage}
                                            />
                                        ) : (
                                            <View style={styles.videoCoverFallback}>
                                                <Feather name="video" size={30} color="#a78bfa" />
                                            </View>
                                        )}
                                        <View style={styles.playPreviewButton}>
                                            <Feather name="play" size={22} color="#ffffff" />
                                        </View>
                                        <View style={[
                                            styles.visibilityPill,
                                            video.visibility === 'public' ? styles.publicPill : video.visibility === 'premium' ? styles.premiumPill : styles.membersPill,
                                        ]}>
                                            <Text style={styles.visibilityPillText}>
                                                {video.visibility === 'public' ? 'PUBLIC' : video.visibility === 'premium' ? 'PREMIUM' : t('MEMBRES', 'MEMBERS')}
                                            </Text>
                                        </View>
                                        <LinearGradient
                                            colors={['transparent', 'rgba(0, 0, 0, 0.88)']}
                                            style={styles.videoBottomShade}
                                        />
                                        <Text style={styles.videoOverlayTitle} numberOfLines={2}>
                                            {video.title}
                                        </Text>
                                    </TouchableOpacity>
                                    <TouchableOpacity
                                        style={styles.moreActionsButton}
                                        onPress={() => setActionVideo(actionVideo?.id === video.id ? null : video)}
                                        disabled={busy}
                                        accessibilityRole="button"
                                        accessibilityLabel={t(`Actions pour ${video.title}`, `Actions for ${video.title}`)}
                                        accessibilityState={{ expanded: actionVideo?.id === video.id }}
                                    >
                                        <Feather name="more-vertical" size={20} color="#ffffff" />
                                    </TouchableOpacity>
                                    {actionVideo?.id === video.id && (
                                        <View style={styles.videoActionPopover}>
                                        <TouchableOpacity
                                            style={styles.videoActionItem}
                                            onPress={() => {
                                                setActionVideo(null);
                                                openEditModal(video);
                                            }}
                                        >
                                            <Feather name="edit-2" size={15} color="#c4b5fd" />
                                            <Text style={styles.videoActionText}>{t('Modifier', 'Edit')}</Text>
                                        </TouchableOpacity>
                                        <TouchableOpacity
                                            style={[styles.videoActionItem, styles.videoActionDelete]}
                                            onPress={() => {
                                                setActionVideo(null);
                                                void handleDelete(video);
                                            }}
                                        >
                                            <Feather name="trash-2" size={15} color="#fca5a5" />
                                            <Text style={[styles.videoActionText, styles.videoActionDeleteText]}>
                                                {t('Supprimer', 'Delete')}
                                            </Text>
                                        </TouchableOpacity>
                                        </View>
                                    )}
                                </View>
                            ))}
                        </View>
                    )}
            </View>

            <Modal
                visible={previewVideo !== null}
                transparent
                animationType="fade"
                onRequestClose={() => setPreviewVideo(null)}
            >
                <View style={styles.modalOverlay}>
                    <View style={styles.previewModalCard}>
                        <View style={styles.modalHeader}>
                            <Text style={styles.modalTitle} numberOfLines={2}>{previewVideo?.title}</Text>
                            <TouchableOpacity
                                style={styles.modalClose}
                                onPress={() => setPreviewVideo(null)}
                                accessibilityLabel={t('Fermer l’aperçu', 'Close preview')}
                            >
                                <Feather name="x" size={20} color="#cbd5e1" />
                            </TouchableOpacity>
                        </View>
                        {Platform.OS === 'web' && previewVideo?.videoUrl ? React.createElement('video', {
                            src: previewVideo.videoUrl,
                            poster: previewVideo.coverUrl || undefined,
                            controls: true,
                            playsInline: true,
                            preload: 'metadata',
                            style: {
                                width: '100%',
                                maxHeight: '72vh',
                                aspectRatio: '9 / 16',
                                objectFit: 'contain',
                                backgroundColor: '#020617',
                                borderRadius: 12,
                            },
                        }) : previewVideo?.coverUrl ? (
                            <ImageBackground
                                source={{ uri: previewVideo.coverUrl }}
                                style={styles.previewFallback}
                            />
                        ) : null}
                        {previewVideo?.description ? (
                            <Text style={styles.muted}>{previewVideo.description}</Text>
                        ) : null}
                    </View>
                </View>
            </Modal>

            <Modal
                visible={addModalVisible}
                transparent
                animationType="fade"
                onRequestClose={() => !busy && setAddModalVisible(false)}
            >
                <View style={styles.modalOverlay}>
                    <ScrollView contentContainerStyle={styles.modalScrollContent} keyboardShouldPersistTaps="handled">
                        <View style={styles.modalCard}>
                            <View style={styles.modalHeader}>
                                <View>
                                    <Text style={styles.modalTitle}>{t('Ajouter une vidéo', 'Add a video')}</Text>
                                    <Text style={styles.muted}>{t(`Étape ${addStep} sur 3`, `Step ${addStep} of 3`)}</Text>
                                </View>
                                <TouchableOpacity
                                    style={styles.modalClose}
                                    onPress={() => setAddModalVisible(false)}
                                    disabled={busy}
                                    accessibilityLabel={t('Fermer', 'Close')}
                                >
                                    <Feather name="x" size={20} color="#cbd5e1" />
                                </TouchableOpacity>
                            </View>

                            <View style={styles.stepsRow}>
                                {[1, 2, 3].map((step) => (
                                    <View key={step} style={[styles.stepDot, step <= addStep && styles.stepDotActive]}>
                                        <Text style={styles.stepDotText}>{step}</Text>
                                    </View>
                                ))}
                            </View>

                            {addStep === 1 && (
                                <View style={styles.wizardContent}>
                                    <Text style={styles.wizardHeading}>{t('1. Choisir la vidéo', '1. Choose a video')}</Text>
                                    <Text style={styles.muted}>{t('MP4, WebM ou QuickTime · 100 Mo maximum', 'MP4, WebM or QuickTime · 100 MB maximum')}</Text>
                                    {videoPreviewUrl ? (
                                        <View style={styles.uploadPreviewFrame}>
                                            {React.createElement('video', {
                                                src: videoPreviewUrl,
                                                controls: true,
                                                muted: true,
                                                playsInline: true,
                                                preload: 'metadata',
                                                style: {
                                                    display: 'block',
                                                    width: '100%',
                                                    height: '100%',
                                                    objectFit: 'contain',
                                                    backgroundColor: '#020617',
                                                },
                                            })}
                                        </View>
                                    ) : (
                                        <TouchableOpacity
                                            style={styles.filePicker}
                                            onPress={handlePickVideo}
                                            disabled={busy || generatingCover}
                                        >
                                            <Feather name="upload-cloud" size={28} color="#c4b5fd" />
                                            <Text style={styles.filePickerTitle}>
                                                {t('Sélectionner un fichier vidéo', 'Choose a video file')}
                                            </Text>
                                            <Text style={styles.muted}>
                                                {t('Choisis une vidéo depuis ton appareil', 'Pick a video from your device')}
                                            </Text>
                                        </TouchableOpacity>
                                    )}
                                    {selectedFile && (
                                        <View style={styles.selectedFileRow}>
                                            <Text style={styles.selectedFileName} numberOfLines={1}>{selectedFile.name}</Text>
                                            <TouchableOpacity
                                                style={styles.changeVideoButton}
                                                onPress={handlePickVideo}
                                                disabled={busy || generatingCover}
                                            >
                                                <Text style={styles.changeVideoText}>{t('Changer', 'Change')}</Text>
                                            </TouchableOpacity>
                                        </View>
                                    )}
                                    <Text style={styles.muted}>
                                        {generatingCover
                                            ? t('Préparation de l’aperçu…', 'Preparing preview…')
                                            : selectedCoverFile
                                                ? t('Aperçu prêt', 'Preview ready')
                                                : ''}
                                    </Text>
                                </View>
                            )}

                            {addStep === 2 && (
                                <View style={styles.wizardContent}>
                                    <Text style={styles.wizardHeading}>{t('2. Informations', '2. Details')}</Text>
                                    <Text style={styles.label}>{t('Titre de la vidéo *', 'Video title *')}</Text>
                                    <TextInput
                                        style={styles.input}
                                        value={title}
                                        onChangeText={setTitle}
                                        maxLength={120}
                                        placeholder={t('Ex. Ma nouvelle vidéo', 'e.g. My new video')}
                                        placeholderTextColor="#64748b"
                                    />
                                    <Text style={styles.label}>{t('Description (facultatif)', 'Description (optional)')}</Text>
                                    <TextInput
                                        style={[styles.input, styles.descriptionInput]}
                                        value={description}
                                        onChangeText={setDescription}
                                        multiline
                                        textAlignVertical="top"
                                        placeholder={t('Quelques mots sur la vidéo', 'A few words about the video')}
                                        placeholderTextColor="#64748b"
                                    />
                                    <Text style={styles.label}>{t('Qui peut la voir ?', 'Who can watch it?')}</Text>
                                    <View style={styles.visibilityRow}>
                                        {(['public', 'members', 'premium'] as const).map((value) => (
                                            <TouchableOpacity
                                                key={value}
                                                style={[styles.visibilityButton, visibility === value && styles.visibilitySelected]}
                                                onPress={() => setVisibility(value)}
                                            >
                                                <Text style={styles.visibilityText}>
                                                    {value === 'public' ? t('Tout le monde', 'Everyone') : value === 'premium' ? t('Premium', 'Premium') : t('Membres VIP', 'VIP members')}
                                                </Text>
                                            </TouchableOpacity>
                                        ))}
                                    </View>
                                    <Text style={styles.muted}>
                                        {visibility === 'public'
                                            ? t('Cette vidéo sera visible gratuitement.', 'This video will be available to everyone.')
                                            : visibility === 'premium'
                                                ? t('Cette vidéo sera réservée aux membres Premium (50 000 FCFA). Les membres Standard la verront floutée avec « Passer Premium ».', 'This video will be reserved for Premium members. Standard members see it blurred with an Upgrade button.')
                                                : t('Cette vidéo sera réservée aux membres VIP.', 'This video will be reserved for VIP members.')}
                                    </Text>
                                </View>
                            )}

                            {addStep === 3 && (
                                <View style={styles.wizardContent}>
                                    <Text style={styles.wizardHeading}>{t('3. Vérifier et enregistrer', '3. Review and save')}</Text>
                                    {selectedCoverFile && (
                                        <View style={styles.reviewPreview}>
                                            <Feather name="check-circle" size={25} color="#34d399" />
                                            <Text style={styles.reviewPreviewText}>{t('Vidéo et aperçu prêts', 'Video and preview are ready')}</Text>
                                        </View>
                                    )}
                                    <Text style={styles.reviewTitle}>{title.trim() || t('Sans titre', 'Untitled')}</Text>
                                    <Text style={styles.muted}>{description.trim() || t('Aucune description', 'No description')}</Text>
                                    <Text style={styles.visibilityStatus}>
                                        {visibility === 'public' ? t('Visible gratuitement', 'Available to everyone') : visibility === 'premium' ? t('Réservée aux membres Premium', 'Reserved for Premium members') : t('Réservée aux membres VIP', 'Reserved for VIP members')}
                                    </Text>
                                    <Text style={styles.muted}>
                                        Fichier : {selectedFile?.name} · {selectedFile ? formatMegabytes(selectedFile.size) : '0'} Mo
                                    </Text>
                                </View>
                            )}

                            {error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
                            {uploadProgress && (
                                <View style={styles.uploadProgress}>
                                    <View style={styles.progressLabelRow}>
                                        <Text style={styles.muted}>
                                            {uploadProgress.transferredBytes >= uploadProgress.totalBytes
                                                ? t('Enregistrement…', 'Saving…')
                                                : t('Envoi', 'Uploading') + ` · ${Math.floor((uploadProgress.transferredBytes / uploadProgress.totalBytes) * 100)} %`}
                                        </Text>
                                        <Text style={styles.progressAmount}>
                                            {formatMegabytes(uploadProgress.transferredBytes)} / {formatMegabytes(uploadProgress.totalBytes)} {t('Mo', 'MB')}
                                        </Text>
                                    </View>
                                    <View style={styles.progressTrack}>
                                        <View
                                            style={[
                                                styles.progressFill,
                                                { width: `${Math.min(100, (uploadProgress.transferredBytes / uploadProgress.totalBytes) * 100)}%` },
                                            ]}
                                        />
                                    </View>
                                </View>
                            )}

                            <View style={styles.wizardActions}>
                                {addStep > 1 && (
                                    <TouchableOpacity
                                        style={styles.secondaryButton}
                                        onPress={() => { setError(null); setAddStep(addStep - 1); }}
                                        disabled={busy}
                                    >
                                        <Text style={styles.secondaryButtonText}>{t('Retour', 'Back')}</Text>
                                    </TouchableOpacity>
                                )}
                                {addStep < 3 ? (
                                    <TouchableOpacity
                                        style={[styles.primaryButton, styles.wizardNextButton]}
                                        onPress={() => {
                                            setError(null);
                                            if (addStep === 1 && (!selectedFile || !selectedCoverFile || generatingCover)) {
                                                setError(t('Choisis une vidéo et attends la préparation de son aperçu.', 'Choose a video and wait for its preview to finish.'));
                                                return;
                                            }
                                            if (addStep === 2 && !title.trim()) {
                                                setError(t('Saisis un titre pour continuer.', 'Enter a title to continue.'));
                                                return;
                                            }
                                            setAddStep(addStep + 1);
                                        }}
                                        disabled={busy || generatingCover}
                                    >
                                        <Text style={styles.primaryButtonText}>{t('Continuer', 'Continue')}</Text>
                                        <Feather name="arrow-right" size={16} color="#ffffff" />
                                    </TouchableOpacity>
                                ) : (
                                    <TouchableOpacity
                                        style={[styles.primaryButton, styles.wizardNextButton]}
                                        onPress={() => { void handleUpload(); }}
                                        disabled={busy}
                                    >
                                        {busy
                                            ? <ActivityIndicator color="#ffffff" />
                                            : <Feather name="check" size={17} color="#ffffff" />}
                                        <Text style={styles.primaryButtonText}>{busy ? t('Enregistrement…', 'Saving…') : t('Enregistrer la vidéo', 'Save video')}</Text>
                                    </TouchableOpacity>
                                )}
                            </View>
                        </View>
                    </ScrollView>
                </View>
            </Modal>

            <Modal
                visible={editingVideo !== null}
                transparent
                animationType="fade"
                onRequestClose={() => !busy && setEditingVideo(null)}
            >
                <View style={styles.modalOverlay}>
                    <View style={styles.modalCard}>
                        <View style={styles.modalHeader}>
                            <View>
                                <Text style={styles.modalTitle}>{t('Modifier la vidéo', 'Edit video')}</Text>
                                <Text style={styles.muted}>{t('Mets à jour les informations ci-dessous.', 'Update the details below.')}</Text>
                            </View>
                            <TouchableOpacity
                                style={styles.modalClose}
                                onPress={() => setEditingVideo(null)}
                                disabled={busy}
                                accessibilityLabel={t('Fermer', 'Close')}
                            >
                                <Feather name="x" size={20} color="#cbd5e1" />
                            </TouchableOpacity>
                        </View>
                        <Text style={styles.label}>{t('Titre *', 'Title *')}</Text>
                        <TextInput
                            style={styles.input}
                            value={editTitle}
                            onChangeText={setEditTitle}
                            maxLength={120}
                            placeholder={t('Titre de la vidéo', 'Video title')}
                            placeholderTextColor="#64748b"
                        />
                        <Text style={styles.label}>{t('Description', 'Description')}</Text>
                        <TextInput
                            style={[styles.input, styles.descriptionInput]}
                            value={editDescription}
                            onChangeText={setEditDescription}
                            multiline
                            textAlignVertical="top"
                            placeholder="Description"
                            placeholderTextColor="#64748b"
                        />
                        <Text style={styles.label}>{t('Visibilité', 'Visibility')}</Text>
                        <View style={styles.visibilityRow}>
                            {(['public', 'members', 'premium'] as const).map((value) => (
                                <TouchableOpacity
                                    key={value}
                                    style={[styles.visibilityButton, editVisibility === value && styles.visibilitySelected]}
                                    onPress={() => setEditVisibility(value)}
                                >
                                    <Text style={styles.visibilityText}>
                                        {value === 'public' ? t('Tout le monde', 'Everyone') : value === 'premium' ? t('Premium', 'Premium') : t('Membres VIP', 'VIP members')}
                                    </Text>
                                </TouchableOpacity>
                            ))}
                        </View>
                        <View style={styles.wizardActions}>
                            <TouchableOpacity
                                style={styles.secondaryButton}
                                onPress={() => setEditingVideo(null)}
                                disabled={busy}
                            >
                                <Text style={styles.secondaryButtonText}>{t('Annuler', 'Cancel')}</Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                                style={[styles.primaryButton, styles.wizardNextButton]}
                                onPress={() => { void handleSaveEdit(); }}
                                disabled={busy}
                            >
                                {busy
                                    ? <ActivityIndicator color="#ffffff" />
                                    : <Feather name="check" size={17} color="#ffffff" />}
                                <Text style={styles.primaryButtonText}>{t('Enregistrer', 'Save')}</Text>
                            </TouchableOpacity>
                        </View>
                    </View>
                </View>
            </Modal>
        </ScrollView>
    );
};

const styles = StyleSheet.create({
    page: {
        flexGrow: 1,
        width: '100%',
        maxWidth: 1120,
        alignSelf: 'center',
        backgroundColor: '#07090f',
        padding: 20,
        gap: 20,
    },
    loginPage: {
        flexGrow: 1,
        minHeight: '100%',
        backgroundColor: '#07090f',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 20,
    },
    centered: {
        flex: 1,
        backgroundColor: '#07090f',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 12,
    },
    loginCard: {
        width: '100%',
        maxWidth: 440,
        padding: 24,
        borderRadius: 16,
        backgroundColor: '#111827',
        gap: 12,
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: 12,
    },
    headerActions: {
        flexDirection: 'row',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: 10,
    },
    languageSwitcher: {
        flexDirection: 'row',
        alignItems: 'center',
        padding: 3,
        borderRadius: 11,
        backgroundColor: '#111827',
        borderWidth: 1,
        borderColor: '#334155',
    },
    languageOption: {
        minWidth: 39,
        minHeight: 34,
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: 8,
    },
    languageOptionActive: {
        backgroundColor: '#33265b',
    },
    languageOptionText: {
        color: '#94a3b8',
        fontSize: 11,
        fontWeight: '700',
    },
    languageOptionTextActive: {
        color: '#ffffff',
    },
    heading: {
        color: '#ffffff',
        fontSize: 24,
        fontWeight: '800',
        marginTop: 8,
    },
    sectionTitle: {
        color: '#ffffff',
        fontSize: 18,
        fontWeight: '700',
    },
    muted: {
        color: '#94a3b8',
        fontSize: 13,
        lineHeight: 20,
    },
    label: {
        color: '#cbd5e1',
        fontSize: 13,
        fontWeight: '600',
        marginTop: 8,
    },
    input: {
        color: '#ffffff',
        borderColor: '#334155',
        borderWidth: 1,
        borderRadius: 10,
        backgroundColor: '#0b1220',
        paddingHorizontal: 12,
        paddingVertical: 11,
    },
    descriptionInput: {
        minHeight: 96,
    },
    librarySection: {
        gap: 16,
    },
    primaryButton: {
        minHeight: 44,
        borderRadius: 10,
        backgroundColor: '#6d5ce8',
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: 14,
        paddingVertical: 11,
        marginTop: 8,
    },
    primaryButtonText: {
        color: '#ffffff',
        fontSize: 14,
        fontWeight: '700',
    },
    uploadProgress: {
        gap: 8,
        marginTop: 4,
    },
    progressLabelRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: 6,
    },
    progressAmount: {
        color: '#c4b5fd',
        fontSize: 12,
        fontWeight: '600',
    },
    progressTrack: {
        height: 9,
        overflow: 'hidden',
        borderRadius: 999,
        backgroundColor: '#263244',
    },
    progressFill: {
        height: '100%',
        borderRadius: 999,
        backgroundColor: '#8b5cf6',
    },
    secondaryButton: {
        minHeight: 40,
        borderRadius: 9,
        borderWidth: 1,
        borderColor: '#475569',
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: 12,
        paddingVertical: 9,
    },
    secondaryButtonText: {
        color: '#e2e8f0',
        fontSize: 13,
        fontWeight: '600',
    },
    linkButton: {
        alignItems: 'center',
        padding: 8,
    },
    linkText: {
        color: '#c4b5fd',
        fontSize: 13,
        fontWeight: '600',
    },
    error: {
        color: '#fecaca',
        backgroundColor: '#451a1a',
        borderRadius: 8,
        padding: 12,
    },
    visibilityRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 10,
    },
    visibilityButton: {
        borderWidth: 1,
        borderColor: '#475569',
        borderRadius: 9,
        paddingHorizontal: 12,
        paddingVertical: 10,
    },
    visibilitySelected: {
        borderColor: '#a78bfa',
        backgroundColor: '#2e2151',
    },
    visibilityText: {
        color: '#e2e8f0',
        fontSize: 13,
        fontWeight: '600',
    },
    listHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    libraryActions: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
    },
    addButton: {
        width: 48,
        height: 48,
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: 16,
        backgroundColor: '#6d5ce8',
        elevation: 5,
    },
    refreshButton: {
        width: 42,
        height: 42,
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: 14,
        backgroundColor: '#172033',
        borderWidth: 1,
        borderColor: '#334155',
    },
    videoGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        justifyContent: 'space-between',
        rowGap: 14,
    },
    videoCard: {
        width: '48.5%',
        position: 'relative',
    },
    videoCardMenuOpen: {
        zIndex: 5,
    },
    videoCover: {
        width: '100%',
        aspectRatio: 0.82,
        overflow: 'hidden',
        position: 'relative',
        borderRadius: 13,
        backgroundColor: '#0b1220',
    },
    uploadPreviewFrame: {
        width: '100%',
        height: 280,
        overflow: 'hidden',
        alignSelf: 'center',
        borderRadius: 14,
        backgroundColor: '#020617',
        borderWidth: 1,
        borderColor: '#334155',
    },
    selectedFileRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 10,
    },
    selectedFileName: {
        flex: 1,
        color: '#cbd5e1',
        fontSize: 12,
    },
    changeVideoButton: {
        paddingHorizontal: 10,
        paddingVertical: 7,
        borderRadius: 8,
        backgroundColor: '#211b3c',
    },
    changeVideoText: {
        color: '#c4b5fd',
        fontSize: 12,
        fontWeight: '700',
    },
    videoCoverImage: {
        flex: 1,
    },
    videoCoverFallback: {
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: '#17152a',
    },
    visibilityPill: {
        position: 'absolute',
        top: 9,
        left: 9,
        paddingHorizontal: 9,
        paddingVertical: 5,
        borderRadius: 999,
    },
    publicPill: {
        backgroundColor: 'rgba(5, 150, 105, 0.92)',
    },
    premiumPill: {
        backgroundColor: 'rgba(217, 119, 6, 0.95)',
    },
    membersPill: {
        backgroundColor: 'rgba(109, 92, 232, 0.94)',
    },
    visibilityPillText: {
        color: '#ffffff',
        fontSize: 9,
        fontWeight: '800',
        letterSpacing: 0.5,
    },
    videoBottomShade: {
        pointerEvents: 'none',
        position: 'absolute',
        left: 0,
        right: 0,
        bottom: 0,
        height: 96,
    },
    videoOverlayTitle: {
        position: 'absolute',
        left: 11,
        right: 10,
        bottom: 12,
        color: '#ffffff',
        fontSize: 14,
        lineHeight: 18,
        fontWeight: '800',
    },
    visibilityStatus: {
        color: '#a78bfa',
        fontSize: 12,
        fontWeight: '600',
    },
    moreActionsButton: {
        position: 'absolute',
        top: 9,
        right: 9,
        zIndex: 10,
        width: 36,
        height: 36,
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: 18,
        backgroundColor: 'rgba(2, 6, 23, 0.78)',
    },
    videoActionPopover: {
        position: 'absolute',
        top: 49,
        right: 8,
        zIndex: 20,
        width: 156,
        overflow: 'hidden',
        padding: 5,
        borderRadius: 12,
        backgroundColor: '#111827',
        borderWidth: 1,
        borderColor: '#475569',
        elevation: 8,
    },
    videoActionItem: {
        minHeight: 40,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        paddingHorizontal: 10,
        borderRadius: 8,
    },
    videoActionText: {
        color: '#e2e8f0',
        fontSize: 13,
        fontWeight: '600',
    },
    videoActionDelete: {
        backgroundColor: 'rgba(127, 29, 29, 0.28)',
    },
    videoActionDeleteText: {
        color: '#fecaca',
    },
    playPreviewButton: {
        position: 'absolute',
        top: '50%',
        left: '50%',
        width: 52,
        height: 52,
        alignItems: 'center',
        justifyContent: 'center',
        marginTop: -26,
        marginLeft: -26,
        borderRadius: 26,
        backgroundColor: 'rgba(109, 92, 232, 0.9)',
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.65)',
    },
    emptyState: {
        minHeight: 190,
        alignItems: 'center',
        justifyContent: 'center',
        gap: 10,
        padding: 24,
        borderWidth: 1,
        borderStyle: 'dashed',
        borderColor: '#334155',
        borderRadius: 16,
        backgroundColor: '#0b1220',
    },
    emptyIcon: {
        width: 56,
        height: 56,
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: 18,
        backgroundColor: '#211b3c',
        marginBottom: 4,
    },
    emptyTitle: {
        color: '#ffffff',
        fontSize: 16,
        fontWeight: '700',
    },
    modalOverlay: {
        flex: 1,
        justifyContent: 'center',
        backgroundColor: 'rgba(2, 6, 23, 0.82)',
        padding: 16,
    },
    modalScrollContent: {
        flexGrow: 1,
        justifyContent: 'center',
        paddingVertical: 16,
    },
    modalCard: {
        width: '100%',
        maxWidth: 560,
        alignSelf: 'center',
        padding: 22,
        borderRadius: 20,
        backgroundColor: '#111827',
        borderWidth: 1,
        borderColor: '#334155',
        gap: 12,
    },
    previewModalCard: {
        width: '100%',
        maxWidth: 740,
        alignSelf: 'center',
        padding: 20,
        borderRadius: 20,
        backgroundColor: '#111827',
        borderWidth: 1,
        borderColor: '#334155',
        gap: 10,
    },
    previewFallback: {
        width: '100%',
        aspectRatio: 0.7,
        maxHeight: 520,
    },
    modalHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 12,
    },
    modalTitle: {
        color: '#ffffff',
        fontSize: 20,
        fontWeight: '800',
    },
    modalClose: {
        width: 38,
        height: 38,
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: 12,
        backgroundColor: '#1e293b',
    },
    stepsRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        marginVertical: 6,
    },
    stepDot: {
        width: 34,
        height: 34,
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: 17,
        backgroundColor: '#263244',
    },
    stepDotActive: {
        backgroundColor: '#6d5ce8',
    },
    stepDotText: {
        color: '#ffffff',
        fontSize: 13,
        fontWeight: '800',
    },
    wizardContent: {
        gap: 12,
        paddingVertical: 5,
    },
    wizardHeading: {
        color: '#f8fafc',
        fontSize: 17,
        fontWeight: '700',
    },
    filePicker: {
        minHeight: 170,
        alignItems: 'center',
        justifyContent: 'center',
        gap: 10,
        padding: 18,
        borderWidth: 1,
        borderStyle: 'dashed',
        borderColor: '#7c6ad5',
        borderRadius: 15,
        backgroundColor: '#17152a',
    },
    filePickerTitle: {
        color: '#ffffff',
        fontSize: 14,
        fontWeight: '700',
        textAlign: 'center',
    },
    reviewPreview: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        padding: 14,
        borderRadius: 12,
        backgroundColor: '#0d2923',
    },
    reviewPreviewText: {
        color: '#a7f3d0',
        fontSize: 13,
        fontWeight: '700',
    },
    reviewTitle: {
        color: '#ffffff',
        fontSize: 18,
        fontWeight: '800',
    },
    wizardActions: {
        flexDirection: 'row',
        justifyContent: 'flex-end',
        alignItems: 'center',
        gap: 10,
        marginTop: 8,
    },
    wizardNextButton: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        minWidth: 150,
        marginTop: 0,
    },
});
