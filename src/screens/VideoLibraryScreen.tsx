import React, { useCallback, useEffect, useState } from 'react';
import {
    ActivityIndicator,
    ImageBackground,
    Platform,
    ScrollView,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import { useVip } from '../context/VipContext';
import { LinearGradient } from 'expo-linear-gradient';
import { LibraryVideo, loadVideoLibrary, MemberPlan } from '../lib/videoLibrary';
import { useLanguage } from '../context/LanguageContext';
import { PLANS, formatPlanPrice } from '../lib/plans';

interface VideoLibraryScreenProps {
    previewOnly?: boolean;
}

export const VideoLibraryScreen: React.FC<VideoLibraryScreenProps> = ({ previewOnly = false }) => {
    const { navigateTo, lockSite, setPaymentPlan } = useVip();
    const { language } = useLanguage();
    const en = language === 'en';
    const [videos, setVideos] = useState<LibraryVideo[]>([]);
    const [plan, setPlan] = useState<MemberPlan>('none');
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    const refresh = useCallback(async () => {
        setLoading(true);
        setError(null);
        try {
            const library = await loadVideoLibrary(!previewOnly);
            setVideos(library.videos);
            setPlan(library.plan);
        } catch (loadError: unknown) {
            setError(loadError instanceof Error ? loadError.message : 'Impossible de charger les vidéos.');
            setVideos([]);
        } finally {
            setLoading(false);
        }
    }, [previewOnly]);

    useEffect(() => {
        void refresh();
    }, [refresh]);

    const goToPlan = (target: 'standard' | 'premium') => {
        setPaymentPlan(target);
        navigateTo('quick-payment');
    };
    const premiumLockedCount = videos.filter((video) => video.locked && video.visibility === 'premium').length;

    return (
        <ScrollView contentContainerStyle={styles.page}>
            <View style={styles.header}>
                <View style={styles.headerText}>
                    <Text style={styles.eyebrow}>{previewOnly ? 'ESSAI GRATUIT' : 'ZONE VIDÉO PRIVÉE'}</Text>
                    <Text style={styles.title}>Vidéos {previewOnly ? 'publiques' : 'VIP'}</Text>
                    <Text style={styles.subtitle}>
                        {previewOnly
                            ? 'Les vidéos publiques se lisent ; les aperçus floutés sont réservés aux membres.'
                            : 'Les vidéos privées sont réservées aux membres avec un accès actif.'}
                    </Text>
                </View>
                <TouchableOpacity
                    style={styles.backButton}
                    onPress={() => previewOnly ? navigateTo('gate') : lockSite()}
                >
                    <Feather name="arrow-left" size={16} color="#ffffff" />
                    <Text style={styles.backButtonText}>{previewOnly ? 'Accueil' : 'Verrouiller'}</Text>
                </TouchableOpacity>
            </View>

            {!previewOnly && plan !== 'premium' && (
                <TouchableOpacity activeOpacity={0.9} onPress={() => goToPlan('premium')}>
                    <LinearGradient
                        colors={['#7c3aed', '#4f46e5']}
                        start={{ x: 0, y: 0 }}
                        end={{ x: 1, y: 1 }}
                        style={styles.upsell}
                    >
                        <View style={styles.upsellIcon}>
                            <Feather name="zap" size={20} color="#fde68a" />
                        </View>
                        <View style={styles.upsellText}>
                            <Text style={styles.upsellTitle}>
                                {en ? 'Upgrade for more videos' : 'Passez en Premium pour plus de vidéos'}
                            </Text>
                            <Text style={styles.upsellSub}>
                                {premiumLockedCount > 0
                                    ? en
                                        ? `${premiumLockedCount} Premium video${premiumLockedCount > 1 ? 's' : ''} waiting for you • ${formatPlanPrice(PLANS.premium, 'en')} / month`
                                        : `${premiumLockedCount} vidéo${premiumLockedCount > 1 ? 's' : ''} Premium vous attend${premiumLockedCount > 1 ? 'ent' : ''} • ${formatPlanPrice(PLANS.premium, 'fr')} / mois`
                                    : en
                                        ? `Exclusive Premium videos • ${formatPlanPrice(PLANS.premium, 'en')} / month`
                                        : `Vidéos Premium exclusives • ${formatPlanPrice(PLANS.premium, 'fr')} / mois`}
                            </Text>
                        </View>
                        <View style={styles.upsellCta}>
                            <Text style={styles.upsellCtaText}>{en ? 'Upgrade' : 'Passer Premium'}</Text>
                            <Feather name="arrow-right" size={14} color="#4c1d95" />
                        </View>
                    </LinearGradient>
                </TouchableOpacity>
            )}

            {!previewOnly && (
                <TouchableOpacity style={styles.renewButton} onPress={() => goToPlan(plan === 'premium' ? 'premium' : 'standard')}>
                    <Text style={styles.renewText}>{en ? 'Renew my access' : 'Renouveler mon accès'}</Text>
                    <Feather name="arrow-right" size={16} color="#ffffff" />
                </TouchableOpacity>
            )}

            {loading ? (
                <View style={styles.status}>
                    <ActivityIndicator size="large" color="#a78bfa" />
                    <Text style={styles.statusText}>Chargement des vidéos…</Text>
                </View>
            ) : error ? (
                <View style={styles.status}>
                    <Text accessibilityRole="alert" style={styles.error}>{error}</Text>
                    <TouchableOpacity style={styles.renewButton} onPress={() => { void refresh(); }}>
                        <Text style={styles.renewText}>Réessayer</Text>
                    </TouchableOpacity>
                </View>
            ) : videos.length === 0 ? (
                <View style={styles.status}>
                    <Text style={styles.statusText}>
                        {previewOnly ? 'Aucune vidéo disponible pour le moment.' : 'Aucune vidéo disponible.'}
                    </Text>
                </View>
            ) : (
                <View style={styles.grid}>
                    {videos.map((video) => (
                        <View key={video.id} style={styles.card}>
                            {video.locked ? (
                                <TouchableOpacity
                                    style={styles.lockedCover}
                                    activeOpacity={0.85}
                                    onPress={() => goToPlan(video.visibility === 'premium' ? 'premium' : 'standard')}
                                >
                                    {video.coverUrl ? (
                                        <ImageBackground
                                            source={{ uri: video.coverUrl }}
                                            style={styles.lockedCoverImage}
                                            imageStyle={styles.coverImage}
                                            blurRadius={12}
                                        />
                                    ) : (
                                        <View style={styles.lockedCoverFallback} />
                                    )}
                                    <View style={styles.lockOverlay}>
                                        <Feather name={video.visibility === 'premium' ? 'zap' : 'lock'} size={24} color={video.visibility === 'premium' ? '#fde68a' : '#ffffff'} />
                                        <Text style={styles.lockedLabel}>
                                            {video.visibility === 'premium' ? 'PREMIUM' : en ? 'BLURRED PREVIEW' : 'APERÇU FLOUTÉ'}
                                        </Text>
                                        <Text style={styles.lockedText}>
                                            {video.visibility === 'premium'
                                                ? en ? 'Upgrade to Premium to watch' : 'Passez en Premium pour la voir'
                                                : en ? 'Members only' : 'Réservé aux membres'}
                                        </Text>
                                    </View>
                                </TouchableOpacity>
                            ) : Platform.OS === 'web' && video.url
                                ? React.createElement('video', {
                                    src: video.url,
                                    controls: true,
                                    playsInline: true,
                                    preload: 'metadata',
                                    style: {
                                        display: 'block',
                                        width: '100%',
                                        aspectRatio: '9 / 16',
                                        objectFit: 'cover',
                                        backgroundColor: '#020617',
                                        borderRadius: 10,
                                    },
                                })
                                : <Text style={styles.statusText}>La lecture vidéo est disponible sur le site web.</Text>}
                            {!video.locked && <Text style={styles.videoTitle}>{video.title}</Text>}
                            {!video.locked && !!video.description && (
                                <Text style={styles.description}>{video.description}</Text>
                            )}
                            {!previewOnly && (
                                <Text style={styles.visibility}>
                                    {video.visibility === 'public' ? 'PUBLIC' : video.visibility === 'premium' ? 'PREMIUM' : en ? 'MEMBERS' : 'MEMBRES'}
                                </Text>
                            )}
                        </View>
                    ))}
                </View>
            )}
        </ScrollView>
    );
};

const styles = StyleSheet.create({
    page: {
        flexGrow: 1,
        minHeight: '100%',
        backgroundColor: '#07090f',
        padding: 20,
        gap: 20,
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: 14,
    },
    headerText: {
        flex: 1,
        minWidth: 240,
        gap: 6,
    },
    eyebrow: {
        color: '#a78bfa',
        fontSize: 11,
        fontWeight: '800',
        letterSpacing: 1,
    },
    title: {
        color: '#ffffff',
        fontSize: 26,
        fontWeight: '800',
    },
    subtitle: {
        color: '#94a3b8',
        fontSize: 14,
        lineHeight: 21,
    },
    backButton: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        paddingHorizontal: 12,
        paddingVertical: 10,
        borderRadius: 9,
        backgroundColor: '#1e293b',
    },
    backButtonText: {
        color: '#ffffff',
        fontSize: 13,
        fontWeight: '600',
    },
    upsell: {
        flexDirection: 'row',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: 12,
        padding: 14,
        borderRadius: 14,
        borderWidth: 1,
        borderColor: 'rgba(253, 230, 138, 0.35)',
    },
    upsellIcon: {
        width: 40,
        height: 40,
        borderRadius: 12,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: 'rgba(0, 0, 0, 0.22)',
    },
    upsellText: {
        flex: 1,
        minWidth: 170,
        gap: 3,
    },
    upsellTitle: {
        color: '#ffffff',
        fontSize: 15,
        fontWeight: '800',
    },
    upsellSub: {
        color: 'rgba(255, 255, 255, 0.82)',
        fontSize: 12,
        fontWeight: '600',
    },
    upsellCta: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        paddingHorizontal: 12,
        paddingVertical: 9,
        borderRadius: 999,
        backgroundColor: '#fde68a',
    },
    upsellCtaText: {
        color: '#4c1d95',
        fontSize: 12,
        fontWeight: '800',
    },
    renewButton: {
        alignSelf: 'flex-start',
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        paddingHorizontal: 14,
        paddingVertical: 11,
        borderRadius: 9,
        backgroundColor: '#6d5ce8',
    },
    renewText: {
        color: '#ffffff',
        fontSize: 13,
        fontWeight: '700',
    },
    status: {
        minHeight: 180,
        alignItems: 'center',
        justifyContent: 'center',
        gap: 14,
    },
    statusText: {
        color: '#cbd5e1',
        fontSize: 14,
        textAlign: 'center',
    },
    error: {
        color: '#fecaca',
        backgroundColor: '#451a1a',
        borderRadius: 8,
        padding: 12,
        textAlign: 'center',
    },
    grid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        justifyContent: 'center',
        gap: 16,
    },
    card: {
        flex: 1,
        flexBasis: 250,
        maxWidth: 340,
        minWidth: 220,
        padding: 12,
        borderRadius: 14,
        backgroundColor: '#111827',
        gap: 10,
    },
    lockedCover: {
        position: 'relative',
        aspectRatio: 9 / 16,
        overflow: 'hidden',
        borderRadius: 10,
        backgroundColor: '#1e293b',
    },
    lockedCoverImage: {
        ...StyleSheet.absoluteFillObject,
    },
    coverImage: {
        resizeMode: 'cover',
    },
    lockedCoverFallback: {
        ...StyleSheet.absoluteFillObject,
        backgroundColor: '#1e293b',
    },
    lockOverlay: {
        ...StyleSheet.absoluteFillObject,
        alignItems: 'center',
        justifyContent: 'center',
        gap: 10,
        padding: 16,
        backgroundColor: 'rgba(2, 6, 23, 0.42)',
    },
    lockedLabel: {
        color: '#ffffff',
        fontSize: 11,
        fontWeight: '800',
        letterSpacing: 1.2,
    },
    lockedText: {
        color: '#e2e8f0',
        fontSize: 13,
        fontWeight: '600',
        textAlign: 'center',
    },
    videoTitle: {
        color: '#ffffff',
        fontSize: 15,
        fontWeight: '700',
    },
    description: {
        color: '#cbd5e1',
        fontSize: 13,
        lineHeight: 19,
    },
    visibility: {
        color: '#a78bfa',
        fontSize: 11,
        fontWeight: '800',
    },
});
