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
import { MAX_PLAN_MONTHS, MIN_PLAN_MONTHS, PLANS, PLAN_ORDER, PlanId, PaidPlanId, formatPlanPrice, planForOrderId } from '../lib/plans';
import {
    clearPendingSasPayPayment,
    getPendingSasPayPayment,
    getPendingSasPayOrder,
    savePendingSasPayOrderId,
    savePendingSasPayPayment,
} from '../lib/access';
import { activePlan } from '../lib/social';
import { SASPAY_SUPPORTED_COUNTRY_CODES } from '../lib/saspayCountries';
import { PAYMENT_BG_IMAGE } from '../data/media';
import { TYPE } from '../components/social/type';
import { TopProgressBar } from '../components/TopProgressBar';
import { PaymentStep, StepIndicator } from '../components/payment/StepIndicator';
import { C, A } from '../components/social/theme';
import { PlanDurationModal } from '../components/payment/PlanDurationModal';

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
            { key: 'togocel', name: 'Togocel · Mixx Togo', short: 'TM', color: '#eab308', textColor: '#000' },
            { key: 'moov_tg', name: 'Moov Flooz', short: 'FL', color: '#3b82f6', textColor: '#fff' },
        ],
    },
    {
        id: 'SN', name: 'Sénégal', flag: '🇸🇳', dialCode: '+221', phonePlaceholder: '77 123 45 67',
        minDigits: 9, maxDigits: 9,
        operators: [
            { key: 'orange_sn', name: 'Orange Money', short: 'OM', color: '#f97316' },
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
    ...([
        ['ZM', 'Zambie', '🇿🇲'],
        ['CD', 'Congo-Kinshasa', '🇨🇩'],
        ['US', 'États-Unis', '🇺🇸'],
        ['UG', 'Ouganda', '🇺🇬'],
        ['TZ', 'Tanzanie', '🇹🇿'],
        ['SL', 'Sierra Leone', '🇸🇱'],
        ['RW', 'Rwanda', '🇷🇼'],
        ['NG', 'Nigeria', '🇳🇬'],
        ['NE', 'Niger', '🇳🇪'],
        ['MZ', 'Mozambique', '🇲🇿'],
        ['MW', 'Malawi', '🇲🇼'],
        ['KE', 'Kenya', '🇰🇪'],
        ['IN', 'Inde', '🇮🇳'],
        ['GN', 'Guinée', '🇬🇳'],
        ['GM', 'Gambie', '🇬🇲'],
        ['GH', 'Ghana', '🇬🇭'],
        ['GA', 'Gabon', '🇬🇦'],
        ['CM', 'Cameroun', '🇨🇲'],
        ['CG', 'Congo-Brazzaville', '🇨🇬'],
        ['CA', 'Canada', '🇨🇦'],
    ] as const).map(([id, name, flag]) => ({
        id,
        name,
        flag,
        dialCode: '',
        phonePlaceholder: '',
        minDigits: 0,
        maxDigits: 0,
        operators: [],
    })),
];
const SUPPORTED_COUNTRY_CODE_SET = new Set<string>(SASPAY_SUPPORTED_COUNTRY_CODES);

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

    // Formules : Standard 30 000 XOF, Premium 50 000 XOF (prélevés en FCFA), Sur mesure sur demande.
    // Affichées en USD en anglais, en FCFA en français.
    const numberLocale = language === 'en' ? 'en-US' : 'fr-FR';
    const paidPlan: PaidPlanId = selectedPlan === 'premium' ? 'premium' : 'standard';
    const planInfo = PLANS[paidPlan];
    const [selectedMonths, setSelectedMonths] = useState(1);
    const [currentOrderMonths, setCurrentOrderMonths] = useState<number | null>(null);
    const [durationModalPlan, setDurationModalPlan] = useState<PaidPlanId | null>(null);
    const [durationDraftMonths, setDurationDraftMonths] = useState(1);
    const priceFCFA = (planInfo.priceXof ?? 30000) * selectedMonths;
    const newOrderId = (plan: PaidPlanId) => `${plan === 'premium' ? 'PREM' : 'PASS'}-${Date.now()}`;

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
            .then(async (pendingPayment) => {
                if (!mounted) return;
                if (!pendingPayment) {
                    if (selectedPlan !== 'custom') {
                        setDurationDraftMonths(selectedMonths);
                        setDurationModalPlan(selectedPlan === 'premium' ? 'premium' : 'standard');
                    }
                    return;
                }
                const pendingPlan = planForOrderId(pendingPayment.orderId);
                if (
                    !pendingPlan
                    || pendingPayment.unitPriceXof !== PLANS[pendingPlan].priceXof
                ) {
                    await clearPendingSasPayPayment();
                    if (selectedPlan !== 'custom') {
                        setDurationDraftMonths(selectedMonths);
                        setDurationModalPlan(selectedPlan === 'premium' ? 'premium' : 'standard');
                    }
                    return;
                }
                setCurrentPaymentId(pendingPayment.paymentId);
                setCurrentOrderId(pendingPayment.orderId);
                setCurrentOrderMonths(pendingPayment.months);
                setSelectedMonths(pendingPayment.months ?? 1);
                setPaymentPlan(pendingPlan);
                setCurrentPaymentKind(pendingPayment.kind);
                setCheckoutUrl(pendingPayment.checkoutUrl);
                showWaiting();
                return;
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
                const activeCountries = new Map(result.countries.map((country) => [country.isoCode, country]));
                const supportedCountries = COUNTRIES.filter((country) =>
                    SUPPORTED_COUNTRY_CODE_SET.has(country.id) && activeCountries.has(country.id)
                ).map((country) => ({
                    ...country,
                    currency: activeCountries.get(country.id)?.currency ?? country.currency,
                }));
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
        setCurrentOrderMonths(null);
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
            const res = await checkSasPayPaymentStatus(
                paymentId,
                orderId,
                currentPaymentKind,
                currentOrderMonths ?? selectedMonths
            );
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

    const pendingIsForSelectedPlan = () =>
        planForOrderId(currentOrderId) === paidPlan && currentOrderMonths === selectedMonths;

    const handleSelectPlan = async (plan: PlanId) => {
        if (plan === 'standard' && premiumActive) {
            setErrorMessage(en
                ? 'Your Premium plan is active: it already includes everything in Standard.'
                : 'Votre formule Premium est active : elle inclut déjà tout le Standard.');
            return;
        }
        setErrorMessage(null);
        if (plan !== 'custom') {
            setDurationDraftMonths(plan === selectedPlan ? selectedMonths : 1);
            setDurationModalPlan(plan);
            return;
        }
        setPaymentPlan(plan);
        if (currentOrderId) {
            try {
                await resetPendingPayment();
            } catch (resetError: unknown) {
                console.error('Unable to clear the pending payment.', resetError);
            }
        }
    };

    const confirmDurationSelection = async () => {
        if (!durationModalPlan) return;
        const plan = durationModalPlan;
        const months = Math.max(MIN_PLAN_MONTHS, Math.min(MAX_PLAN_MONTHS, durationDraftMonths));
        setPaymentPlan(plan);
        setSelectedMonths(months);
        setDurationModalPlan(null);
        setStep(2);
        if (currentOrderId && (
            planForOrderId(currentOrderId) !== plan
            || currentOrderMonths !== months
        )) {
            try {
                await resetPendingPayment();
            } catch (resetError: unknown) {
                console.error('Unable to clear the pending payment.', resetError);
                setErrorMessage('Impossible de réinitialiser le paiement en attente. Réessayez.');
            }
        }
    };

    const handlePayment = async () => {
        setErrorMessage(null);
        if (currentPaymentId && currentOrderId && pendingIsForSelectedPlan()) {
            showWaiting();
            if (checkoutUrl) await openCheckoutUrl(checkoutUrl);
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
            const orderId = currentPaymentKind === 'softpay'
                && currentPaymentId
                && currentOrderId
                && pendingIsForSelectedPlan()
                ? currentOrderId
                : pendingOrder?.kind === 'softpay'
                    && planForOrderId(pendingOrder.orderId) === paidPlan
                    && pendingOrder.months === selectedMonths
                    && pendingOrder.unitPriceXof === planInfo.priceXof
                    ? pendingOrder.orderId
                    : newOrderId(paidPlan);
            await savePendingSasPayOrderId(uid, orderId, 'softpay', selectedMonths, planInfo.priceXof);
            setCurrentOrderId(orderId);
            setCurrentOrderMonths(selectedMonths);
            setCurrentPaymentKind('softpay');
            const result = await initiateSasPayPayment({
                orderId,
                months: selectedMonths,
                network: selectedOperatorKey,
                paymentPhone: cleanDigits,
                ...(selectedOperator?.otpHint ? { otp: cleanOtp } : {}),
            });

            if (!result.success || !result.paymentId) {
                setErrorMessage(result.error || 'Erreur lors de l’envoi de la demande de paiement.');
                return;
            }
            if (result.amountXOF !== priceFCFA) {
                await resetPendingPayment();
                setErrorMessage('Le montant confirmé par le serveur ne correspond pas au total affiché. Aucun paiement n’a été ouvert.');
                return;
            }

            const url = result.checkoutUrl ?? null;
            await savePendingSasPayPayment(uid, {
                paymentId: result.paymentId,
                orderId,
                checkoutUrl: url,
                kind: 'softpay',
                months: selectedMonths,
                unitPriceXof: planInfo.priceXof,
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
            if (checkoutUrl) await openCheckoutUrl(checkoutUrl);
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
            const orderId = currentPaymentKind === 'checkout'
                && currentPaymentId
                && currentOrderId
                && pendingIsForSelectedPlan()
                ? currentOrderId
                : pendingOrder?.kind === 'checkout'
                    && planForOrderId(pendingOrder.orderId) === paidPlan
                    && pendingOrder.months === selectedMonths
                    && pendingOrder.unitPriceXof === planInfo.priceXof
                    ? pendingOrder.orderId
                    : newOrderId(paidPlan);
            await savePendingSasPayOrderId(uid, orderId, 'checkout', selectedMonths, planInfo.priceXof);
            setCurrentOrderId(orderId);
            setCurrentOrderMonths(selectedMonths);
            setCurrentPaymentKind('checkout');

            const result = await createSasPayHostedCheckout({
                orderId,
                months: selectedMonths,
                country: selectedCountryId,
                customerName: normalizedName,
                customerEmail: normalizedEmail,
            });
            if (!result.success || !result.sessionId) {
                setErrorMessage(result.error || 'Impossible de créer la session de paiement.');
                return;
            }
            if (result.amountXOF !== priceFCFA) {
                await resetPendingPayment();
                setErrorMessage('Le montant confirmé par le serveur ne correspond pas au total affiché. Aucune page de paiement n’a été ouverte.');
                return;
            }

            const url = result.checkoutUrl ?? null;
            await savePendingSasPayPayment(uid, {
                paymentId: result.sessionId,
                orderId,
                checkoutUrl: url,
                kind: 'checkout',
                months: selectedMonths,
                unitPriceXof: planInfo.priceXof,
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
            <Feather name="alert-circle" size={16} color={C.danger} />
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
            <Feather name="arrow-left" size={16} color={C.slate} />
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
                colors={[A('bg', 85), A('bg', 94), C.bg]}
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
                    <Feather name="arrow-left" size={20} color={C.strong} />
                    <Text style={styles.backButtonText}>{en ? 'Back' : 'Retour'}</Text>
                </TouchableOpacity>
                <View style={styles.secureBadge}>
                    <Feather name="lock" size={12} color={C.green} />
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
                                <Feather name="check-circle" size={15} color={C.success} />
                                <Text style={styles.currentPlanText}>
                                    {en
                                            ? `Current plan: ${PLANS[currentPlan].name.en}, until ${new Date(account.expiresAt).toLocaleDateString(numberLocale)}. Renewing adds ${selectedMonths * 30} days; switching plans starts that duration today.`
                                            : `Formule actuelle : ${PLANS[currentPlan].name.fr}, jusqu’au ${new Date(account.expiresAt).toLocaleDateString(numberLocale)}. Renouveler ajoute ${selectedMonths * 30} jours ; changer de formule démarre cette durée aujourd’hui.`}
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
                                                <Feather name="zap" size={10} color={C.onGold} />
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
                                            {active && <Feather name="check" size={11} color={C.onAccent} />}
                                        </View>
                                    </TouchableOpacity>
                                );
                            })}
                        </View>

                        <LinearGradient
                            colors={selectedPlan === 'premium'
                                ? [A('accentAlt', 32), A('deep', 80)]
                                : [A('accent', 18), A('panel2', 75)]}
                            style={styles.summaryCard}
                        >
                            <View style={styles.summaryTopRow}>
                                <View style={styles.summaryIcon}>
                                    <Feather
                                        name={selectedPlan === 'premium' ? 'zap' : selectedPlan === 'custom' ? 'message-circle' : 'video'}
                                        size={22}
                                        color={selectedPlan === 'premium' ? C.gold : C.violet}
                                    />
                                </View>
                                <View style={{ flex: 1 }}>
                                    <Text style={styles.summaryTitle}>
                                        {en ? `${PLANS[selectedPlan].name.en} plan` : `Formule ${PLANS[selectedPlan].name.fr}`}
                                    </Text>
                                    <Text style={styles.summaryDesc}>
                                        {selectedPlan === 'custom'
                                            ? en ? 'Tell us what you want, we reply to you directly.' : 'Dites-nous ce que vous voulez, on vous répond directement.'
                                            : en
                                                ? `${selectedMonths} ${selectedMonths === 1 ? 'month' : 'months'} • ${selectedMonths * 30} days of access`
                                                : `${selectedMonths} mois • ${selectedMonths * 30} jours d’accès`}
                                    </Text>
                                </View>
                            </View>
                            {selectedPlan !== 'custom' && (
                                <View style={styles.durationSummaryRow}>
                                    <Text style={styles.durationSummaryLabel}>{en ? 'Total to pay' : 'Total à payer'}</Text>
                                    <Text style={styles.durationSummaryPrice}>
                                        {formatPlanPrice(PLANS[paidPlan], language, selectedMonths)}
                                    </Text>
                                </View>
                            )}
                            <View style={styles.featureList}>
                                {PLANS[selectedPlan].features[language].map((feature) => (
                                    <View key={feature} style={styles.featureRow}>
                                        <Feather name="check" size={13} color={C.success} />
                                        <Text style={styles.featureText}>{feature}</Text>
                                    </View>
                                ))}
                            </View>
                            {en && selectedPlan !== 'custom' && (
                                <View style={styles.priceEquivBox}>
                                    <Feather name="info" size={13} color={C.muted} />
                                    <Text style={styles.priceEquivText}>
                                        {`Total: ${priceFCFA.toLocaleString(numberLocale)} CFA francs for ${selectedMonths} ${selectedMonths === 1 ? 'month' : 'months'} via Mobile Money`}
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
                                colors={[C.accent, C.indigo2]}
                                start={{ x: 0, y: 0 }}
                                end={{ x: 1, y: 0 }}
                                style={styles.payGradient}
                            >
                                <Text style={styles.payButtonText}>{en ? 'Continue' : 'Continuer'}</Text>
                                <Feather name="arrow-right" size={18} color={C.onAccent} />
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
                                placeholderTextColor={C.faint}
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
                                placeholderTextColor={C.faint}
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
                                placeholderTextColor={C.faint}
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
                                colors={[C.accent, C.indigo2]}
                                start={{ x: 0, y: 0 }}
                                end={{ x: 1, y: 0 }}
                                style={styles.payGradient}
                            >
                                {customSending
                                    ? <ActivityIndicator size="small" color={C.onAccent} />
                                    : <Feather name="send" size={18} color={C.onAccent} />}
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
                                    {en
                                        ? `${selectedMonths} ${selectedMonths === 1 ? 'month' : 'months'} • ${selectedMonths * 30} days of access`
                                        : `${selectedMonths} mois • ${selectedMonths * 30} jours d’accès`}
                                </Text>
                            </View>
                            <View style={styles.recapPrice}>
                                <Text style={styles.priceValue}>{formatPlanPrice(PLANS[paidPlan], language, selectedMonths)}</Text>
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
                            <Feather name="chevron-down" size={18} color={C.lilac} />
                        </TouchableOpacity>

                        {currentCountry.operators.length > 0 ? (
                            <View style={styles.paymentChoiceRow}>
                                <TouchableOpacity
                                    style={[styles.paymentChoice, !showOtherMethods && styles.paymentChoiceActive]}
                                    onPress={() => setShowOtherMethods(false)}
                                    activeOpacity={0.8}
                                >
                                    <Feather name="smartphone" size={16} color={!showOtherMethods ? C.lilac : C.muted} />
                                    <Text style={[styles.paymentChoiceText, !showOtherMethods && styles.paymentChoiceTextActive]}>
                                        Mobile Money
                                    </Text>
                                </TouchableOpacity>
                                <TouchableOpacity
                                    style={[styles.paymentChoice, showOtherMethods && styles.paymentChoiceActive]}
                                    onPress={() => setShowOtherMethods(true)}
                                    activeOpacity={0.8}
                                >
                                    <Feather name="credit-card" size={16} color={showOtherMethods ? C.lilac : C.muted} />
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
                                                        <Feather name="check" size={11} color={C.onAccent} />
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
                                            placeholderTextColor={C.faint}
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
                                                    placeholderTextColor={C.faint}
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
                                    colors={[C.accent, C.indigo2]}
                                    start={{ x: 0, y: 0 }}
                                    end={{ x: 1, y: 0 }}
                                    style={styles.payGradient}
                                >
                                    {loading ? (
                                        <View style={styles.loadingRow}>
                                            <ActivityIndicator size="small" color={C.onAccent} />
                                            <Text style={styles.payButtonText}>Envoi de la demande...</Text>
                                        </View>
                                    ) : (
                                        <>
                                            <Text style={styles.payButtonText}>
                                                {language === 'en'
                                                        ? `Pay ${formatPlanPrice(PLANS[paidPlan], 'en', selectedMonths)} total`
                                                        : `Payer ${priceFCFA.toLocaleString(numberLocale)} FCFA au total`}
                                            </Text>
                                            <Feather name="check-circle" size={20} color={C.onAccent} />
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
                                        placeholderTextColor={C.faint}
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
                                        placeholderTextColor={C.faint}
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
                                        ? 'Our app adds no fee: it sends the displayed plan price. Your payment provider may charge its own fees.'
                                        : 'Notre site n’ajoute aucun frais : le paiement est envoyé au prix affiché. Votre opérateur peut facturer ses propres frais.'}
                                </Text>
                                <TouchableOpacity
                                    style={[styles.directAccessButton, { marginTop: 10 }]}
                                    onPress={handleHostedCheckout}
                                    disabled={loading}
                                    activeOpacity={0.85}
                                >
                                    <LinearGradient
                                        colors={[C.accent, C.indigo2]}
                                        style={styles.directAccessGradient}
                                    >
                                        {loading ? (
                                            <ActivityIndicator size="small" color={C.onAccent} />
                                        ) : (
                                            <Feather name="external-link" size={16} color={C.onAccent} />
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
                            <Feather name="check" size={30} color={C.success} />
                        </View>
                        <Text style={styles.modalTitle}>{en ? 'Request sent!' : 'Demande envoyée !'}</Text>
                        <Text style={styles.modalSub}>
                            {en
                                ? 'We will contact you shortly to discuss your request and its price.'
                                : 'Nous vous recontactons rapidement pour discuter de votre demande et de son prix.'}
                        </Text>
                        <TouchableOpacity style={styles.continueButton} onPress={goToVideos}>
                            <Text style={styles.continueButtonText}>{en ? 'Watch the videos' : 'Voir les vidéos'}</Text>
                            <Feather name="arrow-right" size={18} color={C.onAccent} />
                        </TouchableOpacity>
                        <TouchableOpacity onPress={() => goToStep(2)} style={{ marginTop: 14, padding: 8 }}>
                            <Text style={styles.linkText}>{en ? 'Send another request' : 'Envoyer une autre demande'}</Text>
                        </TouchableOpacity>
                    </View>
                )}

                {step === 3 && !isCustom && activated !== null && (
                    <View style={styles.statusCard}>
                        <View style={styles.statusIcon}>
                            <Feather name="check" size={30} color={C.success} />
                        </View>
                        <Text style={styles.modalTitle}>
                            {activated?.plan === 'premium'
                                ? en ? 'Welcome to Premium!' : 'Bienvenue en Premium !'
                                : en ? 'Account activated!' : 'Compte activé !'}
                        </Text>
                        <Text style={styles.modalSub}>
                            {en
                            ? `Your ${activated?.plan === 'premium' ? 'Premium' : 'Standard'} plan is active for ${selectedMonths} ${selectedMonths === 1 ? 'month' : 'months'} on your account${account?.username ? ` @${account.username}` : ''}.`
                            : `Votre formule ${activated?.plan === 'premium' ? 'Premium' : 'Standard'} est active pour ${selectedMonths} mois sur votre compte${account?.username ? ` @${account.username}` : ''}.`}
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
                                    colors={[C.accentAlt, C.indigo]}
                                    start={{ x: 0, y: 0 }}
                                    end={{ x: 1, y: 1 }}
                                    style={styles.upsellBox}
                                >
                                    <Feather name="zap" size={18} color={C.gold} />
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
                                    <Feather name="arrow-right" size={16} color={C.onAccent} />
                                </LinearGradient>
                            </TouchableOpacity>
                        )}
                        <TouchableOpacity style={styles.continueButton} onPress={goToVideos}>
                            <Text style={styles.continueButtonText}>{en ? 'Watch the videos' : 'Voir les vidéos'}</Text>
                            <Feather name="arrow-right" size={18} color={C.onAccent} />
                        </TouchableOpacity>
                    </View>
                )}

                {step === 3 && !isCustom && activated === null && paymentFailed && (
                    <View style={styles.statusCard}>
                        <View style={[styles.statusIcon, styles.statusIconFailed]}>
                            <Feather name="x" size={30} color={C.danger} />
                        </View>
                        <Text style={styles.modalTitle}>{en ? 'Payment failed' : 'Paiement non abouti'}</Text>
                        {errorMessage && <Text style={styles.modalSub}>{errorMessage}</Text>}
                        <TouchableOpacity
                            style={[styles.directAccessButton, { marginTop: 20 }]}
                            onPress={() => goToStep(2)}
                            activeOpacity={0.85}
                        >
                            <LinearGradient colors={[C.accent, C.indigo2]} style={styles.directAccessGradient}>
                                <Feather name="refresh-cw" size={16} color={C.onAccent} />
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
                                    ? 'A payment request is pending. Approve it on your phone.'
                                    : 'Une demande de paiement est en attente. Validez-la sur votre téléphone.'}
                        </Text>
                        {checkoutUrl ? (
                            <>
                                <Text style={[styles.modalSub, { marginTop: 6, color: C.violet }]}>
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
                            <Text style={[styles.modalSub, { marginTop: 6, color: C.violet }]}>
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
                                colors={[C.accent, C.indigo2]}
                                style={styles.directAccessGradient}
                            >
                                <Feather name="refresh-cw" size={16} color={C.onAccent} />
                                <Text style={styles.directAccessText}>
                                    {language === 'en' ? 'I approved the payment, check' : 'J’ai validé mon code PIN, vérifier'}
                                </Text>
                            </LinearGradient>
                        </TouchableOpacity>

                        <TouchableOpacity
                            style={{ marginTop: 14, padding: 8 }}
                            onPress={() => goToStep(2)}
                        >
                            <Text style={{ color: C.muted, fontSize: 13, textDecorationLine: 'underline' }}>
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
                                <Feather name="x" size={18} color={C.slate} />
                            </TouchableOpacity>
                        </View>

                        <View style={styles.countrySearchBox}>
                            <Feather name="search" size={17} color={C.muted} />
                            <TextInput
                                style={styles.countrySearchInput}
                                value={countrySearch}
                                onChangeText={setCountrySearch}
                                placeholder={language === 'en' ? 'Search a country...' : 'Rechercher un pays...'}
                                placeholderTextColor={C.faint}
                                autoCapitalize="none"
                                autoCorrect={false}
                            />
                            {countrySearch.length > 0 && (
                                <TouchableOpacity
                                    onPress={() => setCountrySearch('')}
                                    accessibilityLabel={language === 'en' ? 'Clear search' : 'Effacer la recherche'}
                                >
                                    <Feather name="x-circle" size={17} color={C.muted} />
                                </TouchableOpacity>
                            )}
                        </View>

                        {countryListLoading ? (
                            <View style={styles.countryLoading}>
                                <ActivityIndicator size="small" color={C.violet} />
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
                                            {isSelected && <Feather name="check-circle" size={18} color={C.violet} />}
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

            <PlanDurationModal
                visible={durationModalPlan !== null}
                plan={durationModalPlan}
                months={durationDraftMonths}
                onChangeMonths={setDurationDraftMonths}
                onCancel={() => setDurationModalPlan(null)}
                onConfirm={() => { void confirmDurationSelection(); }}
            />

        </ImageBackground>
    );
};

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: C.bg,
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
        backgroundColor: A('header', 70),
        borderBottomWidth: 1,
        borderBottomColor: A('ink', 8),
    },
    backButton: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
    },
    backButtonText: {
        color: C.strong,
        fontSize: 14,
        fontWeight: '600',
    },
    secureBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        backgroundColor: A('green', 10),
        paddingHorizontal: 10,
        paddingVertical: 5,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: A('green', 30),
    },
    secureBadgeText: {
        color: C.green,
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
        backgroundColor: A('green', 10),
        borderWidth: 1,
        borderColor: A('green', 35),
    },
    currentPlanText: {
        flex: 1,
        color: C.successText,
        fontSize: 12,
        lineHeight: 18,
        fontWeight: '500',
    },
    plansHeading: {
        ...TYPE.title,
        color: C.strong,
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
        borderColor: A('line', 22),
        backgroundColor: A('panel', 72),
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
        borderColor: A('gold', 45),
        backgroundColor: A('deep2', 40),
    },
    planCardActive: {
        borderColor: C.violet,
        backgroundColor: A('deepSel', 45),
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
        backgroundColor: C.gold,
    },
    planBadgeText: {
        color: C.onGold,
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
        color: C.soft,
        fontSize: 15,
        fontWeight: '800',
    },
    planNameActive: {
        color: C.strong,
    },
    planTagline: {
        color: C.muted,
        fontSize: 11,
        marginTop: 3,
    },
    planPrice: {
        color: C.lilac,
        fontSize: 17,
        fontWeight: '800',
    },
    planPriceActive: {
        color: C.strong,
    },
    planUnit: {
        color: C.muted,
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
        borderColor: A('line', 50),
        alignItems: 'center',
        justifyContent: 'center',
    },
    planRadioActive: {
        borderColor: C.accent,
        backgroundColor: C.accent,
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
        color: C.soft,
        fontSize: 13,
    },
    linkText: {
        color: C.lilac,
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
        borderColor: A('gold', 35),
    },
    upsellTitle: {
        color: C.onAccent,
        fontSize: 14,
        fontWeight: '800',
    },
    upsellSub: {
        color: C.onAccent,
        opacity: 0.8,
        fontSize: 12,
        marginTop: 2,
    },
    summaryCard: {
        borderRadius: 18,
        padding: 18,
        borderWidth: 1,
        borderColor: A('violet', 30),
        marginBottom: 20,
    },
    badgeMonthlyFormula: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        backgroundColor: A('amber', 15),
        paddingHorizontal: 10,
        paddingVertical: 4,
        borderRadius: 20,
        alignSelf: 'flex-start',
        marginBottom: 12,
    },
    badgeMonthlyFormulaText: {
        color: C.amber,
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
        backgroundColor: A('accent', 20),
        alignItems: 'center',
        justifyContent: 'center',
    },
    summaryTitle: {
        ...TYPE.heading,
        color: C.strong,
    },
    summaryDesc: {
        fontSize: 12,
        color: C.muted,
        marginTop: 2,
    },
    durationSummaryRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginTop: 14,
        paddingTop: 12,
        borderTopWidth: 1,
        borderTopColor: A('line', 20),
    },
    durationSummaryLabel: {
        color: C.muted,
        fontSize: 12,
        fontWeight: '600',
    },
    durationSummaryPrice: {
        color: C.strong,
        fontSize: 17,
        fontWeight: '800',
    },
    priceContainer: {
        alignItems: 'flex-end',
    },
    priceValue: {
        fontSize: 22,
        fontWeight: '800',
        color: C.strong,
    },
    priceCurrency: {
        fontSize: 11,
        color: C.violet,
    },
    priceEquivBox: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        marginTop: 12,
        paddingTop: 12,
        borderTopWidth: 1,
        borderTopColor: A('ink', 8),
    },
    priceEquivText: {
        color: C.muted,
        fontSize: 12,
    },
    sectionTitle: {
        ...TYPE.title,
        color: C.strong,
        marginBottom: 10,
    },
    countryDropdown: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        paddingHorizontal: 16,
        paddingVertical: 14,
        backgroundColor: A('panel', 70),
        borderRadius: 14,
        borderWidth: 1,
        borderColor: A('violet', 35),
    },
    countryDropdownText: {
        flex: 1,
        gap: 3,
    },
    countryFlag: {
        fontSize: 22,
    },
    countryDropdownName: {
        color: C.strong,
        fontSize: 15,
        fontWeight: '700',
    },
    countryDialCode: {
        color: C.muted,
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
        borderColor: A('ink', 10),
        backgroundColor: A('panel', 65),
    },
    paymentChoiceActive: {
        borderColor: A('violet', 55),
        backgroundColor: A('accent', 18),
    },
    paymentChoiceText: {
        color: C.muted,
        fontSize: 13,
        fontWeight: '600',
    },
    paymentChoiceTextActive: {
        color: C.strong,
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
        backgroundColor: C.panel,
        borderRadius: 22,
        borderWidth: 1,
        borderColor: A('ink', 12),
    },
    countryPickerHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 12,
        marginBottom: 18,
    },
    countryPickerTitle: {
        color: C.strong,
        fontSize: 18,
        fontWeight: '800',
    },
    countryPickerSubtitle: {
        color: C.muted,
        fontSize: 12,
        marginTop: 4,
    },
    countryPickerClose: {
        width: 36,
        height: 36,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: A('ink', 8),
        borderRadius: 18,
    },
    countrySearchBox: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        paddingHorizontal: 13,
        borderWidth: 1,
        borderColor: A('ink', 12),
        borderRadius: 12,
        backgroundColor: 'rgba(2, 6, 23, 0.45)',
        marginBottom: 12,
    },
    countrySearchInput: {
        flex: 1,
        minHeight: 46,
        minWidth: 0,
        color: C.strong,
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
        backgroundColor: A('accent', 16),
        borderColor: A('violet', 45),
    },
    countryOptionFlag: {
        fontSize: 23,
    },
    countryOptionText: {
        flex: 1,
        gap: 3,
    },
    countryOptionName: {
        color: C.text,
        fontSize: 14,
        fontWeight: '700',
    },
    countryOptionDial: {
        color: C.muted,
        fontSize: 12,
    },
    countryNoResults: {
        color: C.muted,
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
        backgroundColor: A('panel', 70),
        borderRadius: 14,
        borderWidth: 1,
        borderColor: A('ink', 10),
        position: 'relative',
    },
    operatorCardActive: {
        backgroundColor: A('accent', 20),
        borderColor: C.accent,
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
        color: C.slate,
        fontSize: 13,
        fontWeight: '600',
        flex: 1,
    },
    operatorNameActive: {
        color: C.strong,
        fontWeight: '700',
    },
    operatorCheckCircle: {
        width: 18,
        height: 18,
        borderRadius: 9,
        backgroundColor: C.accent,
        alignItems: 'center',
        justifyContent: 'center',
    },
    formContainer: {
        marginTop: 6,
    },
    fieldLabel: {
        color: C.slate,
        fontSize: 13,
        fontWeight: '600',
        marginBottom: 8,
    },
    inputBox: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: A('panel', 80),
        borderRadius: 12,
        borderWidth: 1,
        borderColor: A('ink', 12),
        paddingHorizontal: 14,
        height: 48,
    },
    prefixText: {
        color: C.violet,
        fontWeight: '700',
        fontSize: 14,
        marginRight: 8,
    },
    fieldInput: {
        flex: 1,
        color: C.strong,
        fontSize: 16,
        height: '100%',
        minWidth: 0,
    },
    helpText: {
        color: C.muted,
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
        color: C.danger,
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
        borderColor: A('ink', 14),
        backgroundColor: A('panel', 65),
    },
    secondaryButtonText: {
        color: C.slate,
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
        borderColor: A('amber', 35),
        backgroundColor: A('deep', 75),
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
        color: C.onAccent,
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
        backgroundColor: C.panel,
        borderRadius: 22,
        padding: 24,
        alignItems: 'center',
        borderWidth: 1,
        borderColor: A('ink', 12),
    },
    modalIconRing: {
        width: 64,
        height: 64,
        borderRadius: 32,
        backgroundColor: A('green', 15),
        borderWidth: 1,
        borderColor: A('green', 35),
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: 16,
    },
    statusIcon: {
        width: 64,
        height: 64,
        borderRadius: 32,
        backgroundColor: A('green', 15),
        borderWidth: 1,
        borderColor: A('green', 35),
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: 16,
    },
    issuedCodeValue: {
        color: C.strong,
        fontSize: 22,
        fontWeight: '800',
        letterSpacing: 1,
        marginTop: 16,
    },
    issuedCodeExpiry: {
        color: C.muted,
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
        backgroundColor: C.indigo,
        borderRadius: 10,
        paddingHorizontal: 14,
        paddingVertical: 10,
    },
    issuedCodeActionText: {
        color: C.onAccent,
        fontSize: 13,
        fontWeight: '700',
    },
    codeFeedback: {
        color: C.successText2,
        fontSize: 12,
        marginTop: 12,
    },
    continueButton: {
        width: '100%',
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        backgroundColor: C.greenDeep,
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
        ...TYPE.title,
        color: C.strong,
        textAlign: 'center',
        marginBottom: 8,
    },
    modalSub: {
        fontSize: 13,
        color: C.muted,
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
        color: C.onAccent,
        fontSize: 14,
        fontWeight: '700',
    },
});
