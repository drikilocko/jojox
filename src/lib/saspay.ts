// Les appels SasPay (via la fonction Edge saspay-checkout) utilisent fetch() directement pour eviter FunctionsFetchError sur le web

const SUPABASE_URL = (process.env as Record<string, string | undefined>).EXPO_PUBLIC_SUPABASE_URL ?? '';
const SUPABASE_KEY = (process.env as Record<string, string | undefined>).EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? '';

import { supabase } from './supabase';

export interface SasPayPaymentResult {
    success: boolean;
    message?: string;
    amountXOF?: number;
    invoiceToken?: string;
    /** Rempli pour les reseaux qui demandent une redirection (Wave, Orange Money...) */
    checkoutUrl?: string;
    error?: string;
}

/**
 * Appel direct via fetch() vers la fonction Edge Supabase.
 * Evite les problemes de SDK (FunctionsFetchError) en mode web.
 */
async function callEdgeFunction(
    fnName: string,
    body: Record<string, unknown>
): Promise<{ data: Record<string, unknown> | null; error: string | null }> {
    const url = SUPABASE_URL + '/functions/v1/' + fnName;
    // Jeton de session de l'utilisateur connecte (le serveur s'en sert pour lire le total de sa commande)
    let bearer = SUPABASE_KEY;
    try {
        const { data } = await supabase.auth.getSession();
        if (data.session?.access_token) bearer = data.session.access_token;
    } catch { /* pas de session : paiement VIP anonyme */ }
    try {
        const res = await fetch(url, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'apikey': SUPABASE_KEY,
                'Authorization': 'Bearer ' + bearer,
            },
            body: JSON.stringify(body),
        });

        let json: unknown;
        try {
            json = await res.json();
        } catch {
            return { data: null, error: 'Le serveur a renvoye une reponse invalide (HTTP ' + res.status + ').' };
        }

        if (!res.ok) {
            const isObj = typeof json === 'object' && json !== null && 'error' in (json as object);
            const errMsg = isObj && typeof (json as Record<string, unknown>).error === 'string'
                ? (json as Record<string, string>).error
                : 'Le service de paiement a repondu avec une erreur (HTTP ' + res.status + ').';
            return { data: null, error: errMsg };
        }

        return { data: json as Record<string, unknown>, error: null };
    } catch (e: unknown) {
        const msg = e instanceof Error ? e.message : String(e);
        return { data: null, error: 'Impossible de joindre le service de paiement. Verifiez votre connexion. (' + msg + ')' };
    }
}

export async function initiateSasPayPayment(
    orderId: string,
    operatorKey: string,
    paymentPhone: string,
    extra?: { amountXOF?: number; customerName?: string; customerEmail?: string }
): Promise<SasPayPaymentResult> {
    const body = { orderId, operatorKey, paymentPhone, ...extra };
    const { data, error } = await callEdgeFunction('saspay-checkout', body);

    if (error) {
        return { success: false, error };
    }

    if (typeof data?.message !== 'string' || typeof data?.amountXOF !== 'number') {
        return {
            success: false,
            error: 'Le service de paiement a renvoye une reponse invalide.',
        };
    }

    return {
        success: true,
        message: data.message,
        amountXOF: data.amountXOF as number,
        invoiceToken: typeof data.invoiceToken === 'string' ? data.invoiceToken : undefined,
        checkoutUrl: typeof data.checkoutUrl === 'string' && data.checkoutUrl ? data.checkoutUrl : undefined,
    };
}

export async function checkSasPayPaymentStatus(token: string): Promise<{ success: boolean; status?: 'completed' | 'pending' | 'cancelled' | string; error?: string }> {
    const { data, error } = await callEdgeFunction('saspay-checkout', { action: 'check-status', token });

    if (error) {
        return { success: false, error };
    }

    return { success: true, status: data?.status as string | undefined };
}

export function isValidTogoMobileNumber(phone: string): boolean {
    const digits = phone.replace(/\D/g, '');
    const localNumber = digits.startsWith('228') && digits.length === 11
        ? digits.slice(3)
        : digits;
    return /^\d{8}$/.test(localNumber);
}

/**
 * Convertit un montant USD en XOF (FCFA)
 * 1 USD = 610 FCFA
 */
export function usdToXOF(amountUSD: number): number {
    return Math.round(amountUSD * 610);
}
