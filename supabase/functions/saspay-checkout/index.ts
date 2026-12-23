// Edge Function SasPay — paiements Mobile Money (softpay)
// Docs : https://docs.saspay.me
//
// Secrets Supabase utilises (a definir avec scripts/set-saspay-key.ps1) :
//   SASPAY_SECRET_KEY   (obligatoire)  sk_live_... ou sk_test_...
//   SASPAY_API_URL      (optionnel)    deduit de la cle : sk_test_ -> sandbox, sinon live
//   SASPAY_NETWORK_TMONEY_TG, SASPAY_NETWORK_FLOOZ_TG, ... (optionnel)
//                                      force le code reseau SasPay d'un operateur
//                                      (sinon il est detecte automatiquement via GET /networks/)

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

type Rec = Record<string, unknown>;

// Montants fixes cote serveur : le client ne peut jamais choisir ce qu'il paie
const VIP_PRICE_XOF = Number(Deno.env.get('SASPAY_VIP_PRICE_XOF') || 30500);
const USD_TO_XOF = 610; // meme taux que usdToXOF() dans src/lib/saspay.ts

// operatorKey de l'app -> pays ISO, indicatif, mots-cles pour trouver le reseau SasPay
const COUNTRIES: Record<string, { iso: string; dial: string }> = {
    tg: { iso: 'TG', dial: '228' },
    sn: { iso: 'SN', dial: '221' },
    ci: { iso: 'CI', dial: '225' },
    bf: { iso: 'BF', dial: '226' },
    ml: { iso: 'ML', dial: '223' },
    bj: { iso: 'BJ', dial: '229' },
};

const OPERATOR_KEYWORDS: Record<string, string[]> = {
    tmoney: ['tmoney', 't-money', 't_money', 'yas', 'togocel'],
    flooz: ['flooz', 'moov'],
    orange: ['orange'],
    wave: ['wave'],
    free: ['free'],
    mtn: ['mtn'],
    moov: ['moov', 'flooz'],
};

const corsHeaders = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const jsonResp = (body: unknown, status: number) =>
    new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
const isRec = (v: unknown): v is Rec => typeof v === 'object' && v !== null && !Array.isArray(v);
const str = (v: unknown) => (typeof v === 'string' ? v : '');

function parseOperatorKey(operatorKey: string) {
    const [op, cc] = operatorKey.toLowerCase().split('-');
    const country = COUNTRIES[cc];
    const keywords = OPERATOR_KEYWORDS[op];
    if (!country || !keywords) return null;
    return { op, cc, country, keywords };
}

// ── Appel API SasPay ─────────────────────────────────────────────────────────
async function saspay(apiUrl: string, key: string, method: string, path: string, body?: unknown) {
    const res = await fetch(apiUrl + path, {
        method,
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + key },
        body: body === undefined ? undefined : JSON.stringify(body),
    });
    let json: unknown = null;
    try { json = await res.json(); } catch { /* reponse vide */ }
    const ok = res.ok && isRec(json) && json.success !== false;
    const err = isRec(json) && isRec(json.error) ? json.error : undefined;
    let errMsg = str(err?.message) || ('SasPay erreur HTTP ' + res.status);
    // erreurs de validation : { champ: ["message"] }
    if (err && !err.message) {
        const first = Object.entries(err).find(([, v]) => Array.isArray(v) && v.length);
        if (first) errMsg = first[0] + ': ' + String((first[1] as unknown[])[0]);
    }
    return { ok, status: res.status, data: isRec(json) ? json.data : undefined, error: ok ? null : errMsg };
}

// Extrait une liste d'objets d'une reponse paginee ou non
function listOf(data: unknown): Rec[] {
    if (Array.isArray(data)) return data.filter(isRec);
    if (isRec(data)) for (const k of ['results', 'items', 'data']) if (Array.isArray(data[k])) return (data[k] as unknown[]).filter(isRec);
    return [];
}

let networksCache: { at: number; networks: Rec[]; countries: Rec[] } | null = null;

async function loadNetworks(apiUrl: string, key: string) {
    if (networksCache && Date.now() - networksCache.at < 10 * 60_000) return networksCache;
    const networks: Rec[] = [];
    for (let page = 1; page <= 10; page++) {
        const r = await saspay(apiUrl, key, 'GET', `/networks/?page=${page}&page_size=100`);
        if (!r.ok) throw new Error('Liste des reseaux SasPay indisponible : ' + r.error);
        const items = listOf(r.data);
        networks.push(...items);
        const hasNext = isRec(r.data) && !!r.data.next;
        if (!hasNext || items.length === 0) break;
    }
    const c = await saspay(apiUrl, key, 'GET', '/countries/');
    networksCache = { at: Date.now(), networks, countries: c.ok ? listOf(c.data) : [] };
    return networksCache;
}

function countryIsoOf(network: Rec, countries: Rec[]): string {
    const c = network.country;
    if (isRec(c)) return str(c.iso_code || c.code || c.iso2 || c.iso).toUpperCase();
    const match = countries.find((x) => str(x.id) === str(c) || str(x.uuid) === str(c));
    if (match) return str(match.iso_code || match.code || match.iso2 || match.iso).toUpperCase();
    return str(c).length === 2 ? str(c).toUpperCase() : '';
}

async function resolveNetwork(apiUrl: string, key: string, operatorKey: string): Promise<string> {
    const envName = 'SASPAY_NETWORK_' + operatorKey.toUpperCase().replace(/-/g, '_');
    const forced = Deno.env.get(envName);
    if (forced) return forced;

    const parsed = parseOperatorKey(operatorKey);
    if (!parsed) throw new Error('Operateur non supporte: ' + operatorKey);

    const { networks, countries } = await loadNetworks(apiUrl, key);
    const candidates = networks.filter((n) => n.is_active !== false).filter((n) => {
        const code = str(n.code).toLowerCase();
        return countryIsoOf(n, countries) === parsed.country.iso || code.endsWith('_' + parsed.cc);
    });
    const found = candidates.find((n) => {
        const hay = (str(n.code) + ' ' + str(n.name)).toLowerCase();
        return parsed.keywords.some((k) => hay.includes(k));
    });
    if (!found) {
        throw new Error(
            `Aucun reseau SasPay actif trouve pour ${operatorKey}. ` +
            `Reseaux du pays : ${candidates.map((n) => str(n.code)).join(', ') || 'aucun'}. ` +
            `Definis le secret ${envName} avec le bon code.`,
        );
    }
    return str(found.code);
}

function toE164(phone: string, dial: string) {
    const digits = phone.replace(/\D/g, '').replace(/^00/, '');
    return '+' + (digits.startsWith(dial) && digits.length > dial.length + 6 ? digits : dial + digits);
}

function mapStatus(s: string) {
    switch (s.toUpperCase()) {
        case 'SUCCESS': return 'completed';
        case 'PENDING': return 'pending';
        case 'CANCELLED': return 'cancelled';
        default: return 'failed'; // FAILED, EXPIRED, ... : on arrete d'attendre
    }
}

Deno.serve(async (req) => {
    if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
    if (req.method !== 'POST') return jsonResp({ error: 'Methode non autorisee.' }, 405);

    let payload: unknown;
    try { payload = await req.json(); } catch { return jsonResp({ error: 'JSON invalide.' }, 400); }
    if (!isRec(payload)) return jsonResp({ error: 'JSON invalide.' }, 400);

    const key = Deno.env.get('SASPAY_SECRET_KEY');
    if (!key) return jsonResp({ error: 'Service de paiement non configure (SASPAY_SECRET_KEY manquant).' }, 500);
    const apiUrl = (Deno.env.get('SASPAY_API_URL') ||
        (key.startsWith('sk_test_') ? 'https://sandbox-api.saspay.me/api/v1' : 'https://api.saspay.me/api/v1')).replace(/\/$/, '');

    try {
        // ── Diagnostic : codes reseau disponibles (aucune donnee sensible) ──
        if (payload.action === 'list-networks') {
            const { networks, countries } = await loadNetworks(apiUrl, key);
            return jsonResp({
                mode: key.startsWith('sk_test_') ? 'sandbox' : 'live',
                networks: networks.map((n) => ({ code: n.code, name: n.name, country: countryIsoOf(n, countries), active: n.is_active })),
            }, 200);
        }

        // ── Verifier le statut ──
        if (payload.action === 'check-status') {
            const id = str(payload.token).trim();
            if (!id) return jsonResp({ error: 'Token manquant.' }, 400);
            const r = await saspay(apiUrl, key, 'GET', `/payments/${encodeURIComponent(id)}/verify/`);
            if (!r.ok) return jsonResp({ error: r.error }, 502);
            const d = isRec(r.data) ? r.data : {};
            return jsonResp({ status: mapStatus(str(d.status)), rawStatus: d.status }, 200);
        }

        // ── Initier un paiement ──
        const { orderId, operatorKey, paymentPhone, customerName, customerEmail } = payload;
        if (typeof orderId !== 'string' || !orderId.trim()) return jsonResp({ error: 'orderId invalide.' }, 400);
        const parsed = typeof operatorKey === 'string' ? parseOperatorKey(operatorKey) : null;
        if (!parsed) return jsonResp({ error: 'Operateur non supporte: ' + String(operatorKey) }, 400);
        if (typeof paymentPhone !== 'string' || !/^\d{6,15}$/.test(paymentPhone.replace(/\D/g, '')))
            return jsonResp({ error: 'Numero de telephone invalide.' }, 400);

        // Montant determine uniquement cote serveur
        let amount: number;
        let description: string;
        let orderName = '';
        if (orderId.startsWith('PASS-')) {
            amount = VIP_PRICE_XOF;
            description = 'Pass Videos VIP 30 Jours - Zone de Papy';
        } else {
            // Commande boutique : on lit le total dans la table orders, pour l'utilisateur connecte
            const authorization = req.headers.get('Authorization') ?? '';
            const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
                global: { headers: { Authorization: authorization } },
            });
            const { data: { user } } = await sb.auth.getUser();
            if (!user) return jsonResp({ error: 'Session invalide. Reconnecte-toi.' }, 401);
            const { data: order, error: orderError } = await sb
                .from('orders')
                .select('id, total, shipping_address')
                .eq('id', orderId.trim())
                .eq('user_id', user.id)
                .maybeSingle();
            if (orderError) return jsonResp({ error: 'Impossible de verifier la commande.' }, 500);
            if (!order) return jsonResp({ error: 'Commande introuvable.' }, 404);
            amount = Math.round(Number(order.total) * USD_TO_XOF);
            description = `Commande ${order.id} - Zone de Papy`;
            if (isRec(order.shipping_address)) orderName = str(order.shipping_address.fullName);
            if (!customerEmail && user.email) payload.customerEmail = user.email;
        }
        if (!Number.isFinite(amount) || amount <= 0) return jsonResp({ error: 'Montant invalide.' }, 400);

        const network = await resolveNetwork(apiUrl, key, operatorKey as string);
        const name = (typeof customerName === 'string' && customerName.trim()) ? customerName.trim() : (orderName || 'Client VIP');
        const [firstName, ...rest] = name.split(/\s+/);
        const emailIn = str(payload.customerEmail).trim();
        const email = emailIn || 'vip@zonedepapy.com';

        const r = await saspay(apiUrl, key, 'POST', '/payments/softpay/', {
            amount: amount.toFixed(2),
            currency: 'XOF',
            country: parsed.country.iso,
            network,
            description,
            customer: {
                email,
                first_name: firstName,
                last_name: rest.join(' ') || firstName,
                phone: toE164(paymentPhone, parsed.country.dial),
            },
        });
        if (!r.ok || !isRec(r.data)) return jsonResp({ error: r.error || 'Reponse SasPay invalide.' }, 502);
        const paymentId = r.data.id == null ? '' : String(r.data.id);
        if (!paymentId) return jsonResp({ error: 'SasPay n\'a pas renvoye d\'identifiant de paiement.' }, 502);

        return jsonResp({
            message: str(r.data.instructions) || str(r.data.message) || 'Demande envoyee. Valide le paiement sur ton telephone.',
            amountXOF: amount,
            invoiceToken: paymentId,
            checkoutUrl: str(r.data.checkout_url) || undefined,
        }, 200);
    } catch (e) {
        return jsonResp({ error: e instanceof Error ? e.message : 'Erreur SasPay.' }, 502);
    }
});
