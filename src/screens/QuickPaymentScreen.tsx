import React, { useState, useEffect, useRef } from 'react';
import {
    View,
    TextInput,
    TouchableOpacity,
    StyleSheet,
    ScrollView,
    Dimensions,
    ActivityIndicator,
    Modal,
    Platform,
    ImageBackground,
    Linking,
    useWindowDimensions,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Feather } from '@expo/vector-icons';
import { LocalizedText as Text, useLanguage, translateText } from '../context/LanguageContext';
import { useVip } from '../context/VipContext';
import {
    checkSasPayPaymentStatus,
    createSasPayHostedCheckout,
    getAvailablePaymentCountries,
    initiateSasPayPayment,
    submitCustomRequest,
} from '../lib/saspay';
import { PLANS, PLAN_ORDER, PlanId, PaidPlanId, formatPlanPrice, planForOrderId } from '../lib/plans';
import {
    clearPendingSasPayPayment,
    getPendingSasPayPayment,
    getPendingSasPayOrder,
    savePendingSasPayOrderId,
    savePendingSasPayPayment,
} from '../lib/access';
import { activePlan } from '../lib/social';
import { PAYMENT_BG_IMAGE } from '../data/media';
import { TopProgressBar } from '../components/TopProgressBar';
import { PaymentStep, StepIndicator } from '../components/payment/StepIndicator';

interface CountryConfig {
    id: string;
    name: string;
    flag: string;
    dialCode: string;
    currency?: string;
    phonePlaceholder: string;
    minDigits: number;
    maxDigits: number;
    operators: {
        key: string;
        name: string;
        short: string;
        color: string;
        textColor?: string;
        otpHint?: string;
    }[];
}

const COUNTRIES: CountryConfig[] = [
    {
        id: 'TG', name: 'Togo', flag: '🇹🇬', dialCode: '+228', phonePlaceholder: '90 12 34 56',
        minDigits: 8, maxDigits: 8,
        operators: [
            { key: 'togocel', name: 'T-Money', short: 'TM', color: '#eab308', textColor: '#000' },
            { key: 'moov_tg', name: 'Moov Flooz', short: 'FL', color: '#3b82f6', textColor: '#fff' },
        ],
    },
    {
        id: 'SN', name: 'Sénégal', flag: '🇸🇳', dialCode: '+221', phonePlaceholder: '77 123 45 67',
        minDigits: 9, maxDigits: 9,
        operators: [
            { key: 'orange_sn', name: 'Orange Money', short: 'OM', color: '#f97316' },
            { key: 'wave_sn', name: 'Wave Sénégal', short: 'WV', color: '#06b6d4' },
            { key: 'freemoney_sn', name: 'Free Money', short: 'FR', color: '#ef4444' },
        ],
    },
    {
        id: 'CI', name: "Côte d'Ivoire", flag: '🇨🇮', dialCode: '+225', phonePlaceholder: '07 12 34 56 78',
        minDigits: 10, maxDigits: 10,
        operators: [
            {
                key: 'orange_ci', name: 'Orange Money', short: 'OM', color: '#f97316',
                otpHint: 'Composez #144*82# sur votre téléphone pour obtenir votre code de paiement, puis saisissez-le ici.',
            },
            { key: 'mtn_ci', name: 'MTN MoMo', short: 'MTN', color: '#eab308', textColor: '#000' },
            { key: 'moov_ci', name: 'Moov Money', short: 'MV', color: '#3b82f6' },
            { key: 'wave_ci', name: 'Wave', short: 'WV', color: '#06b6d4' },
        ],
    },
    {
        id: 'BF', name: 'Burkina Faso', flag: '🇧🇫', dialCode: '+226', phonePlaceholder: '70 12 34 56',
        minDigits: 8, maxDigits: 8,
        operators: [
            {
                key: 'orange_bf', name: 'Orange Money', short: 'OM', color: '#f97316',
                otpHint: 'Générez un code de paiement depuis le menu Orange Money (USSD) de votre téléphone, puis saisissez-le ici.',
            },
            { key: 'moov_bf', name: 'Moov Money', short: 'MV', color: '#3b82f6' },
        ],
    },
    {
        id: 'ML', name: 'Mali', flag: '🇲🇱', dialCode: '+223', phonePlaceholder: '70 12 34 56',
        minDigits: 8, maxDigits: 8,
        operators: [
            { key: 'orange_ml', name: 'Orange Money', short: 'OM', color: '#f97316' },
            { key: 'moov_ml', name: 'Moov Money', short: 'MV', color: '#3b82f6' },
        ],
    },
    {
        id: 'BJ', name: 'Bénin', flag: '🇧🇯', dialCode: '+229', phonePlaceholder: '01 97 12 34 56',
        minDigits: 8, maxDigits: 10,
        operators: [
            { key: 'mtn_bj', name: 'MTN MoMo', short: 'MTN', color: '#eab308', textColor: '#000' },
            { key: 'moov_bj', name: 'Moov Money', short: 'MV', color: '#3b82f6' },
            { key: 'celtiis_bj', name: 'Celtiis Cash', short: 'CE', color: '#22c55e' },
        ],
    },
];

const normalizeCountrySearch = (value: string): string =>
    value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

export const QuickPaymentScreen: React.FC = () => {
    const { navigateTo, paymentPlan: selectedPlan, setPaymentPlan, account, userId, refreshAccount, setTab } = useVip();
    // The payment page is only shown to signed-in users (App.tsx); orders are tied to the account.
    const uid = userId ?? '';
    const currentPlan = activePlan(account);
    const premiumActive = currentPlan === 'premium';
    const { language } = useLanguage();
    const en = language === 'en';
    const { width: windowWidth } = useWindowDimensions();
    const stackPlans = windowWidth < 520;

    // Formules : Standard 30 500 XOF, Premium 50 000 XOF (prélevés en FCFA), Sur mesure sur demande.
    // Affichées en USD en anglais, en FCFA en français.
    const numberLocale = language === 'en' ? 'en-US' : 'fr-FR';
    const paidPlan: PaidPlanId = selectedPlan === 'premium' ? 'premium' : 'standard';
    const planInfo = PLANS[paidPlan];
    const priceFCFA = planInfo.priceXof ?? 30500;
    const priceUsd = planInfo.priceUsd ?? 50;
    const newOrderId = () => `${planInfo.orderPrefix}-${Date.now()}`;

    const [customName, setCustomName] = useState(account?.username ?? '');
    const [customContact, setCustomContact] = useState(account?.email ?? '');
    const [customMessage, setCustomMessage] = useState('');
    const [customSending, setCustomSending] = useState(false);
    const [customSent, setCustomSent] = useState(false);

    const [selectedCountryId, setSelectedCountryId] = useState('TG');
    const [selectedOperatorKey, setSelectedOperatorKey] = useState('togocel');
    const [phone, setPhone] = useState('');
    const [otp, setOtp] = useState('');
    const [customerName, setCustomerName] = useState('');
    const [customerEmail, setCustomerEmail] = useState(account?.email ?? '');
    const [showOtherMethods, setShowOtherMethods] = useState(false);
    const [countryPickerVisible, setCountryPickerVisible] = useState(false);
    const [countrySearch, setCountrySearch] = useState('');
    const [availableCountries, setAvailableCountries] = useState<CountryConfig[]>(COUNTRIES);
    const [countryListLoading, setCountryListLoading] = useState(true);

    const [loading, setLoading] = useState(false);
    const [errorMessage, setErrorMessage] = useState<string | null>(null);

    // États de vérification SasPay
    const [waitingForPayment, setWaitingForPayment] = useState(false);
    const [currentPaymentId, setCurrentPaymentId] = useState<string | null>(null);
    const [currentOrderId, setCurrentOrderId] = useState<string | null>(null);
    const [currentPaymentKind, setCurrentPaymentKind] = useState<'checkout' | 'softpay'>('softpay');
    const [checkoutUrl, setCheckoutUrl] = useState<string | null>(null);
    const [paymentInstructions, setPaymentInstructions] = useState<string[]>([]);
    const [verifying, setVerifying] = useState(false);
    // Set once SasPay confirms: the account is activated with this plan until this date.
    const [activated, setActivated] = useState<{ plan: PaidPlanId; expiresAt: string | null } | null>(null);
    // Wizard: 1 plan, 2 payment (or custom request), 3 confirmation.
    const [step, setStep] = useState<PaymentStep>(1);
    const [paymentFailed, setPaymentFailed] = useState(false);
    const [countryError, setCountryError] = useState<string | null>(null);
    const scrollRef = useRef<ScrollView>(null);
    const verificationInProgress = useRef(false);
    const paymentStartInProgress = useRef(false);

    const currentCountry = availableCountries.find((country) => country.id === selectedCountryId)
        || availableCountries[0]
        || COUNTRIES[0];
    const selectedOperator = currentCountry.operators.find((operator) => operator.key === selectedOperatorKey);
    const normalizedCountrySearch = normalizeCountrySearch(countrySearch.trim());
    const filteredCountries = availableCountries.filter((country) => [
        country.name,
        translateText(country.name, language),
        country.id,
        country.dialCode,
    ].some((value) => normalizeCountrySearch(value).includes(normalizedCountrySearch)));

    // Standard cannot be bought while Premium is active: preselect Premium (renewal) instead.
    useEffect(() => {
        if (premiumActive && selectedPlan === 'standard') setPaymentPlan('premium');
    }, [premiumActive, selectedPlan]);

    useEffect(() => {
        let mounted = true;
        getPendingSasPayPayment(uid)
            .then((pendingPayment) => {
                if (!mounted || !pendingPayment) return;
                setCurrentPaymentId(pendingPayment.paymentId);
                setCurrentOrderId(pendingPayment.orderId);
                const pendingPlan = planForOrderId(pendingPayment.orderId);
                if (pendingPlan) setPaymentPlan(pendingPlan);
                setCurrentPaymentKind(pendingPayment.kind);
                setCheckoutUrl(pendingPayment.checkoutUrl);
                showWaiting();
            })
            .catch((storageError: unknown) => {
                console.error('Unable to resume pending SasPay payment.', storageError);
                if (mounted) setErrorMessage('Impossible de reprendre la vérification du paiement.');
            });

        return () => {
            mounted = false;
        };
    }, []);

    useEffect(() => {
        let mounted = true;
        getAvailablePaymentCountries()
            .then((result) => {
                if (!mounted) return;
                if (!result.success) {
                    setCountryError(result.error || 'Impossible de charger la liste des pays.');
                    return;
                }
                const activeCountryCodes = new Set(result.countries.map((country) => country.isoCode));
                const supportedCountries = COUNTRIES.filter((country) => activeCountryCodes.has(country.id));
                if (supportedCountries.length === 0) {
                    setAvailableCountries([]);
                    setCountryError('Aucun pays avec un paiement Mobile Money intégré n’est disponible.');
                    return;
                }
                if (!supportedCountries.some((country) => country.id === selectedCountryId)) {
                    setSelectedCountryId(supportedCountries[0].id);
                    setSelectedOperatorKey(supportedCountries[0].operators[0]?.key || '');
                    setShowOtherMethods(false);
                    setErrorMessage(null);
                }
                setAvailableCountries(supportedCountries);
            })
            .catch((countryError: unknown) => {
                console.error('Unable to load payment countries.', countryError);
                if (mounted) setCountryError('Impossible de charger la liste des pays.');
            })
            .finally(() => {
                if (mounted) setCountryListLoading(false);
            });

        return () => {
            mounted = false;
        };
    }, []);

    const handleSelectCountry = (country: CountryConfig) => {
        setSelectedCountryId(country.id);
        if (country.operators.length > 0) setSelectedOperatorKey(country.operators[0].key);
        setShowOtherMethods(country.operators.length === 0);
        setPhone('');
        setOtp('');
        setErrorMessage(null);
    };

    const resetPendingPayment = async () => {
        await clearPendingSasPayPayment();
        setWaitingForPayment(false);
        setCurrentPaymentId(null);
        setCurrentOrderId(null);
        setCurrentPaymentKind('softpay');
        setCheckoutUrl(null);
        setPaymentInstructions([]);
    };

    const showWaiting = () => {
        setPaymentFailed(false);
        setWaitingForPayment(true);
        setStep(3);
    };

    const activateAccount = async (plan: PaidPlanId, expiresAt: string | null) => {
        await resetPendingPayment();
        setActivated({ plan, expiresAt });
        setStep(3);
        // The server has activated the subscription: reload the account (plan, days left) and the feed.
        const refreshed = await refreshAccount();
        if (refreshed?.expiresAt) setActivated({ plan: refreshed.plan === 'premium' ? 'premium' : plan, expiresAt: refreshed.expiresAt });
    };

    const checkPaymentConfirmation = async (paymentIdToCheck?: string, orderIdToCheck?: string) => {
        const paymentId = paymentIdToCheck || currentPaymentId;
        const orderId = orderIdToCheck || currentOrderId;
        if (!paymentId || !orderId || verificationInProgress.current) return;

        verificationInProgress.current = true;
        setVerifying(true);
        try {
            const res = await checkSasPayPaymentStatus(paymentId, orderId, currentPaymentKind);
            if (!res.success) {
                setErrorMessage(res.error || 'Impossible de vérifier le paiement auprès du service de paiement.');
                return;
            }

            setErrorMessage(null);
            if (res.status === 'completed') {
                await activateAccount(res.plan ?? planForOrderId(orderId) ?? 'standard', res.expiresAt ?? null);
            } else if (res.status === 'cancelled' || res.status === 'failed') {
                await resetPendingPayment();
                setPaymentFailed(true);
                setErrorMessage('Le paiement a été refusé, annulé ou le délai a expiré.');
            }
        } catch (verificationError: unknown) {
            setErrorMessage(verificationError instanceof Error
                ? verificationError.message
                : 'Impossible de vérifier le paiement auprès du service de paiement.');
        } finally {
            verificationInProgress.current = false;
            setVerifying(false);
        }
    };

    // Vérification automatique pendant que l'utilisateur valide le paiement :
    // toutes les 2,5 s pendant les 2 premières minutes, puis toutes les 5 s,
    // et tout de suite quand il revient sur la page (après Wave, l'appli Mobile Money…).
    useEffect(() => {
        if (!waitingForPayment || !currentPaymentId) return;

        const check = () => checkPaymentConfirmation(currentPaymentId, currentOrderId ?? undefined);
        const startedAt = Date.now();
        let timer: ReturnType<typeof setTimeout>;
        const schedule = () => {
            const delay = Date.now() - startedAt < 120000 ? 2500 : 5000;
            timer = setTimeout(() => {
                check();
                schedule();
            }, delay);
        };
        schedule();

        const handleReturn = () => {
            if (typeof document === 'undefined' || !document.hidden) check();
        };
        if (typeof window !== 'undefined' && typeof document !== 'undefined') {
            window.addEventListener('focus', handleReturn);
            document.addEventListener('visibilitychange', handleReturn);
        }

        return () => {
            clearTimeout(timer);
            if (typeof window !== 'undefined' && typeof document !== 'undefined') {
                window.removeEventListener('focus', handleReturn);
                document.removeEventListener('visibilitychange', handleReturn);
            }
        };
    }, [waitingForPayment, currentPaymentId, currentOrderId, currentPaymentKind]);

    const openCheckoutUrl = async (url: string) => {
        try {
            await Linking.openURL(url);
        } catch (openError: unknown) {
            console.error('Unable to open the SasPay payment page.', openError);
            setErrorMessage('Impossible d’ouvrir la page de paiement.');
        }
    };

    // A pending payment for another plan is dropped when the visitor picks a new plan.
    const pendingIsForSelectedPlan = () => planForOrderId(currentOrderId) === paidPlan;

    const handleSelectPlan = async (plan: PlanId) => {
        if (plan === selectedPlan) return;
        if (plan === 'standard' && premiumActive) {
            setErrorMessage(en
                ? 'Your Premium plan is active: it already includes everything in Standard.'
                : 'Votre formule Premium est active : elle inclut déjà tout le Standard.');
            return;
        }
        setErrorMessage(null);
        setPaymentPlan(plan);
        if (currentOrderId && planForOrderId(currentOrderId) !== plan) {
            try {
                await resetPendingPayment();
            } catch (resetError: unknown) {
                console.error('Unable to clear the pending payment.', resetError);
            }
        }
    };

    const handlePayment = async () => {
        setErrorMessage(null);
        if (currentPaymentId && currentOrderId && pendingIsForSelectedPlan()) {
            showWaiting();
            return;
        }

        const cleanDigits = phone.replace(/\D/g, '');
        if (cleanDigits.length < currentCountry.minDigits || cleanDigits.length > currentCountry.maxDigits) {
            setErrorMessage(
                language === 'en'
                    ? `Enter a valid phone number for ${translateText(currentCountry.name, language)} (${currentCountry.minDigits} digits required, e.g. ${currentCountry.phonePlaceholder}).`
                    : `Veuillez entrer un numéro de téléphone valide pour le ${currentCountry.name} (${currentCountry.minDigits} chiffres requis, ex: ${currentCountry.phonePlaceholder}).`
            );
            return;
        }

        const cleanOtp = otp.replace(/\D/g, '');
        if (selectedOperator?.otpHint && cleanOtp.length < 4) {
            setErrorMessage('Saisissez le code de paiement Orange Money obtenu par USSD.');
            return;
        }

        if (paymentStartInProgress.current) return;
        paymentStartInProgress.current = true;
        setLoading(true);

        try {
            const pendingOrder = await getPendingSasPayOrder(uid);
            const orderId = currentPaymentKind === 'softpay' && currentOrderId && pendingIsForSelectedPlan()
                ? currentOrderId
                : pendingOrder?.kind === 'softpay' && planForOrderId(pendingOrder.orderId) === paidPlan
                    ? pendingOrder.orderId
                    : newOrderId();
            await savePendingSasPayOrderId(uid, orderId, 'softpay');
            setCurrentOrderId(orderId);
            setCurrentPaymentKind('softpay');
            const result = await initiateSasPayPayment({
                orderId,
                network: selectedOperatorKey,
                paymentPhone: cleanDigits,
                ...(selectedOperator?.otpHint ? { otp: cleanOtp } : {}),
            });

            if (!result.success || !result.paymentId) {
                setErrorMessage(result.error || 'Erreur lors de l’envoi de la demande de paiement.');
                return;
            }

            const url = result.checkoutUrl ?? null;
            await savePendingSasPayPayment(uid, {
                paymentId: result.paymentId,
                orderId,
                checkoutUrl: url,
                kind: 'softpay',
            });
            setCurrentPaymentId(result.paymentId);
            setCurrentOrderId(orderId);
            setCheckoutUrl(url);
            setPaymentInstructions(result.instructions ?? []);
            setOtp('');
            showWaiting();

            if (url) await openCheckoutUrl(url);
        } catch (paymentError: unknown) {
            setErrorMessage(paymentError instanceof Error
                ? paymentError.message
                : 'Une erreur est survenue lors de l\'initiation du paiement.');
        } finally {
            paymentStartInProgress.current = false;
            setLoading(false);
        }
    };

    const handleHostedCheckout = async () => {
        setErrorMessage(null);
        if (currentPaymentId && currentOrderId && pendingIsForSelectedPlan()) {
            showWaiting();
            return;
        }

        const normalizedName = customerName.trim();
        const normalizedEmail = customerEmail.trim();
        if (!normalizedName) {
            setErrorMessage(language === 'en' ? 'Enter your name.' : 'Saisissez votre nom.');
            return;
        }
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
            setErrorMessage(language === 'en' ? 'Enter a valid email address.' : 'Saisissez une adresse e-mail valide.');
            return;
        }

        if (paymentStartInProgress.current) return;
        paymentStartInProgress.current = true;
        setLoading(true);
        try {
            const pendingOrder = await getPendingSasPayOrder(uid);
            const orderId = currentPaymentKind === 'checkout' && currentOrderId && pendingIsForSelectedPlan()
                ? currentOrderId
                : pendingOrder?.kind === 'checkout' && planForOrderId(pendingOrder.orderId) === paidPlan
                    ? pendingOrder.orderId
                    : newOrderId();
            await savePendingSasPayOrderId(uid, orderId, 'checkout');
            setCurrentOrderId(orderId);
            setCurrentPaymentKind('checkout');

            const result = await createSasPayHostedCheckout({
                orderId,
                country: selectedCountryId,
                customerName: normalizedName,
                customerEmail: normalizedEmail,
            });
            if (!result.success || !result.sessionId) {
                setErrorMessage(result.error || 'Impossible de créer la session de paiement.');
                return;
            }

            const url = result.checkoutUrl ?? null;
            await savePendingSasPayPayment(uid, {
                paymentId: result.sessionId,
                orderId,
                checkoutUrl: url,
                kind: 'checkout',
            });
            setCurrentPaymentId(result.sessionId);
            setCurrentOrderId(orderId);
            setCurrentPaymentKind('checkout');
            setCheckoutUrl(url);
            setPaymentInstructions([]);
            showWaiting();
            if (url) await openCheckoutUrl(url);
        } catch (paymentError: unknown) {
            setErrorMessage(paymentError instanceof Error
                ? paymentError.message
                : 'Impossible de créer la session de paiement.');
        } finally {
            paymentStartInProgress.current = false;
            setLoading(false);
        }
    };

    const handleCustomRequest = async () => {
        setErrorMessage(null);
        const name = customName.trim();
        const contact = customContact.trim();
        const message = customMessage.trim();
        if (!name) {
            setErrorMessage(en ? 'Enter your name.' : 'Saisissez votre nom.');
            return;
        }
        if (contact.length < 5) {
            setErrorMessage(en ? 'Enter a WhatsApp number, phone or email.' : 'Saisissez un numéro WhatsApp, un téléphone ou un e-mail.');
            return;
        }
        if (message.length < 5) {
            setErrorMessage(en ? 'Describe what you would like.' : 'Décrivez ce que vous souhaitez.');
            return;
        }
        setCustomSending(true);
        const result = await submitCustomRequest({ name, contact, message });
        setCustomSending(false);
        if (!result.success) {
            setErrorMessage(result.error || 'Impossible d’envoyer la demande.');
            return;
        }
        setCustomSent(true);
        setCustomMessage('');
        setStep(3);
    };

    const handleUpgradeFromSuccess = () => {
        setActivated(null);
        setPaymentPlan('premium');
        setStep(1);
    };

    const goToVideos = () => {
        setActivated(null);
        setTab('feed');
        navigateTo('gate');
    };

    // Going back keeps a pending payment: paying again resumes its verification.
    const goToStep = (target: PaymentStep) => {
        setWaitingForPayment(false);
        setPaymentFailed(false);
        setCustomSent(false);
        setErrorMessage(null);
        setStep(target);
    };

    useEffect(() => {
        scrollRef.current?.scrollTo({ y: 0, animated: false });
    }, [step]);

    const isCustom = selectedPlan === 'custom';
    const busy = loading || customSending;
    const hasPendingForPlan = !isCustom && !!currentPaymentId && !!currentOrderId && pendingIsForSelectedPlan();
    const planTitle = en ? `${PLANS[selectedPlan].name.en} plan` : `Formule ${PLANS[selectedPlan].name.fr}`;
    const stepError = errorMessage ?? (step === 2 && !isCustom ? countryError : null);
    const errorBox = stepError ? (
        <View style={styles.errorBox}>
            <Feather name="alert-circle" size={16} color="#f87171" />
            <Text style={styles.errorText}>{stepError}</Text>
        </View>
    ) : null;
    const backButton = (
        <TouchableOpacity
            style={[styles.secondaryButton, busy && { opacity: 0.5 }]}
            onPress={() => goToStep(1)}
            disabled={busy}
            activeOpacity={0.8}
        >
            <Feather name="arrow-left" size={16} color="#cbd5e1" />
            <Text style={styles.secondaryButtonText}>{en ? 'Back' : 'Retour'}</Text>
        </TouchableOpacity>
    );

    return (
        <ImageBackground
            source={PAYMENT_BG_IMAGE}
            style={styles.container}
            imageStyle={{ zIndex: 0 }}
            resizeMode="cover"
        >
            <LinearGradient
                colors={['rgba(7, 9, 15, 0.85)', 'rgba(7, 9, 15, 0.94)', '#07090f']}
                style={StyleSheet.absoluteFill}
            />
            <TopProgressBar active={!activated && (loading || verifying || waitingForPayment)} />

            {/* Header / Bouton Retour */}
            <View style={styles.header}>
                <TouchableOpacity
                    style={styles.backButton}
                    onPress={() => navigateTo('gate')}
                    activeOpacity={0.7}
                >
                    <Feather name="arrow-left" size={20} color="#ffffff" />
                    <Text style={styles.backButtonText}>{en ? 'Back' : 'Retour'}</Text>
                </TouchableOpacity>
                <View style={styles.secureBadge}>
                    <Feather name="lock" size={12} color="#10b981" />
                    <Text style={styles.secureBadgeText}>Paiement 100% Sécurisé</Text>
                </View>
            </View>

            <ScrollView
                ref={scrollRef}
                contentContainerStyle={styles.scrollContent}
                keyboardShouldPersistTaps="handled"
                showsVerticalScrollIndicator={false}
            >
                <StepIndicator
                    current={step}
                    labels={[
                        en ? 'Plan' : 'Formule',
                        isCustom ? (en ? 'Request' : 'Demande') : (en ? 'Payment' : 'Paiement'),
                        'Confirmation',
                    ]}
                    done={activated !== null || (isCustom && customSent)}
                    locked={busy || activated !== null}
                    onBack={goToStep}
                />

                {step === 1 && (
                    <View>
                        {/* Formules : Standard, Premium, Sur mesure */}
                        {currentPlan !== 'none' && account?.expiresAt && (
                            <View style={styles.currentPlanBox}>
                                <Feather name="check-circle" size={15} color="#34d399" />
                                <Text style={styles.currentPlanText}>
                                    {en
                                        ? `Current plan: ${PLANS[currentPlan].name.en}, until ${new Date(account.expiresAt).toLocaleDateString(numberLocale)}. Renewing the same plan adds 30 days; switching plan starts a new 30-day period today.`
                                        : `Formule actuelle : ${PLANS[currentPlan].name.fr}, jusqu’au ${new Date(account.expiresAt).toLocaleDateString(numberLocale)}. Renouveler la même formule ajoute 30 jours ; changer de formule démarre 30 nouveaux jours aujourd’hui.`}
                                </Text>
                            </View>
                        )}
                        <Text style={styles.plansHeading}>{en ? 'Choose your plan' : 'Choisissez votre formule'}</Text>
                        <View style={[styles.plansRow, stackPlans && styles.plansColumn]}>
                            {PLAN_ORDER.map((planId) => {
                                const plan = PLANS[planId];
                                const active = planId === selectedPlan;
                                const highlight = planId === 'premium';
                                const unavailable = planId === 'standard' && premiumActive;
                                return (
                                    <TouchableOpacity
                                        key={planId}
                                        style={[
                                            styles.planCard,
                                            stackPlans && styles.planCardStacked,
                                            highlight && styles.planCardHighlight,
                                            active && styles.planCardActive,
                                            unavailable && { opacity: 0.45 },
                                        ]}
                                        onPress={() => { void handleSelectPlan(planId); }}
                                        activeOpacity={0.85}
                                        accessibilityRole="radio"
                                        accessibilityState={{ selected: active }}
                                    >
                                        {highlight && (
                                            <View style={styles.planBadge}>
                                                <Feather name="zap" size={10} color="#4c1d95" />
                                                <Text style={styles.planBadgeText}>{en ? 'MORE VIDEOS' : 'PLUS DE VIDÉOS'}</Text>
                                            </View>
                                        )}
                                        <View style={stackPlans ? styles.planStackedMain : undefined}>
                                            <Text style={[styles.planName, active && styles.planNameActive]}>{plan.name[language]}</Text>
                                            <Text style={styles.planTagline}>
                                                {unavailable
                                                    ? en ? 'Included in your Premium' : 'Inclus dans votre Premium'
                                                    : planId === currentPlan
                                                        ? en ? 'Your plan • renew' : 'Votre formule • renouveler'
                                                        : plan.tagline[language]}
                                            </Text>
                                        </View>
                                        <View style={stackPlans ? styles.planStackedPrice : styles.planPriceBlock}>
                                            <Text style={[styles.planPrice, active && styles.planPriceActive]}>
                                                {formatPlanPrice(plan, language)}
                                            </Text>
                                            {plan.priceXof !== null && (
                                                <Text style={styles.planUnit}>{en ? '/ month' : '/ mois'}</Text>
                                            )}
                                        </View>
                                        <View style={[styles.planRadio, active && styles.planRadioActive]}>
                                            {active && <Feather name="check" size={11} color="#ffffff" />}
                                        </View>
                                    </TouchableOpacity>
                                );
                            })}
                        </View>

                        <LinearGradient
                            colors={selectedPlan === 'premium'
                                ? ['rgba(124, 58, 237, 0.32)', 'rgba(30, 27, 75, 0.8)']
                                : ['rgba(139, 92, 246, 0.18)', 'rgba(30, 41, 59, 0.75)']}
                            style={styles.summaryCard}
                        >
                            <View style={styles.summaryTopRow}>
                                <View style={styles.summaryIcon}>
                                    <Feather
                                        name={selectedPlan === 'premium' ? 'zap' : selectedPlan === 'custom' ? 'message-circle' : 'video'}
                                        size={22}
                                        color={selectedPlan === 'premium' ? '#fde68a' : '#a78bfa'}
                                    />
                                </View>
                                <View style={{ flex: 1 }}>
                                    <Text style={styles.summaryTitle}>
                                        {en ? `${PLANS[selectedPlan].name.en} plan` : `Formule ${PLANS[selectedPlan].name.fr}`}
                                    </Text>
                                    <Text style={styles.summaryDesc}>
                                        {selectedPlan === 'custom'
                                            ? en ? 'Tell us what you want, we reply to you directly.' : 'Dites-nous ce que vous voulez, on vous répond directement.'
                                            : en ? 'Valid 30 days • No commitment' : 'Valable 30 jours • Sans engagement'}
                                    </Text>
                                </View>
                            </View>
                            <View style={styles.featureList}>
                                {PLANS[selectedPlan].features[language].map((feature) => (
                                    <View key={feature} style={styles.featureRow}>
                                        <Feather name="check" size={13} color="#34d399" />
                                        <Text style={styles.featureText}>{feature}</Text>
                                    </View>
                                ))}
                            </View>
                            {en && selectedPlan !== 'custom' && (
                                <View style={styles.priceEquivBox}>
                                    <Feather name="info" size={13} color="#94a3b8" />
                                    <Text style={styles.priceEquivText}>
                                        {`Charged as ${priceFCFA.toLocaleString(numberLocale)} CFA francs per month via Mobile Money`}
                                    </Text>
                                </View>
                            )}
                        </LinearGradient>

                        {errorBox}

                        <TouchableOpacity
                            style={styles.continuePayButton}
                            activeOpacity={0.85}
                            onPress={() => {
                                setErrorMessage(null);
                                setStep(2);
                            }}
                        >
                            <LinearGradient
                                colors={['#8b5cf6', '#6366f1']}
                                start={{ x: 0, y: 0 }}
                                end={{ x: 1, y: 0 }}
                                style={styles.payGradient}
                            >
                                <Text style={styles.payButtonText}>{en ? 'Continue' : 'Continuer'}</Text>
                                <Feather name="arrow-right" size={18} color="#ffffff" />
                            </LinearGradient>
                        </TouchableOpacity>
                    </View>
                )}

                {step === 2 && isCustom && (
                    <View>
                        <Text style={styles.sectionTitle}>{en ? 'Your request' : 'Votre demande'}</Text>
                        <Text style={styles.fieldLabel}>{en ? 'Name' : 'Nom'}</Text>
                        <View style={styles.inputBox}>
                            <TextInput
                                style={styles.fieldInput}
                                placeholder={en ? 'Your name' : 'Votre nom'}
                                placeholderTextColor="#64748b"
                                value={customName}
                                onChangeText={setCustomName}
                                autoCapitalize="words"
                                maxLength={120}
                            />
                        </View>
                        <Text style={[styles.fieldLabel, { marginTop: 14 }]}>
                            {en ? 'WhatsApp, phone or email' : 'WhatsApp, téléphone ou e-mail'}
                        </Text>
                        <View style={styles.inputBox}>
                            <TextInput
                                style={styles.fieldInput}
                                placeholder="+228 90 12 34 56"
                                placeholderTextColor="#64748b"
                                value={customContact}
                                onChangeText={setCustomContact}
                                autoCapitalize="none"
                                maxLength={120}
                            />
                        </View>
                        <Text style={[styles.fieldLabel, { marginTop: 14 }]}>
                            {en ? 'What would you like?' : 'Que souhaitez-vous ?'}
                        </Text>
                        <View style={[styles.inputBox, styles.textAreaBox]}>
                            <TextInput
                                style={[styles.fieldInput, styles.textArea]}
                                placeholder={en ? 'Describe the personal service you want…' : 'Décrivez le service personnel que vous voulez…'}
                                placeholderTextColor="#64748b"
                                value={customMessage}
                                onChangeText={setCustomMessage}
                                multiline
                                maxLength={2000}
                            />
                        </View>
                        <Text style={styles.helpText}>
                            {en
                                ? 'No payment now: we agree on the service and the price with you first.'
                                : 'Aucun paiement maintenant : on fixe d’abord le service et le prix avec vous.'}
                        </Text>

                        {errorBox}

                        <TouchableOpacity
                            style={styles.payButton}
                            activeOpacity={0.85}
                            onPress={() => { void handleCustomRequest(); }}
                            disabled={customSending}
                        >
                            <LinearGradient
                                colors={['#8b5cf6', '#6366f1']}
                                start={{ x: 0, y: 0 }}
                                end={{ x: 1, y: 0 }}
                                style={styles.payGradient}
                            >
                                {customSending
                                    ? <ActivityIndicator size="small" color="#ffffff" />
                                    : <Feather name="send" size={18} color="#ffffff" />}
                                <Text style={styles.payButtonText}>{en ? 'Send my request' : 'Envoyer ma demande'}</Text>
                            </LinearGradient>
                        </TouchableOpacity>

                        {backButton}
                    </View>
                )}

                {step === 2 && !isCustom && (
                    <View>
                        <View style={styles.recapCard}>
                            <View style={{ flex: 1 }}>
                                <Text style={styles.summaryTitle}>{planTitle}</Text>
                                <Text style={styles.summaryDesc}>
                                    {en ? 'Valid 30 days • No commitment' : 'Valable 30 jours • Sans engagement'}
                                </Text>
                            </View>
                            <View style={styles.recapPrice}>
                                <Text style={styles.priceValue}>{formatPlanPrice(PLANS[paidPlan], language)}</Text>
                                {en && (
                                    <Text style={styles.priceCurrency}>
                                        {`≈ ${priceFCFA.toLocaleString(numberLocale)} CFA francs`}
                                    </Text>
                                )}
                            </View>
                        </View>

                        <Text style={styles.sectionTitle}>{en ? 'Your country' : 'Votre pays'}</Text>
                        <TouchableOpacity
                            style={styles.countryDropdown}
                            onPress={() => setCountryPickerVisible(true)}
                            activeOpacity={0.85}
                        >
                            <Text style={styles.countryFlag}>{currentCountry.flag}</Text>
                            <View style={styles.countryDropdownText}>
                                <Text style={styles.countryDropdownName}>
                                    {translateText(currentCountry.name, language)}
                                </Text>
                                <Text style={styles.countryDialCode}>
                                    {currentCountry.dialCode || `${currentCountry.currency || 'XOF'} · ${currentCountry.id}`}
                                </Text>
                            </View>
                            <Feather name="chevron-down" size={18} color="#c4b5fd" />
                        </TouchableOpacity>

                        {currentCountry.operators.length > 0 ? (
                            <View style={styles.paymentChoiceRow}>
                                <TouchableOpacity
                                    style={[styles.paymentChoice, !showOtherMethods && styles.paymentChoiceActive]}
                                    onPress={() => setShowOtherMethods(false)}
                                    activeOpacity={0.8}
                                >
                                    <Feather name="smartphone" size={16} color={!showOtherMethods ? '#c4b5fd' : '#94a3b8'} />
                                    <Text style={[styles.paymentChoiceText, !showOtherMethods && styles.paymentChoiceTextActive]}>
                                        Mobile Money
                                    </Text>
                                </TouchableOpacity>
                                <TouchableOpacity
                                    style={[styles.paymentChoice, showOtherMethods && styles.paymentChoiceActive]}
                                    onPress={() => setShowOtherMethods(true)}
                                    activeOpacity={0.8}
                                >
                                    <Feather name="credit-card" size={16} color={showOtherMethods ? '#c4b5fd' : '#94a3b8'} />
                                    <Text style={[styles.paymentChoiceText, showOtherMethods && styles.paymentChoiceTextActive]}>
                                        {language === 'en' ? 'Other methods' : 'Autres moyens'}
                                    </Text>
                                </TouchableOpacity>
                            </View>
                        ) : (
                            <Text style={styles.helpText}>
                                {language === 'en'
                                    ? 'Payment options and required details are shown after selecting this country.'
                                    : 'Les moyens de paiement et les informations nécessaires seront proposés selon ce pays.'}
                            </Text>
                        )}

                        {!showOtherMethods && currentCountry.operators.length > 0 && (
                            <>
                                <Text style={[styles.sectionTitle, { marginTop: 18 }]}>
                                    {en ? 'Your Mobile Money operator' : 'Votre opérateur Mobile Money'} ({translateText(currentCountry.name, language)})
                                </Text>
                                <View style={styles.operatorsGrid}>
                                    {currentCountry.operators.map((operator) => {
                                        const isSelected = operator.key === selectedOperatorKey;
                                        return (
                                            <TouchableOpacity
                                                key={operator.key}
                                                style={[styles.operatorCard, isSelected && styles.operatorCardActive]}
                                                onPress={() => setSelectedOperatorKey(operator.key)}
                                                activeOpacity={0.8}
                                            >
                                                <View style={[styles.operatorBadge, { backgroundColor: operator.color }]}>
                                                    <Text style={[styles.operatorBadgeText, { color: operator.textColor || '#fff' }]}>
                                                        {operator.short}
                                                    </Text>
                                                </View>
                                                <Text style={[styles.operatorName, isSelected && styles.operatorNameActive]}>
                                                    {operator.name}
                                                </Text>
                                                {isSelected && (
                                                    <View style={styles.operatorCheckCircle}>
                                                        <Feather name="check" size={11} color="#ffffff" />
                                                    </View>
                                                )}
                                            </TouchableOpacity>
                                        );
                                    })}
                                </View>

                                <View style={styles.formContainer}>
                                    <Text style={styles.fieldLabel}>
                                        {language === 'en' ? 'Your phone number' : 'Votre numéro de téléphone'} {selectedOperator?.name || 'Mobile'}
                                    </Text>
                                    <View style={styles.inputBox}>
                                        <Text style={styles.prefixText}>{currentCountry.dialCode}</Text>
                                        <TextInput
                                            style={styles.fieldInput}
                                            placeholder={currentCountry.phonePlaceholder}
                                            placeholderTextColor="#64748b"
                                            keyboardType="phone-pad"
                                            value={phone}
                                            onChangeText={setPhone}
                                            maxLength={14}
                                        />
                                    </View>
                                    {selectedOperator?.otpHint && (
                                        <>
                                            <Text style={[styles.fieldLabel, { marginTop: 14 }]}>Code de paiement Orange Money</Text>
                                            <View style={styles.inputBox}>
                                                <TextInput
                                                    style={styles.fieldInput}
                                                    placeholder="Ex : 123456"
                                                    placeholderTextColor="#64748b"
                                                    keyboardType="number-pad"
                                                    value={otp}
                                                    onChangeText={setOtp}
                                                    maxLength={8}
                                                />
                                            </View>
                                            <Text style={styles.helpText}>{selectedOperator.otpHint}</Text>
                                        </>
                                    )}
                                    <Text style={styles.helpText}>
                                        Une demande de paiement sera envoyée sur votre mobile. L’accès sera ouvert uniquement après confirmation du paiement.
                                    </Text>
                                </View>
                            </>
                        )}

                        {hasPendingForPlan && (
                            <Text style={styles.helpText}>
                                {en
                                    ? 'A payment is already pending for this plan: the button below resumes its verification.'
                                    : 'Un paiement est déjà en attente pour cette formule : le bouton ci-dessous reprend sa vérification.'}
                            </Text>
                        )}

                        {errorBox}

                        {!showOtherMethods && currentCountry.operators.length > 0 && (
                            <TouchableOpacity
                                style={styles.payButton}
                                activeOpacity={0.85}
                                onPress={handlePayment}
                                disabled={loading}
                            >
                                <LinearGradient
                                    colors={['#8b5cf6', '#6366f1']}
                                    start={{ x: 0, y: 0 }}
                                    end={{ x: 1, y: 0 }}
                                    style={styles.payGradient}
                                >
                                    {loading ? (
                                        <View style={styles.loadingRow}>
                                            <ActivityIndicator size="small" color="#ffffff" />
                                            <Text style={styles.payButtonText}>Envoi de la demande...</Text>
                                        </View>
                                    ) : (
                                        <>
                                            <Text style={styles.payButtonText}>
                                                {language === 'en'
                                                    ? `Pay $${priceUsd} (≈ ${priceFCFA.toLocaleString(numberLocale)} CFA francs)`
                                                    : `Payer ${priceFCFA.toLocaleString(numberLocale)} FCFA`}
                                            </Text>
                                            <Feather name="check-circle" size={20} color="#ffffff" />
                                        </>
                                    )}
                                </LinearGradient>
                            </TouchableOpacity>
                        )}

                        {showOtherMethods && (
                            <View style={[styles.formContainer, { marginTop: 10 }]}>
                                <Text style={styles.sectionTitle}>
                                    {language === 'en' ? 'Other payment methods' : 'Autres moyens de paiement'}
                                </Text>
                                <Text style={styles.fieldLabel}>{language === 'en' ? 'Full name' : 'Nom complet'}</Text>
                                <View style={styles.inputBox}>
                                    <TextInput
                                        style={styles.fieldInput}
                                        placeholder={language === 'en' ? 'Your name' : 'Votre nom'}
                                        placeholderTextColor="#64748b"
                                        value={customerName}
                                        onChangeText={setCustomerName}
                                        autoCapitalize="words"
                                        maxLength={120}
                                    />
                                </View>
                                <Text style={[styles.fieldLabel, { marginTop: 14 }]}>E-mail</Text>
                                <View style={styles.inputBox}>
                                    <TextInput
                                        style={styles.fieldInput}
                                        placeholder="nom@exemple.com"
                                        placeholderTextColor="#64748b"
                                        keyboardType="email-address"
                                        autoCapitalize="none"
                                        autoComplete="email"
                                        value={customerEmail}
                                        onChangeText={setCustomerEmail}
                                        maxLength={254}
                                    />
                                </View>
                                <Text style={styles.helpText}>
                                    {language === 'en'
                                        ? 'Choose a payment method available in your country. The final amount and fees are shown before payment.'
                                        : 'Choisissez un moyen disponible dans votre pays. Le montant final et les frais sont affichés avant paiement.'}
                                </Text>
                                <TouchableOpacity
                                    style={[styles.directAccessButton, { marginTop: 10 }]}
                                    onPress={handleHostedCheckout}
                                    disabled={loading}
                                    activeOpacity={0.85}
                                >
                                    <LinearGradient
                                        colors={['#8b5cf6', '#6366f1']}
                                        style={styles.directAccessGradient}
                                    >
                                        {loading ? (
                                            <ActivityIndicator size="small" color="#ffffff" />
                                        ) : (
                                            <Feather name="external-link" size={16} color="#ffffff" />
                                        )}
                                        <Text style={styles.directAccessText}>
                                            {language === 'en' ? 'Continue to secure payment' : 'Continuer vers le paiement sécurisé'}
                                        </Text>
                                    </LinearGradient>
                                </TouchableOpacity>
                            </View>
                        )}

                        {backButton}
                    </View>
                )}

                {step === 3 && isCustom && (
                    <View style={styles.statusCard}>
                        <View style={styles.statusIcon}>
                            <Feather name="check" size={30} color="#34d399" />
                        </View>
                        <Text style={styles.modalTitle}>{en ? 'Request sent!' : 'Demande envoyée !'}</Text>
                        <Text style={styles.modalSub}>
                            {en
                                ? 'We will contact you shortly to discuss your request and its price.'
                                : 'Nous vous recontactons rapidement pour discuter de votre demande et de son prix.'}
                        </Text>
                        <TouchableOpacity style={styles.continueButton} onPress={goToVideos}>
                            <Text style={styles.continueButtonText}>{en ? 'Watch the videos' : 'Voir les vidéos'}</Text>
                            <Feather name="arrow-right" size={18} color="#ffffff" />
                        </TouchableOpacity>
                        <TouchableOpacity onPress={() => goToStep(2)} style={{ marginTop: 14, padding: 8 }}>
                            <Text style={styles.linkText}>{en ? 'Send another request' : 'Envoyer une autre demande'}</Text>
                        </TouchableOpacity>
                    </View>
                )}

                {step === 3 && !isCustom && activated !== null && (
                    <View style={styles.statusCard}>
                        <View style={styles.statusIcon}>
                            <Feather name="check" size={30} color="#34d399" />
                        </View>
                        <Text style={styles.modalTitle}>
                            {activated?.plan === 'premium'
                                ? en ? 'Welcome to Premium!' : 'Bienvenue en Premium !'
                                : en ? 'Account activated!' : 'Compte activé !'}
                        </Text>
                        <Text style={styles.modalSub}>
                            {en
                                ? `Your ${activated?.plan === 'premium' ? 'Premium' : 'Standard'} plan is active on your account${account?.username ? ` @${account.username}` : ''}. Sign in on any device to find it.`
                                : `Votre formule ${activated?.plan === 'premium' ? 'Premium' : 'Standard'} est active sur votre compte${account?.username ? ` @${account.username}` : ''}. Connectez-vous sur n’importe quel appareil pour la retrouver.`}
                        </Text>
                        {activated?.expiresAt && (
                            <Text style={styles.issuedCodeExpiry}>
                                {en ? 'Valid until' : 'Valable jusqu’au'}{' '}
                                {new Date(activated.expiresAt).toLocaleDateString(numberLocale, { day: 'numeric', month: 'long', year: 'numeric' })}
                            </Text>
                        )}
                        {activated?.plan === 'standard' && (
                            <TouchableOpacity activeOpacity={0.9} onPress={handleUpgradeFromSuccess} style={{ width: '100%' }}>
                                <LinearGradient
                                    colors={['#7c3aed', '#4f46e5']}
                                    start={{ x: 0, y: 0 }}
                                    end={{ x: 1, y: 1 }}
                                    style={styles.upsellBox}
                                >
                                    <Feather name="zap" size={18} color="#fde68a" />
                                    <View style={{ flex: 1 }}>
                                        <Text style={styles.upsellTitle}>
                                            {en ? 'Upgrade for more videos' : 'Passez en Premium pour plus de vidéos'}
                                        </Text>
                                        <Text style={styles.upsellSub}>
                                            {en
                                                ? `Exclusive Premium videos • ${formatPlanPrice(PLANS.premium, 'en')} / month`
                                                : `Vidéos Premium exclusives • ${formatPlanPrice(PLANS.premium, 'fr')} / mois`}
                                        </Text>
                                    </View>
                                    <Feather name="arrow-right" size={16} color="#ffffff" />
                                </LinearGradient>
                            </TouchableOpacity>
                        )}
                        <TouchableOpacity style={styles.continueButton} onPress={goToVideos}>
                            <Text style={styles.continueButtonText}>{en ? 'Watch the videos' : 'Voir les vidéos'}</Text>
                            <Feather name="arrow-right" size={18} color="#ffffff" />
                        </TouchableOpacity>
                    </View>
                )}

                {step === 3 && !isCustom && activated === null && paymentFailed && (
                    <View style={styles.statusCard}>
                        <View style={[styles.statusIcon, styles.statusIconFailed]}>
                            <Feather name="x" size={30} color="#f87171" />
                        </View>
                        <Text style={styles.modalTitle}>{en ? 'Payment failed' : 'Paiement non abouti'}</Text>
                        {errorMessage && <Text style={styles.modalSub}>{errorMessage}</Text>}
                        <TouchableOpacity
                            style={[styles.directAccessButton, { marginTop: 20 }]}
                            onPress={() => goToStep(2)}
                            activeOpacity={0.85}
                        >
                            <LinearGradient colors={['#8b5cf6', '#6366f1']} style={styles.directAccessGradient}>
                                <Feather name="refresh-cw" size={16} color="#ffffff" />
                                <Text style={styles.directAccessText}>{en ? 'Try again' : 'Réessayer'}</Text>
                            </LinearGradient>
                        </TouchableOpacity>
                    </View>
                )}

                {step === 3 && !isCustom && activated === null && !paymentFailed && (
                    <View style={styles.statusCard}>
                        <View style={[styles.modalIconRing, { backgroundColor: 'rgba(234, 179, 8, 0.15)', borderColor: 'rgba(234, 179, 8, 0.35)' }]}>
                            <Feather
                                name={currentPaymentKind === 'checkout' ? 'credit-card' : 'smartphone'}
                                size={32}
                                color="#eab308"
                            />
                        </View>

                        <Text style={styles.modalTitle}>
                            {currentPaymentKind === 'checkout'
                                ? en ? 'Secure payment' : 'Paiement sécurisé'
                                : en ? 'Approve the payment on your phone' : 'Validez le paiement sur votre téléphone'}
                        </Text>
                        <Text style={styles.modalSub}>
                            {currentPaymentKind === 'checkout'
                                ? language === 'en'
                                    ? 'Complete your payment on the secure payment page, then return to the app.'
                                    : 'Finalisez le paiement sur la page sécurisée, puis revenez dans l’application.'
                                : language === 'en'
                                    ? `A payment request for ${priceFCFA.toLocaleString(numberLocale)} CFA francs is pending. Approve it on your phone.`
                                    : `Une demande de ${priceFCFA.toLocaleString(numberLocale)} FCFA est en attente. Validez-la sur votre téléphone.`}
                        </Text>
                        {checkoutUrl ? (
                            <>
                                <Text style={[styles.modalSub, { marginTop: 6, color: '#a78bfa' }]}>
                                    Finalisez le paiement sur la page sécurisée, puis revenez ici.
                                </Text>
                                <TouchableOpacity
                                    style={[styles.directAccessButton, { marginTop: 14 }]}
                                    onPress={() => openCheckoutUrl(checkoutUrl)}
                                    activeOpacity={0.85}
                                >
                                    <LinearGradient
                                        colors={['#06b6d4', '#0ea5e9']}
                                        style={styles.directAccessGradient}
                                    >
                                        <Feather name="external-link" size={16} color="#ffffff" />
                                        <Text style={styles.directAccessText}>Ouvrir la page de paiement</Text>
                                    </LinearGradient>
                                </TouchableOpacity>
                            </>
                        ) : (
                            <Text style={[styles.modalSub, { marginTop: 6, color: '#a78bfa' }]}>
                                {currentPaymentKind === 'checkout'
                                    ? 'La session de paiement est en attente. Ouvrez la page de paiement pour la finaliser.'
                                    : 'Confirmez avec votre code PIN secret sur votre téléphone pour finaliser l’opération.'}
                            </Text>
                        )}
                        {paymentInstructions.map((instruction) => (
                            <Text key={instruction} style={[styles.modalSub, { marginTop: 6 }]}>{instruction}</Text>
                        ))}
                        <View style={styles.waitingStatusBox}>
                            <ActivityIndicator size="small" color="#eab308" />
                            <Text style={styles.waitingStatusText}>
                                {verifying
                                    ? 'Vérification du paiement...'
                                    : currentPaymentKind === 'checkout'
                                        ? 'En attente de confirmation du paiement...'
                                        : 'En attente de votre code PIN...'}
                            </Text>
                        </View>

                        {errorMessage && (
                            <Text style={styles.errorText}>{errorMessage}</Text>
                        )}

                        <TouchableOpacity
                            style={styles.directAccessButton}
                            onPress={() => checkPaymentConfirmation(currentPaymentId ?? undefined, currentOrderId ?? undefined)}
                            activeOpacity={0.85}
                            disabled={verifying}
                        >
                            <LinearGradient
                                colors={['#8b5cf6', '#6366f1']}
                                style={styles.directAccessGradient}
                            >
                                <Feather name="refresh-cw" size={16} color="#ffffff" />
                                <Text style={styles.directAccessText}>
                                    {language === 'en' ? 'I approved the payment, check' : 'J’ai validé mon code PIN, vérifier'}
                                </Text>
                            </LinearGradient>
                        </TouchableOpacity>

                        <TouchableOpacity
                            style={{ marginTop: 14, padding: 8 }}
                            onPress={() => goToStep(2)}
                        >
                            <Text style={{ color: '#94a3b8', fontSize: 13, textDecorationLine: 'underline' }}>
                                {language === 'en' ? 'Cancel or change phone number' : 'Annuler ou changer de numéro'}
                            </Text>
                        </TouchableOpacity>
                    </View>
                )}
            </ScrollView>

            <Modal
                visible={countryPickerVisible}
                transparent
                animationType="fade"
                onRequestClose={() => setCountryPickerVisible(false)}
            >
                <View style={styles.countryPickerOverlay}>
                    <TouchableOpacity
                        style={StyleSheet.absoluteFill}
                        onPress={() => setCountryPickerVisible(false)}
                        activeOpacity={1}
                    />
                    <View style={styles.countryPickerCard}>
                        <View style={styles.countryPickerHeader}>
                            <View>
                                <Text style={styles.countryPickerTitle}>
                                    {language === 'en' ? 'Choose a country' : 'Choisir un pays'}
                                </Text>
                                <Text style={styles.countryPickerSubtitle}>
                                    {language === 'en'
                                        ? 'Search by country name or calling code'
                                        : 'Rechercher par pays ou indicatif'}
                                </Text>
                            </View>
                            <TouchableOpacity
                                style={styles.countryPickerClose}
                                onPress={() => setCountryPickerVisible(false)}
                                accessibilityLabel={language === 'en' ? 'Close country list' : 'Fermer la liste des pays'}
                            >
                                <Feather name="x" size={18} color="#cbd5e1" />
                            </TouchableOpacity>
                        </View>

                        <View style={styles.countrySearchBox}>
                            <Feather name="search" size={17} color="#94a3b8" />
                            <TextInput
                                style={styles.countrySearchInput}
                                value={countrySearch}
                                onChangeText={setCountrySearch}
                                placeholder={language === 'en' ? 'Search a country...' : 'Rechercher un pays...'}
                                placeholderTextColor="#64748b"
                                autoCapitalize="none"
                                autoCorrect={false}
                            />
                            {countrySearch.length > 0 && (
                                <TouchableOpacity
                                    onPress={() => setCountrySearch('')}
                                    accessibilityLabel={language === 'en' ? 'Clear search' : 'Effacer la recherche'}
                                >
                                    <Feather name="x-circle" size={17} color="#94a3b8" />
                                </TouchableOpacity>
                            )}
                        </View>

                        {countryListLoading ? (
                            <View style={styles.countryLoading}>
                                <ActivityIndicator size="small" color="#a78bfa" />
                                <Text style={styles.countryPickerSubtitle}>
                                    {language === 'en' ? 'Loading countries...' : 'Chargement des pays...'}
                                </Text>
                            </View>
                        ) : (
                            <ScrollView
                                style={styles.countryOptionsList}
                                keyboardShouldPersistTaps="handled"
                                showsVerticalScrollIndicator={false}
                            >
                                {filteredCountries.map((country) => {
                                    const isSelected = country.id === selectedCountryId;
                                    return (
                                        <TouchableOpacity
                                            key={country.id}
                                            style={[styles.countryOption, isSelected && styles.countryOptionActive]}
                                            onPress={() => {
                                                handleSelectCountry(country);
                                                setCountryPickerVisible(false);
                                                setCountrySearch('');
                                            }}
                                            activeOpacity={0.8}
                                        >
                                            <Text style={styles.countryOptionFlag}>{country.flag}</Text>
                                            <View style={styles.countryOptionText}>
                                                <Text style={styles.countryOptionName}>
                                                    {translateText(country.name, language)}
                                                </Text>
                                                <Text style={styles.countryOptionDial}>
                                                    {country.dialCode || `${country.currency || 'XOF'} · ${country.id}`}
                                                </Text>
                                            </View>
                                            {isSelected && <Feather name="check-circle" size={18} color="#a78bfa" />}
                                        </TouchableOpacity>
                                    );
                                })}
                                {filteredCountries.length === 0 && (
                                    <Text style={styles.countryNoResults}>
                                        {language === 'en' ? 'No country found.' : 'Aucun pays trouvé.'}
                                    </Text>
                                )}
                            </ScrollView>
                        )}
                    </View>
                </View>
            </Modal>

        </ImageBackground>
    );
};

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#07090f',
        overflow: 'hidden',
    },
    header: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 8,
        paddingHorizontal: 14,
        paddingTop: Platform.OS === 'ios' ? 54 : 36,
        paddingBottom: 16,
        backgroundColor: 'rgba(10, 13, 22, 0.7)',
        borderBottomWidth: 1,
        borderBottomColor: 'rgba(255, 255, 255, 0.08)',
    },
    backButton: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
    },
    backButtonText: {
        color: '#ffffff',
        fontSize: 14,
        fontWeight: '600',
    },
    secureBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        backgroundColor: 'rgba(16, 185, 129, 0.1)',
        paddingHorizontal: 10,
        paddingVertical: 5,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: 'rgba(16, 185, 129, 0.3)',
    },
    secureBadgeText: {
        color: '#10b981',
        fontSize: 11,
        fontWeight: '700',
    },
    scrollContent: {
        padding: 20,
        paddingBottom: 50,
        maxWidth: 540,
        width: '100%',
        alignSelf: 'center',
    },
    currentPlanBox: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: 8,
        padding: 12,
        borderRadius: 12,
        marginBottom: 14,
        backgroundColor: 'rgba(16, 185, 129, 0.1)',
        borderWidth: 1,
        borderColor: 'rgba(16, 185, 129, 0.35)',
    },
    currentPlanText: {
        flex: 1,
        color: '#d1fae5',
        fontSize: 12,
        lineHeight: 18,
        fontWeight: '500',
    },
    plansHeading: {
        fontSize: 14,
        fontWeight: '700',
        color: '#ffffff',
        marginBottom: 10,
    },
    plansRow: {
        flexDirection: 'row',
        gap: 10,
        marginBottom: 14,
    },
    plansColumn: {
        flexDirection: 'column',
    },
    planCard: {
        flex: 1,
        position: 'relative',
        gap: 10,
        padding: 14,
        paddingTop: 22,
        borderRadius: 16,
        borderWidth: 1.5,
        borderColor: 'rgba(148, 163, 184, 0.22)',
        backgroundColor: 'rgba(15, 23, 42, 0.72)',
    },
    planCardStacked: {
        flexGrow: 0,
        flexShrink: 0,
        flexBasis: 'auto',
        flexDirection: 'row',
        alignItems: 'center',
        paddingTop: 18,
        paddingBottom: 14,
        paddingRight: 44,
        marginTop: 4,
    },
    planCardHighlight: {
        borderColor: 'rgba(253, 230, 138, 0.45)',
        backgroundColor: 'rgba(76, 29, 149, 0.4)',
    },
    planCardActive: {
        borderColor: '#a78bfa',
        backgroundColor: 'rgba(91, 33, 182, 0.45)',
    },
    planBadge: {
        position: 'absolute',
        top: -9,
        left: 12,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        paddingHorizontal: 8,
        paddingVertical: 3,
        borderRadius: 999,
        backgroundColor: '#fde68a',
    },
    planBadgeText: {
        color: '#4c1d95',
        fontSize: 9,
        fontWeight: '800',
        letterSpacing: 0.4,
    },
    planStackedMain: {
        flex: 1,
        minWidth: 0,
    },
    planStackedPrice: {
        alignItems: 'flex-end',
    },
    planPriceBlock: {
        marginTop: 'auto',
    },
    planName: {
        color: '#e2e8f0',
        fontSize: 15,
        fontWeight: '800',
    },
    planNameActive: {
        color: '#ffffff',
    },
    planTagline: {
        color: '#94a3b8',
        fontSize: 11,
        marginTop: 3,
    },
    planPrice: {
        color: '#c4b5fd',
        fontSize: 17,
        fontWeight: '800',
    },
    planPriceActive: {
        color: '#ffffff',
    },
    planUnit: {
        color: '#94a3b8',
        fontSize: 11,
        fontWeight: '600',
    },
    planRadio: {
        position: 'absolute',
        top: 12,
        right: 12,
        width: 20,
        height: 20,
        borderRadius: 10,
        borderWidth: 1.5,
        borderColor: 'rgba(148, 163, 184, 0.5)',
        alignItems: 'center',
        justifyContent: 'center',
    },
    planRadioActive: {
        borderColor: '#8b5cf6',
        backgroundColor: '#8b5cf6',
    },
    featureList: {
        gap: 6,
        marginTop: 12,
    },
    featureRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
    },
    featureText: {
        color: '#e2e8f0',
        fontSize: 13,
    },
    linkText: {
        color: '#c4b5fd',
        fontSize: 13,
        textDecorationLine: 'underline',
    },
    textAreaBox: {
        alignItems: 'flex-start',
        minHeight: 110,
    },
    textArea: {
        minHeight: 96,
        textAlignVertical: 'top',
        paddingTop: 10,
    },
    upsellBox: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        padding: 14,
        borderRadius: 14,
        marginTop: 16,
        borderWidth: 1,
        borderColor: 'rgba(253, 230, 138, 0.35)',
    },
    upsellTitle: {
        color: '#ffffff',
        fontSize: 14,
        fontWeight: '800',
    },
    upsellSub: {
        color: 'rgba(255, 255, 255, 0.82)',
        fontSize: 12,
        marginTop: 2,
    },
    summaryCard: {
        borderRadius: 18,
        padding: 18,
        borderWidth: 1,
        borderColor: 'rgba(167, 139, 250, 0.3)',
        marginBottom: 20,
    },
    badgeMonthlyFormula: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        backgroundColor: 'rgba(251, 191, 36, 0.15)',
        paddingHorizontal: 10,
        paddingVertical: 4,
        borderRadius: 20,
        alignSelf: 'flex-start',
        marginBottom: 12,
    },
    badgeMonthlyFormulaText: {
        color: '#fbbf24',
        fontSize: 10,
        fontWeight: '800',
        letterSpacing: 0.8,
    },
    summaryTopRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 14,
    },
    summaryIcon: {
        width: 44,
        height: 44,
        borderRadius: 12,
        backgroundColor: 'rgba(139, 92, 246, 0.2)',
        alignItems: 'center',
        justifyContent: 'center',
    },
    summaryTitle: {
        fontSize: 16,
        fontWeight: '700',
        color: '#ffffff',
    },
    summaryDesc: {
        fontSize: 12,
        color: '#94a3b8',
        marginTop: 2,
    },
    priceContainer: {
        alignItems: 'flex-end',
    },
    priceValue: {
        fontSize: 22,
        fontWeight: '800',
        color: '#ffffff',
    },
    priceCurrency: {
        fontSize: 11,
        color: '#a78bfa',
    },
    priceEquivBox: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        marginTop: 12,
        paddingTop: 12,
        borderTopWidth: 1,
        borderTopColor: 'rgba(255, 255, 255, 0.08)',
    },
    priceEquivText: {
        color: '#94a3b8',
        fontSize: 12,
    },
    sectionTitle: {
        fontSize: 14,
        fontWeight: '700',
        color: '#ffffff',
        marginBottom: 10,
    },
    countryDropdown: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        paddingHorizontal: 16,
        paddingVertical: 14,
        backgroundColor: 'rgba(15, 23, 42, 0.7)',
        borderRadius: 14,
        borderWidth: 1,
        borderColor: 'rgba(167, 139, 250, 0.35)',
    },
    countryDropdownText: {
        flex: 1,
        gap: 3,
    },
    countryFlag: {
        fontSize: 22,
    },
    countryDropdownName: {
        color: '#ffffff',
        fontSize: 15,
        fontWeight: '700',
    },
    countryDialCode: {
        color: '#94a3b8',
        fontSize: 12,
    },
    paymentChoiceRow: {
        flexDirection: 'row',
        gap: 10,
        marginTop: 14,
    },
    paymentChoice: {
        flex: 1,
        minHeight: 46,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        paddingHorizontal: 10,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: 'rgba(255, 255, 255, 0.1)',
        backgroundColor: 'rgba(15, 23, 42, 0.65)',
    },
    paymentChoiceActive: {
        borderColor: 'rgba(167, 139, 250, 0.55)',
        backgroundColor: 'rgba(139, 92, 246, 0.18)',
    },
    paymentChoiceText: {
        color: '#94a3b8',
        fontSize: 13,
        fontWeight: '600',
    },
    paymentChoiceTextActive: {
        color: '#ffffff',
    },
    countryPickerOverlay: {
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        padding: 20,
        backgroundColor: 'rgba(2, 6, 23, 0.78)',
    },
    countryPickerCard: {
        width: '100%',
        maxWidth: 480,
        maxHeight: '82%',
        padding: 20,
        backgroundColor: '#0f172a',
        borderRadius: 22,
        borderWidth: 1,
        borderColor: 'rgba(255, 255, 255, 0.12)',
    },
    countryPickerHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 12,
        marginBottom: 18,
    },
    countryPickerTitle: {
        color: '#ffffff',
        fontSize: 18,
        fontWeight: '800',
    },
    countryPickerSubtitle: {
        color: '#94a3b8',
        fontSize: 12,
        marginTop: 4,
    },
    countryPickerClose: {
        width: 36,
        height: 36,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: 'rgba(255, 255, 255, 0.08)',
        borderRadius: 18,
    },
    countrySearchBox: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        paddingHorizontal: 13,
        borderWidth: 1,
        borderColor: 'rgba(255, 255, 255, 0.12)',
        borderRadius: 12,
        backgroundColor: 'rgba(2, 6, 23, 0.45)',
        marginBottom: 12,
    },
    countrySearchInput: {
        flex: 1,
        minHeight: 46,
        minWidth: 0,
        color: '#ffffff',
        fontSize: 16,
    },
    countryOptionsList: {
        maxHeight: 420,
    },
    countryLoading: {
        minHeight: 110,
        alignItems: 'center',
        justifyContent: 'center',
        gap: 12,
    },
    countryOption: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        minHeight: 62,
        paddingHorizontal: 12,
        paddingVertical: 10,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: 'transparent',
    },
    countryOptionActive: {
        backgroundColor: 'rgba(139, 92, 246, 0.16)',
        borderColor: 'rgba(167, 139, 250, 0.45)',
    },
    countryOptionFlag: {
        fontSize: 23,
    },
    countryOptionText: {
        flex: 1,
        gap: 3,
    },
    countryOptionName: {
        color: '#f8fafc',
        fontSize: 14,
        fontWeight: '700',
    },
    countryOptionDial: {
        color: '#94a3b8',
        fontSize: 12,
    },
    countryNoResults: {
        color: '#94a3b8',
        textAlign: 'center',
        paddingVertical: 24,
    },
    operatorsGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 10,
        marginBottom: 16,
    },
    operatorCard: {
        flex: 1,
        minWidth: 140,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        padding: 12,
        backgroundColor: 'rgba(15, 23, 42, 0.7)',
        borderRadius: 14,
        borderWidth: 1,
        borderColor: 'rgba(255, 255, 255, 0.1)',
        position: 'relative',
    },
    operatorCardActive: {
        backgroundColor: 'rgba(139, 92, 246, 0.2)',
        borderColor: '#8b5cf6',
    },
    operatorBadge: {
        width: 34,
        height: 34,
        borderRadius: 8,
        alignItems: 'center',
        justifyContent: 'center',
    },
    operatorBadgeText: {
        fontSize: 12,
        fontWeight: '800',
    },
    operatorName: {
        color: '#cbd5e1',
        fontSize: 13,
        fontWeight: '600',
        flex: 1,
    },
    operatorNameActive: {
        color: '#ffffff',
        fontWeight: '700',
    },
    operatorCheckCircle: {
        width: 18,
        height: 18,
        borderRadius: 9,
        backgroundColor: '#8b5cf6',
        alignItems: 'center',
        justifyContent: 'center',
    },
    formContainer: {
        marginTop: 6,
    },
    fieldLabel: {
        color: '#cbd5e1',
        fontSize: 13,
        fontWeight: '600',
        marginBottom: 8,
    },
    inputBox: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: 'rgba(15, 23, 42, 0.8)',
        borderRadius: 12,
        borderWidth: 1,
        borderColor: 'rgba(255, 255, 255, 0.12)',
        paddingHorizontal: 14,
        height: 48,
    },
    prefixText: {
        color: '#a78bfa',
        fontWeight: '700',
        fontSize: 14,
        marginRight: 8,
    },
    fieldInput: {
        flex: 1,
        color: '#ffffff',
        fontSize: 16,
        height: '100%',
        minWidth: 0,
    },
    helpText: {
        color: '#94a3b8',
        fontSize: 11,
        marginTop: 6,
        lineHeight: 16,
    },
    errorBox: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        backgroundColor: 'rgba(239, 68, 68, 0.15)',
        borderWidth: 1,
        borderColor: 'rgba(239, 68, 68, 0.3)',
        borderRadius: 10,
        padding: 12,
        marginTop: 16,
    },
    errorText: {
        color: '#f87171',
        fontSize: 12,
        flex: 1,
    },
    continuePayButton: {
        borderRadius: 14,
        overflow: 'hidden',
        marginTop: 2,
    },
    secondaryButton: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        minHeight: 46,
        marginTop: 12,
        borderRadius: 14,
        borderWidth: 1,
        borderColor: 'rgba(255, 255, 255, 0.14)',
        backgroundColor: 'rgba(15, 23, 42, 0.65)',
    },
    secondaryButtonText: {
        color: '#cbd5e1',
        fontSize: 14,
        fontWeight: '700',
    },
    recapCard: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignItems: 'center',
        gap: 12,
        padding: 16,
        borderRadius: 16,
        borderWidth: 1,
        borderColor: 'rgba(251, 191, 36, 0.35)',
        backgroundColor: 'rgba(30, 27, 75, 0.75)',
        marginBottom: 20,
    },
    recapPrice: {
        alignItems: 'flex-end',
    },
    statusIconFailed: {
        backgroundColor: 'rgba(239, 68, 68, 0.15)',
        borderColor: 'rgba(239, 68, 68, 0.35)',
    },
    payButton: {
        marginTop: 22,
        borderRadius: 14,
        overflow: 'hidden',
    },
    payGradient: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 10,
        paddingVertical: 15,
        paddingHorizontal: 20,
    },
    payButtonText: {
        color: '#ffffff',
        fontSize: 15,
        fontWeight: '700',
    },
    loadingRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
    },
    statusCard: {
        width: '100%',
        backgroundColor: '#0f172a',
        borderRadius: 22,
        padding: 24,
        alignItems: 'center',
        borderWidth: 1,
        borderColor: 'rgba(255, 255, 255, 0.12)',
    },
    modalIconRing: {
        width: 64,
        height: 64,
        borderRadius: 32,
        backgroundColor: 'rgba(16, 185, 129, 0.15)',
        borderWidth: 1,
        borderColor: 'rgba(16, 185, 129, 0.35)',
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: 16,
    },
    statusIcon: {
        width: 64,
        height: 64,
        borderRadius: 32,
        backgroundColor: 'rgba(16, 185, 129, 0.15)',
        borderWidth: 1,
        borderColor: 'rgba(16, 185, 129, 0.35)',
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: 16,
    },
    issuedCodeValue: {
        color: '#ffffff',
        fontSize: 22,
        fontWeight: '800',
        letterSpacing: 1,
        marginTop: 16,
    },
    issuedCodeExpiry: {
        color: '#94a3b8',
        fontSize: 12,
        marginTop: 6,
    },
    issuedCodeActions: {
        flexDirection: 'row',
        gap: 12,
        marginTop: 18,
    },
    issuedCodeAction: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 7,
        backgroundColor: '#4f46e5',
        borderRadius: 10,
        paddingHorizontal: 14,
        paddingVertical: 10,
    },
    issuedCodeActionText: {
        color: '#ffffff',
        fontSize: 13,
        fontWeight: '700',
    },
    codeFeedback: {
        color: '#a7f3d0',
        fontSize: 12,
        marginTop: 12,
    },
    continueButton: {
        width: '100%',
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        backgroundColor: '#059669',
        borderRadius: 12,
        paddingVertical: 13,
        marginTop: 20,
    },
    continueButtonText: {
        color: '#ffffff',
        fontSize: 14,
        fontWeight: '700',
    },
    modalTitle: {
        fontSize: 18,
        fontWeight: '800',
        color: '#ffffff',
        textAlign: 'center',
        marginBottom: 8,
    },
    modalSub: {
        fontSize: 13,
        color: '#94a3b8',
        textAlign: 'center',
        lineHeight: 18,
    },
    waitingStatusBox: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        backgroundColor: 'rgba(234, 179, 8, 0.1)',
        paddingHorizontal: 14,
        paddingVertical: 10,
        borderRadius: 10,
        marginTop: 18,
        marginBottom: 18,
        borderWidth: 1,
        borderColor: 'rgba(234, 179, 8, 0.25)',
    },
    waitingStatusText: {
        color: '#eab308',
        fontSize: 12,
        fontWeight: '600',
    },
    directAccessButton: {
        width: '100%',
        borderRadius: 12,
        overflow: 'hidden',
    },
    directAccessGradient: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        paddingVertical: 13,
    },
    directAccessText: {
        color: '#ffffff',
        fontSize: 14,
        fontWeight: '700',
    },
});
