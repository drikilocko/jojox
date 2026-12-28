import React, { useEffect, useRef, useState } from 'react';
import {
    View,
    TouchableOpacity,
    StyleSheet,
    ImageBackground,
    StatusBar,
    KeyboardAvoidingView,
    Platform,
    ScrollView,
    ActivityIndicator,
    Animated,
    Easing,
    useWindowDimensions,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Feather, MaterialCommunityIcons } from '@expo/vector-icons';
import { LocalizedText as Text, LocalizedTextInput as TextInput, useLanguage } from '../context/LanguageContext';
import { useVip } from '../context/VipContext';
import {
    getSavedAccessCode,
    getPaidAccessExpiry,
    getPendingSasPayPayment,
    redeemAccessCode,
    SavedAccessCode,
} from '../lib/access';
import { copyAccessCode, downloadAccessCode } from '../lib/accessCodeFiles';
import { GATE_BG_IMAGE } from '../data/media';
import { PlanTeaser } from '../components/home/PlanTeaser';

// The native driver is not available on web: Animated falls back to JS there.
const USE_NATIVE_DRIVER = Platform.OS !== 'web';
const WIDE_BREAKPOINT = 768;
const CONTENT_MAX_WIDTH = 1080;

export const GateScreen: React.FC = () => {
    const { navigateTo, setPaymentPlan } = useVip();
    const { language } = useLanguage();
    const [error, setError] = useState<string | null>(null);
    const [hasPaidAccess, setHasPaidAccess] = useState(false);
    const [hasPendingPayment, setHasPendingPayment] = useState(false);
    const [checkingAccess, setCheckingAccess] = useState(true);
    const [accessCode, setAccessCode] = useState('');
    const [redeemingCode, setRedeemingCode] = useState(false);
    const [savedAccessCode, setSavedAccessCode] = useState<SavedAccessCode | null>(null);

    useEffect(() => {
        let mounted = true;
        Promise.all([getPaidAccessExpiry(), getPendingSasPayPayment(), getSavedAccessCode()])
            .then(([expiry, pendingPayment, savedCode]) => {
                if (!mounted) return;
                setHasPaidAccess(expiry !== null);
                setHasPendingPayment(pendingPayment !== null);
                setSavedAccessCode(savedCode);
            })
            .catch((accessError: unknown) => {
                console.error('Unable to verify saved payment access.', accessError);
                if (mounted) setError('Impossible de vérifier votre accès enregistré.');
            })
            .finally(() => {
                if (mounted) setCheckingAccess(false);
            });

        return () => {
            mounted = false;
        };
    }, []);

    const handleAccess = () => {
        setError(null);
        navigateTo(hasPaidAccess ? 'video' : 'quick-payment');
    };

    const handleRedeemCode = async () => {
        if (!accessCode.trim()) {
            setError('Saisissez votre code d’accès.');
            return;
        }

        setRedeemingCode(true);
        setError(null);
        try {
            const expiry = await redeemAccessCode(accessCode);
            if (expiry === null) {
                setError('Ce code est invalide, expiré ou déjà utilisé sur un autre appareil.');
                return;
            }

            setAccessCode('');
            setHasPaidAccess(true);
            navigateTo('video');
        } catch (redemptionError: unknown) {
            console.error('Unable to redeem the VIP access code.', redemptionError);
            setError('Impossible de vérifier le code. Vérifiez votre connexion et réessayez.');
        } finally {
            setRedeemingCode(false);
        }
    };

    const handleCopyCode = async () => {
        if (!savedAccessCode) return;
        try {
            await copyAccessCode(savedAccessCode.code);
            setError('Code copié.');
        } catch (copyError: unknown) {
            console.error('Unable to copy the VIP access code.', copyError);
            setError('Impossible de copier le code.');
        }
    };

    const handleDownloadCode = async () => {
        if (!savedAccessCode) return;
        try {
            await downloadAccessCode(savedAccessCode.code);
            setError(null);
        } catch (downloadError: unknown) {
            console.error('Unable to save the VIP access code.', downloadError);
            setError('Impossible de télécharger le code sur cet appareil.');
        }
    };

    const { width: windowWidth, height: windowHeight } = useWindowDimensions();
    const isWide = windowWidth >= WIDE_BREAKPOINT;
    const en = language === 'en';

    const scrollRef = useRef<ScrollView>(null);
    const [sectionsY, setSectionsY] = useState(0);
    const [codeCardY, setCodeCardY] = useState(0);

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
                Animated.timing(pulse, {
                    toValue: 1,
                    duration: 1400,
                    easing: Easing.inOut(Easing.sin),
                    useNativeDriver: USE_NATIVE_DRIVER,
                }),
                Animated.timing(pulse, {
                    toValue: 0,
                    duration: 1400,
                    easing: Easing.inOut(Easing.sin),
                    useNativeDriver: USE_NATIVE_DRIVER,
                }),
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

    const scrollToCode = () => {
        scrollRef.current?.scrollTo({ y: Math.max(0, sectionsY + codeCardY - 16), animated: true });
    };

    const heroMinHeight = isWide
        ? Math.min(Math.max(windowHeight * 0.86, 560), 820)
        : Math.max(windowHeight * 0.88, 600);

    const benefits: { icon: React.ComponentProps<typeof Feather>['name']; label: string }[] = [
        { icon: 'film', label: en ? 'New videos every week' : 'Nouvelles vidéos chaque semaine' },
        { icon: 'zap', label: en ? 'Instant access' : 'Accès immédiat' },
        { icon: 'smartphone', label: en ? 'Secure Mobile Money payment' : 'Paiement Mobile Money sécurisé' },
    ];

    return (
        <View style={styles.container}>
            <StatusBar barStyle="light-content" translucent backgroundColor="transparent" />

            <KeyboardAvoidingView
                behavior={Platform.OS === 'ios' ? 'padding' : undefined}
                style={styles.contentWrapper}
            >
                <ScrollView
                    ref={scrollRef}
                    contentContainerStyle={styles.scrollContent}
                    keyboardShouldPersistTaps="handled"
                    showsVerticalScrollIndicator={false}
                >
                    {/* HERO : image plein cadre + dégradés */}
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
                                    <Text style={styles.brandBadgeText}>ESPACE PRIVÉ EXCLUSIF</Text>
                                </View>
                            </Animated.View>

                            <View style={[styles.heroCopy, isWide && styles.heroCopyWide]}>
                                <Animated.View style={entranceStyle(0)}>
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
                                            ? 'Exclusive videos you won’t find anywhere else. Unlock your access in seconds.'
                                            : 'Des vidéos exclusives, introuvables ailleurs. Débloquez votre accès en quelques secondes.'}
                                    </Text>

                                    {(hasPaidAccess || hasPendingPayment) && (
                                        <View style={styles.statusPill}>
                                            <View style={[styles.statusDot, { backgroundColor: hasPaidAccess ? '#10b981' : '#f59e0b' }]} />
                                            <Text style={styles.statusText}>
                                                {hasPaidAccess
                                                    ? 'Votre abonnement est actif.'
                                                    : 'Un paiement est en attente de vérification.'}
                                            </Text>
                                        </View>
                                    )}

                                    {/* CTA principal avec halo pulsé */}
                                    <Animated.View style={[styles.ctaWrapper, { transform: [{ scale: ctaScale }] }]}>
                                        <Animated.View
                                            pointerEvents="none"
                                            style={[styles.ctaGlow, { opacity: ctaGlowOpacity }]}
                                        />
                                        <TouchableOpacity
                                            activeOpacity={0.85}
                                            onPress={handleAccess}
                                            disabled={checkingAccess}
                                            accessibilityRole="button"
                                        >
                                            <LinearGradient
                                                colors={['#8b5cf6', '#6d28d9']}
                                                start={{ x: 0, y: 0 }}
                                                end={{ x: 1, y: 1 }}
                                                style={styles.buyCodeButton}
                                            >
                                                <View style={styles.buyIconWrapper}>
                                                    <MaterialCommunityIcons name="credit-card-fast-outline" size={22} color="#ffffff" />
                                                </View>
                                                <View style={styles.buyTextWrapper}>
                                                    <Text style={styles.buyCodeTitle}>
                                                        {checkingAccess
                                                            ? 'Vérification de l’accès...'
                                                            : hasPaidAccess
                                                                ? 'Reprendre mes vidéos'
                                                                : hasPendingPayment
                                                                    ? 'Vérifier mon paiement'
                                                                    : language === 'en'
                                                                        ? 'Pay and get access • $50 / month'
                                                                        : 'Payer et accéder • 30 500 FCFA / mois'}
                                                    </Text>
                                                    <Text style={styles.buyCodeSubtitle}>
                                                        Accès 30 jours après confirmation • Mobile Money
                                                    </Text>
                                                </View>
                                                {checkingAccess ? (
                                                    <ActivityIndicator color="#ffffff" size="small" />
                                                ) : (
                                                    <Feather name="chevron-right" size={22} color="#ffffff" />
                                                )}
                                            </LinearGradient>
                                        </TouchableOpacity>
                                    </Animated.View>

                                    <View style={[styles.secondaryRow, !isWide && styles.secondaryRowStacked]}>
                                        <TouchableOpacity
                                            style={[styles.freePreviewButton, isWide && styles.secondaryButtonWide]}
                                            onPress={() => navigateTo('free-preview')}
                                            accessibilityRole="button"
                                        >
                                            <Feather name="play-circle" size={16} color="#c4b5fd" />
                                            <Text style={styles.freePreviewText}>
                                                {language === 'en' ? 'Try for free · Public videos' : 'Essayer gratuitement · vidéos publiques'}
                                            </Text>
                                        </TouchableOpacity>
                                        <TouchableOpacity
                                            style={[
                                                styles.haveCodeButton,
                                                isWide && styles.secondaryButtonWide,
                                                savedAccessCode !== null && styles.haveCodeButtonActive,
                                            ]}
                                            onPress={scrollToCode}
                                            accessibilityRole="button"
                                        >
                                            <Feather name="key" size={15} color="#e2e8f0" />
                                            <Text style={styles.haveCodeText}>
                                                {en ? 'I already have a code' : 'J’ai déjà un code'}
                                            </Text>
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

                    {/* SECTIONS SOUS LE HERO */}
                    <Animated.View
                        style={[styles.sections, isWide && styles.sectionsWide, entranceStyle(3)]}
                        onLayout={(event) => setSectionsY(event.nativeEvent.layout.y)}
                    >
                        <PlanTeaser
                            onSelect={(plan) => {
                                setPaymentPlan(plan);
                                navigateTo('quick-payment');
                            }}
                            isWide={isWide}
                        />

                        <View
                            style={[styles.codeCard, isWide && styles.codeCardWide]}
                            onLayout={(event) => setCodeCardY(event.nativeEvent.layout.y)}
                        >
                            {savedAccessCode && (
                                <View style={styles.savedCodeCard}>
                                    <Text style={styles.savedCodeLabel}>Votre code d’accès</Text>
                                    <Text selectable style={styles.savedCodeValue}>{savedAccessCode.code}</Text>
                                    <Text style={styles.savedCodeExpiry}>
                                        {language === 'en' ? 'Valid until' : 'Valable jusqu’au'}{' '}
                                        {new Date(savedAccessCode.expiresAt).toLocaleDateString(language === 'en' ? 'en-US' : 'fr-FR')}
                                    </Text>
                                    <View style={styles.codeActions}>
                                        <TouchableOpacity style={styles.codeActionButton} onPress={handleCopyCode}>
                                            <Feather name="copy" size={14} color="#ffffff" />
                                            <Text style={styles.codeActionText}>Copier</Text>
                                        </TouchableOpacity>
                                        <TouchableOpacity style={styles.codeActionButton} onPress={handleDownloadCode}>
                                            <Feather name="download" size={14} color="#ffffff" />
                                            <Text style={styles.codeActionText}>Télécharger</Text>
                                        </TouchableOpacity>
                                    </View>
                                </View>
                            )}

                            {savedAccessCode && !hasPaidAccess && (
                                <Text style={styles.noCodePrompt}>
                                    {language === 'en'
                                        ? 'Your session expired after 10 minutes of inactivity. Enter your code again to continue.'
                                        : 'Votre session a expiré après 10 minutes sans activité. Saisissez à nouveau votre code pour continuer.'}
                                </Text>
                            )}

                            <View style={styles.codeEntry}>
                                <View style={styles.codeEntryHeader}>
                                    <View style={styles.codeEntryIcon}>
                                        <Feather name="key" size={15} color="#c4b5fd" />
                                    </View>
                                    <Text style={styles.codeEntryLabel}>Vous avez un code d’accès ?</Text>
                                </View>
                                <TextInput
                                    style={styles.codeInput}
                                    value={accessCode}
                                    onChangeText={setAccessCode}
                                    placeholder="Saisissez votre code"
                                    placeholderTextColor="#64748b"
                                    autoCapitalize="none"
                                    autoCorrect={false}
                                    editable={!redeemingCode}
                                    returnKeyType="done"
                                    onSubmitEditing={handleRedeemCode}
                                />
                                <TouchableOpacity
                                    style={[styles.redeemButton, redeemingCode && styles.redeemButtonDisabled]}
                                    onPress={handleRedeemCode}
                                    disabled={redeemingCode}
                                >
                                    {redeemingCode
                                        ? <ActivityIndicator size="small" color="#ffffff" />
                                        : <Text style={styles.redeemButtonText}>Activer mon code</Text>}
                                </TouchableOpacity>
                            </View>

                            {error && (
                                <View style={styles.errorBox}>
                                    <Feather name="alert-circle" size={14} color="#f87171" />
                                    <Text style={styles.errorText}>{error}</Text>
                                </View>
                            )}
                        </View>

                        {/* Badges de paiement sécurisé */}
                        <View style={styles.badgesRow}>
                            <View style={styles.badgeItem}>
                                <Feather name="lock" size={12} color="#10b981" />
                                <Text style={styles.badgeLabel}>{en ? 'Secure payment' : 'Paiement sécurisé'}</Text>
                            </View>
                            <View style={styles.badgeItem}>
                                <View style={[styles.badgeDot, { backgroundColor: '#3b82f6' }]} />
                                <Text style={styles.badgeLabel}>
                                    {language === 'en' ? 'Available methods' : 'Moyens disponibles'}
                                </Text>
                            </View>
                            <View style={styles.badgeItem}>
                                <Feather name="zap" size={12} color="#a78bfa" />
                                <Text style={styles.badgeLabel}>Accès Immédiat</Text>
                            </View>
                        </View>
                    </Animated.View>
                </ScrollView>
            </KeyboardAvoidingView>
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
    statusPill: {
        flexDirection: 'row',
        alignItems: 'center',
        alignSelf: 'flex-start',
        gap: 8,
        backgroundColor: 'rgba(15, 23, 42, 0.8)',
        borderColor: 'rgba(148, 163, 184, 0.25)',
        borderWidth: 1,
        borderRadius: 999,
        paddingHorizontal: 12,
        paddingVertical: 6,
        marginBottom: 14,
    },
    statusDot: {
        width: 8,
        height: 8,
        borderRadius: 4,
    },
    statusText: {
        color: '#e2e8f0',
        fontSize: 12,
        fontWeight: '600',
        flexShrink: 1,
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
    buyCodeButton: {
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
    buyCodeTitle: {
        color: '#ffffff',
        fontSize: 15,
        fontWeight: '800',
    },
    buyCodeSubtitle: {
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
    haveCodeButton: {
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
    haveCodeButtonActive: {
        borderColor: 'rgba(16, 185, 129, 0.55)',
    },
    haveCodeText: {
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
    codeCard: {
        width: '100%',
        backgroundColor: 'rgba(15, 23, 42, 0.75)',
        borderColor: 'rgba(148, 163, 184, 0.18)',
        borderWidth: 1,
        borderRadius: 18,
        padding: 16,
    },
    codeCardWide: {
        maxWidth: 560,
        alignSelf: 'center',
        padding: 22,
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
    noCodePrompt: {
        color: '#cbd5e1',
        fontSize: 13,
        fontWeight: '500',
        marginBottom: 12,
        textAlign: 'center',
    },
    savedCodeCard: {
        width: '100%',
        backgroundColor: 'rgba(16, 185, 129, 0.1)',
        borderColor: 'rgba(16, 185, 129, 0.35)',
        borderWidth: 1,
        borderRadius: 12,
        padding: 14,
        marginBottom: 16,
        alignItems: 'center',
    },
    savedCodeLabel: {
        color: '#a7f3d0',
        fontSize: 12,
        fontWeight: '700',
    },
    savedCodeValue: {
        color: '#ffffff',
        fontSize: 20,
        fontWeight: '800',
        letterSpacing: 1,
        marginTop: 6,
    },
    savedCodeExpiry: {
        color: '#94a3b8',
        fontSize: 11,
        marginTop: 4,
    },
    codeActions: {
        flexDirection: 'row',
        gap: 10,
        marginTop: 12,
    },
    codeActionButton: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        backgroundColor: 'rgba(139, 92, 246, 0.7)',
        borderRadius: 8,
        paddingHorizontal: 12,
        paddingVertical: 8,
    },
    codeActionText: {
        color: '#ffffff',
        fontSize: 12,
        fontWeight: '700',
    },
    codeEntry: {
        width: '100%',
    },
    codeEntryHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        marginBottom: 12,
    },
    codeEntryIcon: {
        width: 30,
        height: 30,
        borderRadius: 9,
        backgroundColor: 'rgba(139, 92, 246, 0.15)',
        alignItems: 'center',
        justifyContent: 'center',
    },
    codeEntryLabel: {
        color: '#ffffff',
        fontSize: 15,
        fontWeight: '700',
        flexShrink: 1,
    },
    codeInput: {
        color: '#ffffff',
        backgroundColor: 'rgba(7, 9, 15, 0.8)',
        borderColor: 'rgba(255, 255, 255, 0.15)',
        borderWidth: 1,
        borderRadius: 10,
        paddingHorizontal: 12,
        paddingVertical: 12,
        fontSize: 16,
    },
    redeemButton: {
        alignItems: 'center',
        backgroundColor: '#6366f1',
        borderRadius: 10,
        paddingVertical: 12,
        marginTop: 10,
    },
    redeemButtonDisabled: {
        opacity: 0.6,
    },
    redeemButtonText: {
        color: '#ffffff',
        fontSize: 14,
        fontWeight: '700',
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
});
