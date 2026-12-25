import React, { useEffect, useState } from 'react';
import {
    View,
    TouchableOpacity,
    StyleSheet,
    ImageBackground,
    Dimensions,
    StatusBar,
    KeyboardAvoidingView,
    Platform,
    ScrollView,
    ActivityIndicator,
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

const { height } = Dimensions.get('window');

export const GateScreen: React.FC = () => {
    const { navigateTo } = useVip();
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

    return (
        <View style={styles.container}>
            <StatusBar barStyle="light-content" translucent backgroundColor="transparent" />

            <ImageBackground
                source={GATE_BG_IMAGE}
                style={styles.backgroundImage}
                imageStyle={{ zIndex: 0 }}
                resizeMode="cover"
            >
                {/* Dégradé léger en haut pour les icônes de statut */}
                <LinearGradient
                    colors={['rgba(5, 7, 15, 0.7)', 'rgba(5, 7, 15, 0.1)', 'transparent']}
                    style={styles.topVignette}
                />

                {/* DÉGRADÉ OMBRE AU BOTTOM (L'effet demandé) */}
                <LinearGradient
                    colors={[
                        'transparent',
                        'rgba(7, 9, 15, 0.3)',
                        'rgba(7, 9, 15, 0.75)',
                        'rgba(7, 9, 15, 0.95)',
                        '#07090f',
                    ]}
                    locations={[0, 0.35, 0.6, 0.8, 1]}
                    style={styles.bottomShadowGradient}
                />

                <KeyboardAvoidingView
                    behavior={Platform.OS === 'ios' ? 'padding' : undefined}
                    style={styles.contentWrapper}
                >
                    <ScrollView
                        contentContainerStyle={styles.scrollContent}
                        keyboardShouldPersistTaps="handled"
                        showsVerticalScrollIndicator={false}
                    >
                        {/* En-tête marque épurée en haut */}
                        <View style={styles.headerBrand}>
                            <View style={styles.brandBadge}>
                                <Feather name="shield" size={14} color="#a78bfa" />
                                <Text style={styles.brandBadgeText}>ESPACE PRIVÉ EXCLUSIF</Text>
                            </View>
                        </View>

                        <View style={{ flex: 1 }} />

                        {/* SECTION INFÉRIEURE DANS L'OMBRE DU BOTTOM */}
                        <View style={styles.bottomSection}>
                            <View style={styles.noCodeContainer}>
                                {(hasPaidAccess || hasPendingPayment) && (
                                    <Text style={styles.noCodePrompt}>
                                        {hasPaidAccess
                                            ? 'Votre abonnement est actif.'
                                            : 'Un paiement est en attente de vérification.'}
                                    </Text>
                                )}

                                <TouchableOpacity
                                    style={styles.buyCodeButton}
                                    activeOpacity={0.85}
                                    onPress={handleAccess}
                                    disabled={checkingAccess}
                                >
                                    <View style={styles.buyCodeContent}>
                                        <View style={styles.buyIconWrapper}>
                                            <MaterialCommunityIcons name="credit-card-fast-outline" size={22} color="#a78bfa" />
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
                                            <ActivityIndicator color="#a78bfa" size="small" />
                                        ) : (
                                            <Feather name="chevron-right" size={20} color="#94a3b8" />
                                        )}
                                    </View>
                                </TouchableOpacity>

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
                                    <Text style={styles.codeEntryLabel}>Vous avez un code d’accès ?</Text>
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

                                <TouchableOpacity
                                    style={styles.freePreviewButton}
                                    onPress={() => navigateTo('free-preview')}
                                    accessibilityRole="button"
                                >
                                    <Feather name="play-circle" size={16} color="#c4b5fd" />
                                    <Text style={styles.freePreviewText}>
                                        {language === 'en' ? 'Try for free · Public videos' : 'Essayer gratuitement · vidéos publiques'}
                                    </Text>
                                </TouchableOpacity>

                                {/* Badges de paiement sécurisé */}
                                <View style={styles.badgesRow}>
                                    <View style={styles.badgeItem}>
                                        <Feather name="lock" size={12} color="#10b981" />
                                        <Text style={styles.badgeLabel}>Paiement sécurisé</Text>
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

                            </View>
                        </View>
                    </ScrollView>
                </KeyboardAvoidingView>
            </ImageBackground>
        </View>
    );
};

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#07090f',
    },
    backgroundImage: {
        flex: 1,
        width: '100%',
        height: '100%',
    },
    topVignette: {
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        height: 140,
    },
    bottomShadowGradient: {
        position: 'absolute',
        left: 0,
        right: 0,
        bottom: 0,
        height: height * 0.72,
    },
    contentWrapper: {
        flex: 1,
    },
    scrollContent: {
        flexGrow: 1,
        paddingHorizontal: 22,
        paddingTop: Platform.OS === 'ios' ? 60 : 44,
        paddingBottom: 36,
        justifyContent: 'space-between',
    },
    headerBrand: {
        alignItems: 'center',
        marginTop: 10,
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
    bottomSection: {
        width: '100%',
        maxWidth: 480,
        alignSelf: 'center',
        paddingTop: 10,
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
    noCodeContainer: {
        alignItems: 'center',
    },
    noCodePrompt: {
        color: '#cbd5e1',
        fontSize: 13,
        fontWeight: '500',
        marginBottom: 12,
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
        marginTop: 18,
        marginBottom: 14,
    },
    codeEntryLabel: {
        color: '#cbd5e1',
        fontSize: 13,
        fontWeight: '600',
        marginBottom: 8,
    },
    codeInput: {
        color: '#ffffff',
        backgroundColor: 'rgba(15, 23, 42, 0.8)',
        borderColor: 'rgba(255, 255, 255, 0.15)',
        borderWidth: 1,
        borderRadius: 10,
        paddingHorizontal: 12,
        paddingVertical: 11,
        fontSize: 14,
    },
    redeemButton: {
        alignItems: 'center',
        backgroundColor: '#6366f1',
        borderRadius: 10,
        paddingVertical: 11,
        marginTop: 8,
    },
    redeemButtonDisabled: {
        opacity: 0.6,
    },
    redeemButtonText: {
        color: '#ffffff',
        fontSize: 13,
        fontWeight: '700',
    },
    freePreviewButton: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        width: '100%',
        borderWidth: 1,
        borderColor: 'rgba(196, 181, 253, 0.45)',
        borderRadius: 10,
        paddingVertical: 11,
        marginTop: 10,
        backgroundColor: 'rgba(15, 23, 42, 0.7)',
    },
    freePreviewText: {
        color: '#ddd6fe',
        fontSize: 13,
        fontWeight: '700',
    },
    buyCodeButton: {
        width: '100%',
        backgroundColor: 'rgba(30, 41, 59, 0.65)',
        borderWidth: 1,
        borderColor: 'rgba(167, 139, 250, 0.4)',
        borderRadius: 16,
        padding: 14,
    },
    buyCodeContent: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    buyIconWrapper: {
        width: 44,
        height: 44,
        borderRadius: 12,
        backgroundColor: 'rgba(139, 92, 246, 0.15)',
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
        fontWeight: '700',
    },
    buyCodeSubtitle: {
        color: '#94a3b8',
        fontSize: 11,
        marginTop: 2,
    },
    badgesRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 14,
        marginTop: 16,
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
