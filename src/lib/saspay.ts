// Paiement SasPay via la fonction Edge Supabase "saspay-checkout".
// Appels en fetch() direct pour éviter FunctionsFetchError sur le web.
// La clé secrète SasPay n'est jamais dans l'app : elle est dans les secrets Supabase.
import { supabasePublishableKey, supabaseUrl } from './supabase';

export interface SasPayInitiateResult {
    success: boolean;
    paymentId?: string;
    message?: string;
    amountXOF?: number;
    checkoutUrl?: string | null;
    instructions?: string[];
    error?: string;
}

export interface SasPayHostedCheckoutResult {
    success: boolean;
    sessionId?: string;
    checkoutUrl?: string | null;
    error?: string;
}

export interface PaymentCountry {
    isoCode: string;
    name: string;
    currency: string;
}

export interface SasPayStatusResult {
    success: boolean;
    status?: 'completed' | 'pending' | 'failed' | 'cancelled';
    accessCode?: string;
    expiresAt?: string;
    plan?: 'standard' | 'premium';
    error?: string;
}

async function callEdgeFunction(
    body: Record<string, unknown>
): Promise<{ data: Record<string, unknown> | null; error: string | null }> {
    const url = supabaseUrl + '/functions/v1/saspay-checkout';
    try {
        const res = await fetch(url, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                apikey: supabasePublishableKey,
                Authorization: 'Bearer ' + supabasePublishableKey,
            },
            body: JSON.stringify(body),
        });

        let json: unknown;
        try {
            json = await res.json();
        } catch {
            return { data: null, error: 'Le serveur a renvoyé une réponse invalide (HTTP ' + res.status + ').' };
        }

        if (!res.ok) {
            const errMsg = typeof json === 'object' && json !== null && typeof (json as Record<string, unknown>).error === 'string'
                ? (json as Record<string, string>).error
                : 'Le service de paiement a répondu avec une erreur (HTTP ' + res.status + ').';
            return { data: null, error: errMsg };
        }

        return { data: json as Record<string, unknown>, error: null };
    } catch (e: unknown) {
        const msg = e instanceof Error ? e.message : String(e);
        return { data: null, error: 'Impossible de joindre le service de paiement. Vérifiez votre connexion. (' + msg + ')' };
    }
}

/** Starts a direct SasPay mobile-money payment for the VIP pass. */
export async function initiateSasPayPayment(params: {
    orderId: string;
    network: string;
    paymentPhone: string;
    otp?: string;
}): Promise<SasPayInitiateResult> {
    const { data, error } = await callEdgeFunction({ ...params });
    if (error) return { success: false, error };

    if (typeof data?.paymentId !== 'string' || typeof data?.amountXOF !== 'number') {
        return { success: false, error: 'Le service de paiement a renvoyé une réponse invalide.' };
    }

    return {
        success: true,
        paymentId: data.paymentId,
        message: typeof data.message === 'string' ? data.message : undefined,
        amountXOF: data.amountXOF,
        checkoutUrl: typeof data.checkoutUrl === 'string' ? data.checkoutUrl : null,
        instructions: Array.isArray(data.instructions)
            ? data.instructions.filter((v): v is string => typeof v === 'string')
            : [],
    };
}

/** Creates a hosted SasPay session for payment methods outside the phone-push form. */
export async function createSasPayHostedCheckout(params: {
    orderId: string;
    country: string;
    customerName: string;
    customerEmail: string;
}): Promise<SasPayHostedCheckoutResult> {
    const { data, error } = await callEdgeFunction({ action: 'create-hosted-vip-checkout', ...params });
    if (error) return { success: false, error };
    if (
        typeof data?.sessionId !== 'string'
        || (data.checkoutUrl !== null && typeof data.checkoutUrl !== 'string')
    ) {
        return { success: false, error: 'Le service de paiement a renvoyé une réponse invalide.' };
    }

    return {
        success: true,
        sessionId: data.sessionId,
        checkoutUrl: typeof data.checkoutUrl === 'string' ? data.checkoutUrl : null,
    };
}

export async function getAvailablePaymentCountries(): Promise<{
    success: boolean;
    countries: PaymentCountry[];
    error?: string;
}> {
    const { data, error } = await callEdgeFunction({ action: 'list-countries' });
    if (error) return { success: false, countries: [], error };
    if (!Array.isArray(data?.countries)) {
        return { success: false, countries: [], error: 'La liste des pays reçue est invalide.' };
    }

    const countries: PaymentCountry[] = [];
    for (const country of data.countries) {
        if (typeof country !== 'object' || country === null || Array.isArray(country)) {
            return { success: false, countries: [], error: 'La liste des pays reçue est invalide.' };
        }
        const record: Record<string, unknown> = country;
        if (
            typeof record.isoCode !== 'string'
            || typeof record.name !== 'string'
            || typeof record.currency !== 'string'
        ) return { success: false, countries: [], error: 'La liste des pays reçue est invalide.' };
        countries.push({
            isoCode: record.isoCode,
            name: record.name,
            currency: record.currency,
        });
    }
    return { success: true, countries };
}

/** Vérifie le paiement auprès de SasPay ; renvoie le code d'accès VIP une fois payé. */
export async function checkSasPayPaymentStatus(
    paymentId: string,
    orderId: string,
    kind: 'checkout' | 'softpay' = 'softpay'
): Promise<SasPayStatusResult> {
    const action = kind === 'checkout' ? 'check-checkout-session' : 'check-status';
    const { data, error } = await callEdgeFunction({ action, paymentId, orderId });
    if (error) return { success: false, error };

    const status = data?.status;
    if (status !== 'completed' && status !== 'pending' && status !== 'failed' && status !== 'cancelled') {
        return { success: false, error: 'Le service de paiement a renvoyé un statut invalide.' };
    }

    if (status === 'completed') {
        if (typeof data?.accessCode !== 'string' || typeof data?.expiresAt !== 'string') {
            return { success: false, error: 'Le paiement est confirmé, mais le code d’accès n’a pas été retourné.' };
        }
        return {
            success: true,
            status,
            accessCode: data.accessCode,
            expiresAt: data.expiresAt,
            plan: data.plan === 'premium' ? 'premium' : 'standard',
        };
    }

    return { success: true, status };
}

/** Sends a custom ("sur mesure") request; the admin sees it in the dashboard. */
export async function submitCustomRequest(params: {
    name: string;
    contact: string;
    message: string;
}): Promise<{ success: boolean; error?: string }> {
    try {
        const res = await fetch(supabaseUrl + '/rest/v1/rpc/submit_vip_custom_request', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                apikey: supabasePublishableKey,
                Authorization: 'Bearer ' + supabasePublishableKey,
            },
            body: JSON.stringify({ p_name: params.name, p_contact: params.contact, p_message: params.message }),
        });
        if (res.ok) return { success: true };
        let code = '';
        try {
            const body: unknown = await res.json();
            if (typeof body === 'object' && body !== null && typeof (body as Record<string, unknown>).code === 'string') {
                code = (body as Record<string, string>).code;
            }
        } catch { /* no JSON body */ }
        return {
            success: false,
            error: code === '54000'
                ? 'Une demande a déjà été envoyée. Réessayez dans quelques minutes.'
                : 'Impossible d’envoyer la demande. Vérifiez les champs et réessayez.',
        };
    } catch {
        return { success: false, error: 'Impossible de joindre le serveur. Vérifiez votre connexion.' };
    }
}

export function isValidTogoMobileNumber(phone: string): boolean {
    const digits = phone.replace(/\D/g, '');
    const localNumber = digits.startsWith('228') && digits.length === 11
        ? digits.slice(3)
        : digits;
    return /^\d{8}$/.test(localNumber);
}

/** Convertit un montant USD en XOF (FCFA) : 1 USD = 610 FCFA. */
export function usdToXOF(amountUSD: number): number {
    return Math.round(amountUSD * 610);
}
