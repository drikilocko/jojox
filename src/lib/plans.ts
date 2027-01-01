// VIP plans shown on the payment page. Prices are charged in XOF (FCFA);
// English shows the USD equivalent at 1 USD = 610 FCFA. The server
// (saspay-checkout) holds the authoritative price for each order prefix.

export type PlanId = 'standard' | 'premium' | 'custom';
export type PaidPlanId = Exclude<PlanId, 'custom'>;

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
        priceXof: 30500,
        priceUsd: 50,
        name: { fr: 'Standard', en: 'Standard' },
        tagline: { fr: 'L’accès VIP essentiel', en: 'The essential VIP access' },
        features: {
            fr: ['Toutes les vidéos membres', 'Accès 30 jours', 'Compte personnel'],
            en: ['All member videos', '30-day access', 'Personal account'],
        },
    },
    premium: {
        id: 'premium',
        orderPrefix: 'PREM',
        priceXof: 50000,
        priceUsd: 82,
        name: { fr: 'Premium', en: 'Premium' },
        tagline: { fr: 'Plus de vidéos, contenus exclusifs', en: 'More videos, exclusive content' },
        features: {
            fr: ['Tout le Standard', 'Vidéos Premium exclusives', 'Accès 30 jours'],
            en: ['Everything in Standard', 'Exclusive Premium videos', '30-day access'],
        },
    },
    custom: {
        id: 'custom',
        orderPrefix: null,
        priceXof: null,
        priceUsd: null,
        name: { fr: 'Sur mesure', en: 'Custom' },
        tagline: { fr: 'Des services personnels', en: 'Personal services' },
        features: {
            fr: ['Demande personnalisée', 'Réponse directe', 'Prix selon le service'],
            en: ['Personal request', 'Direct reply', 'Price based on the service'],
        },
    },
};

export const PLAN_ORDER: PlanId[] = ['standard', 'premium', 'custom'];

export const planForOrderId = (orderId: string | null | undefined): PaidPlanId | null =>
    orderId?.startsWith('PREM-') ? 'premium' : orderId?.startsWith('PASS-') ? 'standard' : null;

/** "$50" in English, "30 500 FCFA" in French. */
export const formatPlanPrice = (plan: PlanInfo, language: 'fr' | 'en'): string => {
    if (plan.priceXof === null || plan.priceUsd === null) {
        return language === 'en' ? 'On request' : 'Sur devis';
    }
    return language === 'en'
        ? `$${plan.priceUsd}`
        : `${plan.priceXof.toLocaleString('fr-FR')} FCFA`;
};
