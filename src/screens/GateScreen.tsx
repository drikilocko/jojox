// Landing for signed-out visitors: a magazine-like cover (sign up / sign in), a strip of the
// latest posts (locked ones first) and the plans.
import React, { useEffect } from 'react';
import {
    Image,
    ImageBackground,
    Platform,
    ScrollView,
    StatusBar,
    StyleSheet,
    TouchableOpacity,
    useWindowDimensions,
    View,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Feather, MaterialCommunityIcons } from '@expo/vector-icons';
import { LocalizedText as Text, useLanguage } from '../context/LanguageContext';
import { useVip } from '../context/VipContext';
import { useSocial } from '../context/SocialContext';
import { GATE_BG_IMAGE } from '../data/media';
import { PlanTeaser } from '../components/home/PlanTeaser';
import { CreatorAvatar } from '../components/social/Avatar';
import { fx, Skeleton, Wordmark } from '../components/social/motion';
import { A, C, WIDE_BREAKPOINT } from '../components/social/theme';
import { TYPE } from '../components/social/type';

const CONTENT_MAX_WIDTH = 1080;
const PREVIEW_COUNT = 9;

export const GateScreen: React.FC = () => {
    const { openAuth, openPayment, linkError } = useVip();
    const { videos, loading, openPost, creator, stories, seenStories, openStory } = useSocial();
    const { language } = useLanguage();
    const { width: windowWidth, height: windowHeight } = useWindowDimensions();
    const isWide = windowWidth >= WIDE_BREAKPOINT;
    const en = language === 'en';

    // A confirmation / reset link that failed lands here: show it on the sign-in screen.
    useEffect(() => {
        if (linkError) openAuth('signin');
    }, [linkError, openAuth]);

    const heroMinHeight = isWide
        ? Math.min(Math.max(windowHeight * 0.9, 600), 860)
        : Math.max(windowHeight * 0.94, 600);

    const benefits = [
        en ? 'New videos every week' : 'Nouvelles vidéos chaque semaine',
        en ? 'Private messages with Jojo' : 'Messages privés avec Jojo',
        en ? 'Mobile Money payment' : 'Paiement Mobile Money',
    ];

    const preview = videos.slice(0, PREVIEW_COUNT);
    const previewIds = preview.map((video) => video.id);
    // Locked posts first in the strip; the viewer keeps the feed order.
    const strip = [...preview].sort((a, b) => Number(b.locked) - Number(a.locked));
    const hasUnseen = stories.some((story) => !seenStories.has(story.id));
    const cardWidth = isWide ? 220 : 164;

    return (
        <View style={styles.container}>
            <StatusBar barStyle="light-content" translucent backgroundColor="transparent" />
            <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
                <View style={[styles.hero, { minHeight: heroMinHeight }]}>
                    <View {...fx('zoom')} style={StyleSheet.absoluteFill}>
                        <ImageBackground source={GATE_BG_IMAGE} style={StyleSheet.absoluteFill} imageStyle={styles.heroImage} resizeMode="cover" />
                    </View>
                    <LinearGradient
                        colors={['rgba(8, 7, 5, 0.7)', 'rgba(8, 7, 5, 0)']}
                        style={styles.topVignette}
                        pointerEvents="none"
                    />
                    {isWide && (
                        <LinearGradient
                            colors={[A('scrim', 94), A('scrim', 55), A('scrim', 0)]}
                            locations={[0, 0.45, 0.85]}
                            start={{ x: 0, y: 0 }}
                            end={{ x: 1, y: 0 }}
                            style={StyleSheet.absoluteFill}
                            pointerEvents="none"
                        />
                    )}
                    <LinearGradient
                        colors={[A('scrim', 0), A('scrim', isWide ? 20 : 45), A('scrim', 88), C.scrim]}
                        locations={[0.2, 0.46, 0.72, 1]}
                        style={StyleSheet.absoluteFill}
                        pointerEvents="none"
                    />

                    <View style={[styles.heroInner, isWide && styles.heroInnerWide]}>
                        <View style={styles.topRow}>
                            <Wordmark size={30} style={styles.onPhoto} />
                            <View style={styles.adultMark}>
                                <Text style={styles.adultText}>18+</Text>
                            </View>
                        </View>

                        <View style={[styles.heroCopy, isWide && styles.heroCopyWide]}>
                            <View {...fx('rise1')} style={styles.block}>
                                <TouchableOpacity
                                    {...fx('press')}
                                    style={styles.creatorRow}
                                    onPress={() => stories.length && openStory(0)}
                                    activeOpacity={0.85}
                                >
                                    <CreatorAvatar uri={creator.avatarUrl} size={42} ring={hasUnseen ? 'story' : 'seen'} />
                                    <View>
                                        <View style={styles.creatorNameRow}>
                                            <Text style={styles.creatorName}>{creator.username}</Text>
                                            <MaterialCommunityIcons name="check-decagram" size={14} color={C.mediaGold} />
                                        </View>
                                        <Text style={styles.creatorMeta}>
                                            {videos.length > 0
                                                ? en ? `${videos.length} posts · tap to see the stories` : `${videos.length} publications · touchez pour les stories`
                                                : en ? 'Creator' : 'Créatrice'}
                                        </Text>
                                    </View>
                                </TouchableOpacity>
                                <Text style={styles.eyebrow}>{en ? 'Exclusive private space' : 'Espace privé exclusif'}</Text>
                                <Text style={[styles.headline, isWide && styles.headlineWide]}>
                                    {en ? 'Step into ' : 'Entrez dans '}
                                    <Text style={[styles.headline, isWide && styles.headlineWide, styles.headlineAccent]}>
                                        {en ? 'Jojo’s private world' : 'l’univers privé de Jojo'}
                                    </Text>
                                </Text>
                            </View>

                            <View {...fx('rise2')} style={styles.block}>
                                <Text style={styles.subtitle}>
                                    {en
                                        ? 'Exclusive videos you won’t find anywhere else. Create your free account, then unlock everything in seconds.'
                                        : 'Des vidéos exclusives, introuvables ailleurs. Créez votre compte gratuit, puis débloquez tout en quelques secondes.'}
                                </Text>
                                <TouchableOpacity
                                    {...fx('press', 'sheen')}
                                    activeOpacity={0.9}
                                    onPress={() => openAuth('signup')}
                                    accessibilityRole="button"
                                    style={styles.cta}
                                >
                                    <Text style={styles.ctaTitle}>{en ? 'Create my account' : 'Créer mon compte'}</Text>
                                    <Feather name="arrow-right" size={18} color={C.onAccent} />
                                </TouchableOpacity>
                                <TouchableOpacity style={styles.signIn} onPress={() => openAuth('signin')} accessibilityRole="button">
                                    <Text style={styles.signInText}>{en ? 'I already have an account' : 'J’ai déjà un compte'}</Text>
                                </TouchableOpacity>
                            </View>

                            <View {...fx('rise3')} style={styles.benefits}>
                                {benefits.map((benefit) => (
                                    <View key={benefit} style={styles.benefit}>
                                        <View style={styles.benefitRule} />
                                        <Text style={styles.benefitText}>{benefit}</Text>
                                    </View>
                                ))}
                            </View>
                        </View>
                    </View>
                </View>

                <View style={[styles.sections, isWide && styles.sectionsWide]}>
                    {(preview.length > 0 || loading) && (
                        <View style={styles.previewSection}>
                            <Text style={styles.sectionEyebrow}>{en ? 'Behind the curtain' : 'Derrière le rideau'}</Text>
                            <Text style={styles.sectionTitle}>{en ? 'Latest posts' : 'Dernières publications'}</Text>
                            <Text style={styles.sectionSub}>
                                {en ? 'Public videos play for free. The others unlock with a plan.' : 'Les vidéos publiques sont gratuites. Les autres se débloquent avec une formule.'}
                            </Text>
                            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.strip}>
                                {preview.length === 0
                                    ? [0, 1, 2].map((key) => <Skeleton key={key} width={cardWidth} height={cardWidth * 1.35} radius={16} />)
                                    : strip.map((video) => (
                                        <TouchableOpacity
                                            key={video.id}
                                            {...fx('press')}
                                            style={[styles.card, { width: cardWidth, height: cardWidth * 1.35 }]}
                                            onPress={() => openPost(previewIds, previewIds.indexOf(video.id))}
                                            activeOpacity={0.9}
                                            accessibilityLabel={video.title}
                                        >
                                            {video.coverUrl ? (
                                                <Image
                                                    source={{ uri: video.coverUrl }}
                                                    style={StyleSheet.absoluteFill}
                                                    resizeMode="cover"
                                                    blurRadius={video.locked ? 14 : 0}
                                                />
                                            ) : (
                                                <LinearGradient colors={[C.mediaFrom, C.mediaTo]} style={StyleSheet.absoluteFill} />
                                            )}
                                            <LinearGradient colors={['rgba(8, 7, 5, 0.05)', 'rgba(8, 7, 5, 0.8)']} style={StyleSheet.absoluteFill} />
                                            {video.locked && <View {...fx('sheen')} pointerEvents="none" style={StyleSheet.absoluteFill} />}
                                            <View style={styles.cardCenter} pointerEvents="none">
                                                <View {...(video.locked ? fx('breathe') : {})} style={[styles.cardIcon, video.locked && styles.cardIconLocked]}>
                                                    <Feather name={video.locked ? 'lock' : video.mediaType === 'photo' ? 'image' : 'play'} size={18} color={video.locked ? C.mediaGold : '#ffffff'} />
                                                </View>
                                            </View>
                                            <View style={styles.cardChip}>
                                                <Text style={styles.cardChipText}>
                                                    {video.visibility === 'premium' ? 'Premium' : video.visibility === 'public' ? (en ? 'Free' : 'Gratuit') : en ? 'Members' : 'Membres'}
                                                </Text>
                                            </View>
                                        </TouchableOpacity>
                                    ))}
                            </ScrollView>
                            <TouchableOpacity style={styles.previewMore} onPress={() => openAuth('signup')}>
                                <Text style={styles.previewMoreText}>{en ? 'Sign up to see everything' : 'Inscrivez-vous pour tout voir'}</Text>
                                <Feather name="arrow-right" size={15} color={C.violet} />
                            </TouchableOpacity>
                        </View>
                    )}

                    <PlanTeaser onSelect={openPayment} isWide={isWide} />

                    <View style={styles.badgesRow}>
                        <View style={styles.badgeItem}>
                            <Feather name="lock" size={12} color={C.gold} />
                            <Text style={styles.badgeLabel}>{en ? 'Secure payment' : 'Paiement sécurisé'}</Text>
                        </View>
                        <View style={styles.badgeItem}>
                            <Feather name="smartphone" size={12} color={C.gold} />
                            <Text style={styles.badgeLabel}>Mobile Money</Text>
                        </View>
                        <View style={styles.badgeItem}>
                            <Feather name="zap" size={12} color={C.gold} />
                            <Text style={styles.badgeLabel}>{en ? 'Instant activation' : 'Activation immédiate'}</Text>
                        </View>
                    </View>
                </View>
            </ScrollView>
        </View>
    );
};

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: C.bg },
    scrollContent: { flexGrow: 1, paddingBottom: 40 },
    hero: { width: '100%', backgroundColor: C.scrim, overflow: 'hidden' },
    // On web, Image falls back to the asset's intrinsic size: pin it to the hero box.
    heroImage: { width: '100%', height: '100%' },
    topVignette: { position: 'absolute', top: 0, left: 0, right: 0, height: 150 },
    heroInner: {
        flex: 1,
        width: '100%',
        maxWidth: CONTENT_MAX_WIDTH,
        alignSelf: 'center',
        paddingHorizontal: 22,
        paddingTop: Platform.OS === 'ios' ? 56 : 18,
        paddingBottom: 26,
        justifyContent: 'space-between',
    },
    heroInnerWide: { paddingHorizontal: 40, paddingTop: 28, paddingBottom: 56 },
    topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    // Text laid over the photo stays light whatever the theme.
    onPhoto: { color: '#ffffff' },
    adultMark: {
        width: 36,
        height: 36,
        borderRadius: 18,
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 1,
        borderColor: 'rgba(255, 255, 255, 0.45)',
    },
    adultText: { color: '#ffffff', fontSize: 11, fontWeight: '600' },
    heroCopy: { width: '100%', maxWidth: 480, alignSelf: 'center', marginTop: 40, gap: 16 },
    heroCopyWide: { maxWidth: 560, alignSelf: 'flex-start' },
    block: { width: '100%' },
    creatorRow: { flexDirection: 'row', alignItems: 'center', gap: 11, marginBottom: 20, alignSelf: 'flex-start' },
    creatorNameRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
    creatorName: { color: '#ffffff', fontSize: 14, fontWeight: '600' },
    creatorMeta: { color: '#d8d2c6', fontSize: 12, marginTop: 1 },
    eyebrow: { ...TYPE.eyebrow, color: C.mediaGold, marginBottom: 10 },
    headline: { ...TYPE.hero, color: '#ffffff' },
    headlineWide: { fontSize: 60, lineHeight: 68 },
    headlineAccent: { color: C.mediaGold, fontStyle: 'italic', fontWeight: '500' },
    subtitle: { ...TYPE.body, color: '#e4dfd4', marginBottom: 20 },
    cta: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 10,
        minHeight: 54,
        borderRadius: 999,
        backgroundColor: C.accent,
    },
    ctaTitle: { color: C.onAccent, fontSize: 16, fontWeight: '700', letterSpacing: 0.3 },
    signIn: { alignSelf: 'center', paddingVertical: 12, paddingHorizontal: 16, marginTop: 4 },
    signInText: { color: '#ece7de', fontSize: 14, fontWeight: '500', textDecorationLine: 'underline' },
    benefits: { gap: 8 },
    benefit: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    benefitRule: { width: 18, height: 1, backgroundColor: C.mediaGold },
    benefitText: { color: '#d8d2c6', fontSize: 13 },
    sections: { width: '100%', maxWidth: 520, alignSelf: 'center', paddingHorizontal: 20, paddingTop: 22, gap: 40 },
    sectionsWide: { maxWidth: CONTENT_MAX_WIDTH, paddingHorizontal: 40, gap: 52 },
    previewSection: { width: '100%' },
    sectionEyebrow: { ...TYPE.eyebrow, color: C.gold, marginBottom: 8 },
    sectionTitle: { ...TYPE.display, color: C.strong },
    sectionSub: { color: C.muted, fontSize: 13, lineHeight: 20, marginTop: 6 },
    strip: { gap: 12, paddingTop: 18, paddingBottom: 14 },
    card: { borderRadius: 16, overflow: 'hidden', backgroundColor: C.raised },
    cardCenter: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center' },
    cardIcon: {
        width: 46,
        height: 46,
        borderRadius: 23,
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 1,
        borderColor: 'rgba(255, 255, 255, 0.5)',
        backgroundColor: 'rgba(8, 7, 5, 0.45)',
    },
    cardIconLocked: { borderColor: C.mediaGold },
    cardChip: {
        position: 'absolute',
        left: 10,
        bottom: 10,
        paddingHorizontal: 10,
        paddingVertical: 4,
        borderRadius: 999,
        borderWidth: 1,
        borderColor: 'rgba(255, 255, 255, 0.25)',
        backgroundColor: 'rgba(8, 7, 5, 0.6)',
    },
    cardChipText: { color: C.mediaGold, fontSize: 11, fontWeight: '600', letterSpacing: 0.5 },
    previewMore: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 10 },
    previewMoreText: { color: C.violet, fontSize: 14, fontWeight: '600' },
    badgesRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 16, flexWrap: 'wrap' },
    badgeItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    badgeLabel: { color: C.muted, fontSize: 11 },
});
