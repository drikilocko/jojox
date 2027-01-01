// Landing for signed-out visitors: hero, sign up / sign in, a preview of the posts and the plans.
import React, { useEffect, useRef } from 'react';
import {
    View,
    TouchableOpacity,
    StyleSheet,
    ImageBackground,
    StatusBar,
    Platform,
    ScrollView,
    Animated,
    Easing,
    useWindowDimensions,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Feather, MaterialCommunityIcons } from '@expo/vector-icons';
import { LocalizedText as Text, useLanguage } from '../context/LanguageContext';
import { useVip } from '../context/VipContext';
import { useSocial } from '../context/SocialContext';
import { GATE_BG_IMAGE } from '../data/media';
import { PlanTeaser } from '../components/home/PlanTeaser';
import { PostGrid } from '../components/social/PostGrid';
import { CreatorAvatar } from '../components/social/Avatar';

// The native driver is not available on web: Animated falls back to JS there.
const USE_NATIVE_DRIVER = Platform.OS !== 'web';
const WIDE_BREAKPOINT = 768;
const CONTENT_MAX_WIDTH = 1080;
const PREVIEW_COUNT = 9;

export const GateScreen: React.FC = () => {
    const { openAuth, openPayment, linkError } = useVip();
    const { videos, openPost, creator, stories, seenStories, openStory } = useSocial();
    const { language } = useLanguage();
    const { width: windowWidth, height: windowHeight } = useWindowDimensions();
    const isWide = windowWidth >= WIDE_BREAKPOINT;
    const en = language === 'en';

    // A confirmation / reset link that failed lands here: show it on the sign-in screen.
    useEffect(() => {
        if (linkError) openAuth('signin');
    }, [linkError, openAuth]);

    // Entrance animation: four groups that fade in and slide up one after another.
    const entrance = useRef([0, 1, 2, 3].map(() => new Animated.Value(0))).current;
    // Gentle, endless pulse on the main call to action.
    const pulse = useRef(new Animated.Value(0)).current;

    useEffect(() => {
        Animated.stagger(
            140,
            entrance.map((value) => Animated.timing(value, {
                toValue: 1,
                duration: 650,
                easing: Easing.out(Easing.cubic),
                useNativeDriver: USE_NATIVE_DRIVER,
            })),
        ).start();

        const pulseLoop = Animated.loop(
            Animated.sequence([
                Animated.timing(pulse, { toValue: 1, duration: 1400, easing: Easing.inOut(Easing.sin), useNativeDriver: USE_NATIVE_DRIVER }),
                Animated.timing(pulse, { toValue: 0, duration: 1400, easing: Easing.inOut(Easing.sin), useNativeDriver: USE_NATIVE_DRIVER }),
            ]),
        );
        pulseLoop.start();
        return () => pulseLoop.stop();
    }, [entrance, pulse]);

    const entranceStyle = (index: number) => ({
        opacity: entrance[index],
        transform: [{
            translateY: entrance[index].interpolate({ inputRange: [0, 1], outputRange: [24, 0] }),
        }],
    });
    const ctaScale = pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.025] });
    const ctaGlowOpacity = pulse.interpolate({ inputRange: [0, 1], outputRange: [0.25, 0.75] });

    const heroMinHeight = isWide
        ? Math.min(Math.max(windowHeight * 0.86, 560), 820)
        : Math.max(windowHeight * 0.88, 600);

    const benefits: { icon: React.ComponentProps<typeof Feather>['name']; label: string }[] = [
        { icon: 'film', label: en ? 'New videos every week' : 'Nouvelles vidéos chaque semaine' },
        { icon: 'heart', label: en ? 'Like, comment, save' : 'Aimez, commentez, enregistrez' },
        { icon: 'message-circle', label: en ? 'Private messages with Jojo' : 'Messages privés avec Jojo' },
        { icon: 'smartphone', label: en ? 'Mobile Money payment' : 'Paiement Mobile Money' },
    ];

    const preview = videos.slice(0, PREVIEW_COUNT);
    const hasUnseen = stories.some((story) => !seenStories.has(story.id));

    return (
        <View style={styles.container}>
            <StatusBar barStyle="light-content" translucent backgroundColor="transparent" />
            <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
                <ImageBackground
                    source={GATE_BG_IMAGE}
                    style={[styles.hero, { minHeight: heroMinHeight }]}
                    imageStyle={styles.heroImage}
                    resizeMode="cover"
                >
                    <LinearGradient
                        colors={['rgba(5, 7, 15, 0.75)', 'rgba(5, 7, 15, 0.1)', 'transparent']}
                        style={styles.topVignette}
                        pointerEvents="none"
                    />
                    {isWide && (
                        <LinearGradient
                            colors={['rgba(7, 9, 15, 0.92)', 'rgba(7, 9, 15, 0.55)', 'transparent']}
                            locations={[0, 0.5, 1]}
                            start={{ x: 0, y: 0 }}
                            end={{ x: 1, y: 0 }}
                            style={StyleSheet.absoluteFill}
                            pointerEvents="none"
                        />
                    )}
                    <LinearGradient
                        colors={[
                            'transparent',
                            isWide ? 'rgba(7, 9, 15, 0.35)' : 'rgba(7, 9, 15, 0.6)',
                            'rgba(7, 9, 15, 0.85)',
                            'rgba(7, 9, 15, 0.96)',
                            '#07090f',
                        ]}
                        locations={[0, 0.3, 0.55, 0.8, 1]}
                        style={[styles.bottomShadowGradient, { height: heroMinHeight * (isWide ? 0.6 : 1) }]}
                        pointerEvents="none"
                    />

                    <View style={[styles.heroInner, isWide && styles.heroInnerWide]}>
                        <Animated.View style={[styles.heroHeader, isWide && styles.alignStart, entranceStyle(0)]}>
                            <View style={styles.brandBadge}>
                                <Feather name="shield" size={14} color="#a78bfa" />
                                <Text style={styles.brandBadgeText}>{en ? 'EXCLUSIVE PRIVATE SPACE' : 'ESPACE PRIVÉ EXCLUSIF'}</Text>
                            </View>
                        </Animated.View>

                        <View style={[styles.heroCopy, isWide && styles.heroCopyWide]}>
                            <Animated.View style={entranceStyle(0)}>
                                <TouchableOpacity
                                    style={styles.creatorRow}
                                    onPress={() => stories.length && openStory(0)}
                                    activeOpacity={0.85}
                                >
                                    <CreatorAvatar uri={creator.avatarUrl} size={44} ring={hasUnseen ? 'story' : 'seen'} />
                                    <View>
                                        <View style={styles.creatorNameRow}>
                                            <Text style={styles.creatorName}>{creator.username}</Text>
                                            <MaterialCommunityIcons name="star-four-points" size={12} color="#fde68a" />
                                        </View>
                                        <Text style={styles.creatorMeta}>
                                            {videos.length > 0
                                                ? en ? `${videos.length} posts · tap to see the stories` : `${videos.length} publications · touchez pour les stories`
                                                : en ? 'Creator' : 'Créatrice'}
                                        </Text>
                                    </View>
                                </TouchableOpacity>
                                <Text style={[styles.headline, isWide && styles.headlineWide]}>
                                    {en ? 'Step into ' : 'Entrez dans '}
                                    <Text style={[styles.headline, isWide && styles.headlineWide, styles.headlineAccent]}>
                                        {en ? 'Jojo’s private world' : 'l’univers privé de Jojo'}
                                    </Text>
                                </Text>
                            </Animated.View>

                            <Animated.View style={entranceStyle(1)}>
                                <Text style={[styles.subtitle, isWide && styles.subtitleWide]}>
                                    {en
                                        ? 'Exclusive videos you won’t find anywhere else. Create your free account, then unlock everything in seconds.'
                                        : 'Des vidéos exclusives, introuvables ailleurs. Créez votre compte gratuit, puis débloquez tout en quelques secondes.'}
                                </Text>

                                <Animated.View style={[styles.ctaWrapper, { transform: [{ scale: ctaScale }] }]}>
                                    <Animated.View pointerEvents="none" style={[styles.ctaGlow, { opacity: ctaGlowOpacity }]} />
                                    <TouchableOpacity activeOpacity={0.85} onPress={() => openAuth('signup')} accessibilityRole="button">
                                        <LinearGradient
                                            colors={['#8b5cf6', '#6d28d9']}
                                            start={{ x: 0, y: 0 }}
                                            end={{ x: 1, y: 1 }}
                                            style={styles.ctaButton}
                                        >
                                            <View style={styles.buyIconWrapper}>
                                                <Feather name="user-plus" size={21} color="#ffffff" />
                                            </View>
                                            <View style={styles.buyTextWrapper}>
                                                <Text style={styles.ctaTitle}>{en ? 'Create my account' : 'Créer mon compte'}</Text>
                                                <Text style={styles.ctaSubtitle}>
                                                    {en ? 'Free • then choose your plan' : 'Gratuit • puis choisissez votre formule'}
                                                </Text>
                                            </View>
                                            <Feather name="chevron-right" size={22} color="#ffffff" />
                                        </LinearGradient>
                                    </TouchableOpacity>
                                </Animated.View>

                                <View style={[styles.secondaryRow, !isWide && styles.secondaryRowStacked]}>
                                    <TouchableOpacity
                                        style={[styles.signInButton, isWide && styles.secondaryButtonWide]}
                                        onPress={() => openAuth('signin')}
                                        accessibilityRole="button"
                                    >
                                        <Feather name="log-in" size={16} color="#e2e8f0" />
                                        <Text style={styles.signInText}>{en ? 'I already have an account' : 'J’ai déjà un compte'}</Text>
                                    </TouchableOpacity>
                                </View>
                            </Animated.View>

                            <Animated.View style={[styles.benefitsRow, isWide && styles.alignStart, entranceStyle(2)]}>
                                {benefits.map((benefit) => (
                                    <View key={benefit.icon} style={styles.benefitChip}>
                                        <Feather name={benefit.icon} size={13} color="#c4b5fd" />
                                        <Text style={styles.benefitText}>{benefit.label}</Text>
                                    </View>
                                ))}
                            </Animated.View>
                        </View>
                    </View>
                </ImageBackground>

                <Animated.View style={[styles.sections, isWide && styles.sectionsWide, entranceStyle(3)]}>
                    {preview.length > 0 && (
                        <View style={styles.previewSection}>
                            <View style={styles.previewHead}>
                                <View style={{ flex: 1 }}>
                                    <Text style={styles.previewTitle}>{en ? 'Latest posts' : 'Dernières publications'}</Text>
                                    <Text style={styles.previewSub}>
                                        {en ? 'Public videos play for free. The others unlock with a plan.' : 'Les vidéos publiques sont gratuites. Les autres se débloquent avec une formule.'}
                                    </Text>
                                </View>
                            </View>
                            <View style={[styles.previewGrid, isWide && { maxWidth: 720, alignSelf: 'center', width: '100%' }]}>
                                <PostGrid videos={preview} onOpen={(index) => openPost(preview.map((video) => video.id), index)} />
                            </View>
                            <TouchableOpacity style={styles.previewMore} onPress={() => openAuth('signup')}>
                                <Feather name="play-circle" size={16} color="#c4b5fd" />
                                <Text style={styles.previewMoreText}>{en ? 'Sign up to see everything' : 'Inscrivez-vous pour tout voir'}</Text>
                            </TouchableOpacity>
                        </View>
                    )}

                    <PlanTeaser onSelect={openPayment} isWide={isWide} />

                    <View style={styles.badgesRow}>
                        <View style={styles.badgeItem}>
                            <Feather name="lock" size={12} color="#10b981" />
                            <Text style={styles.badgeLabel}>{en ? 'Secure payment' : 'Paiement sécurisé'}</Text>
                        </View>
                        <View style={styles.badgeItem}>
                            <View style={[styles.badgeDot, { backgroundColor: '#3b82f6' }]} />
                            <Text style={styles.badgeLabel}>Mobile Money</Text>
                        </View>
                        <View style={styles.badgeItem}>
                            <Feather name="zap" size={12} color="#a78bfa" />
                            <Text style={styles.badgeLabel}>{en ? 'Instant activation' : 'Activation immédiate'}</Text>
                        </View>
                    </View>
                </Animated.View>
            </ScrollView>
        </View>
    );
};

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#07090f',
    },
    contentWrapper: {
        flex: 1,
    },
    scrollContent: {
        flexGrow: 1,
        paddingBottom: 36,
    },
    hero: {
        width: '100%',
        backgroundColor: '#07090f',
        overflow: 'hidden',
    },
    heroImage: {
        // On web, Image falls back to the asset's intrinsic size: pin it to the hero box.
        width: '100%',
        height: '100%',
    },
    topVignette: {
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        height: 160,
    },
    bottomShadowGradient: {
        position: 'absolute',
        left: 0,
        right: 0,
        bottom: 0,
    },
    heroInner: {
        flex: 1,
        width: '100%',
        maxWidth: CONTENT_MAX_WIDTH,
        alignSelf: 'center',
        paddingHorizontal: 20,
        paddingTop: Platform.OS === 'ios' ? 60 : 40,
        paddingBottom: 28,
        justifyContent: 'space-between',
    },
    heroInnerWide: {
        paddingHorizontal: 40,
        paddingBottom: 56,
    },
    heroHeader: {
        alignItems: 'center',
    },
    alignStart: {
        alignItems: 'flex-start',
        justifyContent: 'flex-start',
    },
    brandBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        backgroundColor: 'rgba(15, 23, 42, 0.75)',
        borderWidth: 1,
        borderColor: 'rgba(167, 139, 250, 0.3)',
        paddingHorizontal: 14,
        paddingVertical: 7,
        borderRadius: 20,
    },
    brandBadgeText: {
        color: '#e2e8f0',
        fontSize: 11,
        fontWeight: '700',
        letterSpacing: 1.2,
    },
    heroCopy: {
        width: '100%',
        maxWidth: 520,
        alignSelf: 'center',
        marginTop: 32,
    },
    heroCopyWide: {
        maxWidth: 580,
        alignSelf: 'flex-start',
    },
    headline: {
        color: '#ffffff',
        fontSize: 34,
        lineHeight: 40,
        fontWeight: '900',
        textAlign: 'left',
    },
    headlineWide: {
        fontSize: 54,
        lineHeight: 62,
    },
    headlineAccent: {
        color: '#c4b5fd',
    },
    subtitle: {
        color: '#cbd5e1',
        fontSize: 15,
        lineHeight: 22,
        fontWeight: '500',
        marginTop: 12,
        marginBottom: 20,
    },
    subtitleWide: {
        fontSize: 18,
        lineHeight: 27,
        marginTop: 16,
        marginBottom: 28,
    },
    ctaWrapper: {
        width: '100%',
    },
    ctaGlow: {
        position: 'absolute',
        top: -6,
        left: -6,
        right: -6,
        bottom: -6,
        borderRadius: 24,
        backgroundColor: 'rgba(139, 92, 246, 0.45)',
    },
    ctaButton: {
        flexDirection: 'row',
        alignItems: 'center',
        borderRadius: 18,
        paddingVertical: 15,
        paddingHorizontal: 14,
        borderWidth: 1,
        borderColor: 'rgba(221, 214, 254, 0.45)',
        shadowColor: '#8b5cf6',
        shadowOpacity: 0.6,
        shadowRadius: 18,
        shadowOffset: { width: 0, height: 8 },
        elevation: 8,
    },
    buyIconWrapper: {
        width: 44,
        height: 44,
        borderRadius: 12,
        backgroundColor: 'rgba(255, 255, 255, 0.16)',
        alignItems: 'center',
        justifyContent: 'center',
        marginRight: 12,
    },
    buyTextWrapper: {
        flex: 1,
    },
    ctaTitle: {
        color: '#ffffff',
        fontSize: 15,
        fontWeight: '800',
    },
    ctaSubtitle: {
        color: '#ede9fe',
        fontSize: 11,
        marginTop: 3,
        opacity: 0.85,
    },
    secondaryRow: {
        flexDirection: 'row',
        gap: 10,
        marginTop: 14,
    },
    secondaryRowStacked: {
        flexDirection: 'column',
    },
    secondaryButtonWide: {
        flex: 1,
    },
    freePreviewButton: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        borderWidth: 1,
        borderColor: 'rgba(196, 181, 253, 0.45)',
        borderRadius: 12,
        paddingVertical: 12,
        paddingHorizontal: 12,
        backgroundColor: 'rgba(15, 23, 42, 0.7)',
    },
    freePreviewText: {
        color: '#ddd6fe',
        fontSize: 13,
        fontWeight: '700',
    },
    signInButton: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        borderWidth: 1,
        borderColor: 'rgba(148, 163, 184, 0.3)',
        borderRadius: 12,
        paddingVertical: 12,
        paddingHorizontal: 12,
        backgroundColor: 'rgba(15, 23, 42, 0.55)',
    },
    signInText: {
        color: '#e2e8f0',
        fontSize: 13,
        fontWeight: '700',
    },
    benefitsRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        justifyContent: 'center',
        gap: 8,
        marginTop: 20,
    },
    benefitChip: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        backgroundColor: 'rgba(139, 92, 246, 0.12)',
        borderColor: 'rgba(167, 139, 250, 0.3)',
        borderWidth: 1,
        borderRadius: 999,
        paddingHorizontal: 11,
        paddingVertical: 6,
    },
    benefitText: {
        color: '#e2e8f0',
        fontSize: 11,
        fontWeight: '600',
    },
    sections: {
        width: '100%',
        maxWidth: 520,
        alignSelf: 'center',
        paddingHorizontal: 20,
        paddingTop: 12,
        gap: 28,
    },
    sectionsWide: {
        maxWidth: CONTENT_MAX_WIDTH,
        paddingHorizontal: 40,
        paddingTop: 8,
        gap: 36,
    },
    errorBox: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        marginTop: 10,
        paddingHorizontal: 4,
    },
    errorText: {
        color: '#f87171',
        fontSize: 12,
        fontWeight: '500',
        flex: 1,
    },
    badgesRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 14,
        flexWrap: 'wrap',
    },
    badgeItem: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
    },
    badgeDot: {
        width: 7,
        height: 7,
        borderRadius: 4,
    },
    badgeLabel: {
        color: '#94a3b8',
        fontSize: 11,
        fontWeight: '600',
    },
    creatorRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        marginBottom: 14,
    },
    creatorNameRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
    },
    creatorName: {
        color: '#ffffff',
        fontSize: 15,
        fontWeight: '800',
    },
    creatorMeta: {
        color: '#cbd5e1',
        fontSize: 12,
        marginTop: 1,
    },
    previewSection: {
        width: '100%',
        gap: 12,
    },
    previewHead: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
    },
    previewTitle: {
        color: '#ffffff',
        fontSize: 22,
        fontWeight: '800',
    },
    previewSub: {
        color: '#94a3b8',
        fontSize: 13,
        marginTop: 2,
    },
    previewGrid: {
        borderRadius: 14,
        overflow: 'hidden',
    },
    previewMore: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        paddingVertical: 13,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: 'rgba(196, 181, 253, 0.45)',
        backgroundColor: 'rgba(15, 23, 42, 0.7)',
    },
    previewMoreText: {
        color: '#ddd6fe',
        fontSize: 14,
        fontWeight: '700',
    },
});

