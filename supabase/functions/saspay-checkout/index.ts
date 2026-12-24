// VIP payments use SasPay Softpay directly; the selected network is sent to
// SasPay and the secret key remains in Supabase.
const DEFAULT_API_BASE_URL = 'https://api.saspay.me/api/v1';
const SUBSCRIPTION_AMOUNT_XOF = 30500;
const CURRENCY = 'XOF';

const NETWORKS: Record<string, { country: string; dialCode: string; otpRequired?: boolean }> = {
    togocel:      { country: 'TG', dialCode: '228' },
    moov_tg:      { country: 'TG', dialCode: '228' },
    orange_sn:    { country: 'SN', dialCode: '221' },
    wave_sn:      { country: 'SN', dialCode: '221' },
    freemoney_sn: { country: 'SN', dialCode: '221' },
    orange_ci:    { country: 'CI', dialCode: '225', otpRequired: true },
    mtn_ci:       { country: 'CI', dialCode: '225' },
    moov_ci:      { country: 'CI', dialCode: '225' },
    wave_ci:      { country: 'CI', dialCode: '225' },
    orange_bf:    { country: 'BF', dialCode: '226', otpRequired: true },
    moov_bf:      { country: 'BF', dialCode: '226' },
    orange_ml:    { country: 'ML', dialCode: '223' },
    moov_ml:      { country: 'ML', dialCode: '223' },
    mtn_bj:       { country: 'BJ', dialCode: '229' },
    moov_bj:      { country: 'BJ', dialCode: '229' },
    celtiis_bj:   { country: 'BJ', dialCode: '229' },
};

const ORDER_ID_PATTERN = /^PASS-[0-9]{1,20}$/;
const PAYMENT_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const corsHeaders = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

type Rec = Record<string, unknown>;

const jsonResp = (body: Rec, status: number) =>
    new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
const isRec = (value: unknown): value is Rec =>
    typeof value === 'object' && value !== null && !Array.isArray(value);
const unwrapData = (body: unknown): unknown => isRec(body) && isRec(body.data) ? body.data : body;
const descriptionFor = (orderId: string) => `Pass Videos VIP 30 jours - Zone de Papy (${orderId})`;

const sasPayErrorMessage = (body: unknown, httpStatus: number): string => {
    if (isRec(body)) {
        if (typeof body.message === 'string') return body.message;
        if (isRec(body.error)) {
            const err = body.error;
            if (typeof err.message === 'string') return err.message;
            const first = Object.values(err).flat().find((value) => typeof value === 'string');
            if (typeof first === 'string') return first;
        }
    }
    return `SasPay a répondu avec une erreur (HTTP ${httpStatus}).`;
};

const callSasPay = async (
    path: string,
    init: RequestInit
): Promise<{ ok: boolean; status: number; body: unknown }> => {
    const apiKey = Deno.env.get('SASPAY_SECRET_KEY');
    if (!apiKey) throw new Error('SASPAY_SECRET_KEY is not configured.');
    const baseUrl = (Deno.env.get('SASPAY_API_BASE_URL') || DEFAULT_API_BASE_URL).replace(/\/$/, '');
    const response = await fetch(baseUrl + path, {
        ...init,
        headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
            Authorization: `Bearer ${apiKey}`,
            ...(init.headers ?? {}),
        },
    });
    let body: unknown = null;
    try { body = await response.json(); } catch { /* response was not JSON */ }
    return { ok: response.ok, status: response.status, body };
};

const issueVipAccessCode = async (orderId: string) => {
    const supabaseUrl = Deno.env.get('SUPABASE_URL');
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
    if (!supabaseUrl || !serviceRoleKey) throw new Error('Supabase service credentials are not configured.');

    const response = await fetch(`${supabaseUrl.replace(/\/$/, '')}/rest/v1/rpc/issue_vip_access_code`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            apikey: serviceRoleKey,
            Authorization: `Bearer ${serviceRoleKey}`,
        },
        body: JSON.stringify({ p_order_id: orderId }),
    });
    if (!response.ok) throw new Error(`Code issuance failed with HTTP ${response.status}.`);

    const result = await response.json();
    const issued = Array.isArray(result) ? result[0] : null;
    if (!isRec(issued) || typeof issued.code !== 'string' || typeof issued.expires_at !== 'string') {
        throw new Error('Code issuance returned an invalid response.');
    }
    return { code: issued.code, expiresAt: issued.expires_at };
};

const handleCheckStatus = async (payload: Rec): Promise<Response> => {
    const { paymentId, orderId } = payload;
    if (typeof paymentId !== 'string' || !PAYMENT_ID_PATTERN.test(paymentId)) {
        return jsonResp({ error: 'Référence de paiement invalide.' }, 400);
    }
    if (typeof orderId !== 'string' || !ORDER_ID_PATTERN.test(orderId)) {
        return jsonResp({ error: 'Référence de commande invalide.' }, 400);
    }

    let response;
    try {
        response = await callSasPay(`/payments/${encodeURIComponent(paymentId)}/verify/`, { method: 'GET' });
    } catch (error) {
        console.error('SasPay payment verification failed.', error);
        return jsonResp({ error: 'Impossible de vérifier le statut du paiement.' }, 502);
    }
    const transaction = unwrapData(response.body);
    if (!response.ok || !isRec(transaction)) {
        return jsonResp({ error: sasPayErrorMessage(response.body, response.status) }, 502);
    }

    const rawStatus = typeof transaction.status === 'string' ? transaction.status.toUpperCase() : 'PENDING';
    const status = rawStatus === 'SUCCESS' ? 'completed'
        : rawStatus === 'FAILED' ? 'failed'
        : rawStatus === 'CANCELLED' ? 'cancelled'
        : 'pending';
    if (status !== 'completed') return jsonResp({ status }, 200);

    if (
        Number(transaction.requested_amount) !== SUBSCRIPTION_AMOUNT_XOF
        || transaction.currency !== CURRENCY
        || transaction.description !== descriptionFor(orderId)
    ) {
        console.error('SasPay payment does not match the VIP subscription.', { paymentId, orderId });
        return jsonResp({ error: 'Ce paiement ne correspond pas à cet abonnement.' }, 403);
    }

    try {
        const access = await issueVipAccessCode(orderId);
        return jsonResp({ status, accessCode: access.code, expiresAt: access.expiresAt }, 200);
    } catch (error) {
        console.error('Unable to issue the paid VIP access code.', error);
        return jsonResp({ error: 'Paiement confirmé, mais le code d’accès n’a pas pu être créé. Réessayez la vérification.' }, 503);
    }
};

const handleInitiate = async (payload: Rec): Promise<Response> => {
    const { orderId, network, paymentPhone, otp } = payload;
    if (typeof orderId !== 'string' || !ORDER_ID_PATTERN.test(orderId)) {
        return jsonResp({ error: 'Référence de commande invalide.' }, 400);
    }
    if (typeof network !== 'string' || !NETWORKS[network]) {
        return jsonResp({ error: 'Opérateur non supporté.' }, 400);
    }

    const selectedNetwork = NETWORKS[network];
    const digits = typeof paymentPhone === 'string' ? paymentPhone.replace(/\D/g, '') : '';
    const localNumber = digits.startsWith(selectedNetwork.dialCode) && digits.length > selectedNetwork.dialCode.length + 7
        ? digits.slice(selectedNetwork.dialCode.length)
        : digits;
    if (!/^\d{8,10}$/.test(localNumber)) return jsonResp({ error: 'Numéro de téléphone invalide.' }, 400);

    const otpValue = typeof otp === 'string' ? otp.trim() : '';
    if (selectedNetwork.otpRequired && !/^\d{4,8}$/.test(otpValue)) {
        return jsonResp({ error: 'Saisissez le code de paiement Orange Money obtenu par USSD.' }, 400);
    }

    const body: Rec = {
        amount: SUBSCRIPTION_AMOUNT_XOF.toFixed(2),
        currency: CURRENCY,
        country: selectedNetwork.country,
        network,
        description: descriptionFor(orderId),
        metadata: { order_id: orderId, purchase_type: 'subscription' },
        customer: {
            email: Deno.env.get('SASPAY_CUSTOMER_EMAIL') || 'vip@zonedepapy.com',
            first_name: 'Client',
            last_name: 'VIP',
            phone: `+${selectedNetwork.dialCode}${localNumber}`,
        },
    };
    if (selectedNetwork.otpRequired) body.otp = otpValue;

    let response;
    try {
        response = await callSasPay('/payments/softpay/', {
            method: 'POST',
            headers: { 'Idempotency-Key': `zdp-${orderId}` },
            body: JSON.stringify(body),
        });
    } catch (error) {
        console.error('SasPay Softpay initiation failed.', error);
        return jsonResp({ error: 'Impossible de joindre SasPay.' }, 502);
    }
    const data = unwrapData(response.body);
    if (!response.ok || !isRec(data)) {
        return jsonResp({ error: sasPayErrorMessage(response.body, response.status) }, 502);
    }
    if (typeof data.id !== 'string' || !PAYMENT_ID_PATTERN.test(data.id)) {
        return jsonResp({ error: 'SasPay n’a pas retourné de référence de paiement valide.' }, 502);
    }

    const instructions = Array.isArray(data.instructions)
        ? data.instructions.filter((value): value is string => typeof value === 'string')
        : typeof data.instructions === 'string' && data.instructions.trim() ? [data.instructions] : [];
    return jsonResp({
        paymentId: data.id,
        message: typeof data.message === 'string' ? data.message : 'Demande envoyée. Validez sur votre téléphone.',
        amountXOF: SUBSCRIPTION_AMOUNT_XOF,
        checkoutUrl: typeof data.checkout_url === 'string' && data.checkout_url.startsWith('https://')
            ? data.checkout_url
            : null,
        instructions,
    }, 200);
};

Deno.serve(async (req) => {
    if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
    if (req.method !== 'POST') return jsonResp({ error: 'Méthode non autorisée.' }, 405);

    let payload: unknown;
    try {
        payload = await req.json();
    } catch {
        return jsonResp({ error: 'JSON invalide.' }, 400);
    }
    if (!isRec(payload)) return jsonResp({ error: 'JSON invalide.' }, 400);
    if (!Deno.env.get('SASPAY_SECRET_KEY')) return jsonResp({ error: 'Service de paiement non configuré.' }, 500);

    if (payload.action === 'check-status') return await handleCheckStatus(payload);
    return await handleInitiate(payload);
});
