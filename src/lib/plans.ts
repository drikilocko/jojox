// VIP plans shown on the payment page. Prices are charged in XOF (FCFA);
// English shows the USD equivalent at 1 USD = 610 FCFA. The server
// (saspay-checkout) holds the authoritative monthly price for each order prefix.

export type PlanId = 'standard' | 'premium' | 'custom';
export type PaidPlanId = Exclude<PlanId, 'custom'>;
export const MIN_PLAN_MONTHS = 1;
export const MAX_PLAN_MONTHS = 100;

export interface PlanInfo {
    id: PlanId;
    orderPrefix: 'PASS' | 'PREM' | null;
    priceXof: number | null;
    priceUsd: number | null;
    name: { fr: string; en: string };
    tagline: { fr: string; en: string };
    features: { fr: string[]; en: string[] };
}

export const PLANS: Record<PlanId, PlanInfo> = {
    standard: {
        id: 'standard',
        orderPrefix: 'PASS',
        priceXof: 30000,
        priceUsd: 49.18,
        name: { fr: 'Standard', en: 'Standard' },
        tagline: { fr: 'Accédez aux vidéos réservées aux membres', en: 'Access videos reserved for members' },
        features: {
            fr: ['Vidéos réservées aux membres', 'Messagerie privée avec Jojo', 'Abonnement de 30 jours'],
            en: ['Members-only videos', 'Private messaging with Jojo', '30-day subscription'],
        },
    },
    premium: {
        id: 'premium',
        orderPrefix: 'PREM',
        priceXof: 50000,
        priceUsd: 82,
        name: { fr: 'Premium', en: 'Premium' },
        tagline: { fr: 'Toute la bibliothèque, avec les vidéos Premium', en: 'The full library, including Premium videos' },
        features: {
            fr: ['Tout l’accès Standard', 'Vidéos exclusives réservées aux membres Premium', 'Abonnement de 30 jours'],
            en: ['Everything in Standard', 'Exclusive videos for Premium members', '30-day subscription'],
        },
    },
    custom: {
        id: 'custom',
        orderPrefix: null,
        priceXof: null,
        priceUsd: null,
        name: { fr: 'Sur mesure', en: 'Custom' },
        tagline: { fr: 'Une demande qui ne figure pas dans les formules ?', en: 'Have a request beyond these plans?' },
        features: {
            fr: ['Décrivez votre besoin', 'Échange direct avec Jojo', 'Tarif selon la demande'],
            en: ['Tell us what you need', 'Discuss it directly with Jojo', 'Price based on your request'],
        },
    },
};

export const PLAN_ORDER: PlanId[] = ['standard', 'premium', 'custom'];

export const planForOrderId = (orderId: string | null | undefined): PaidPlanId | null =>
    orderId?.startsWith('PREM-') ? 'premium' : orderId?.startsWith('PASS-') ? 'standard' : null;

/** Formats the total for the requested number of monthly periods. */
export const formatPlanPrice = (plan: PlanInfo, language: 'fr' | 'en', months = 1): string => {
    if (plan.priceXof === null || plan.priceUsd === null) {
        return language === 'en' ? 'On request' : 'Sur devis';
    }
    const totalXof = plan.priceXof * months;
    const totalUsd = Math.round(plan.priceUsd * months * 100) / 100;
    return language === 'en'
        ? new Intl.NumberFormat('en-US', {
            style: 'currency',
            currency: 'USD',
            minimumFractionDigits: 0,
            maximumFractionDigits: 2,
        }).format(totalUsd)
        : `${totalXof.toLocaleString('fr-FR')} FCFA`;
};
