// VIP payments use SasPay Softpay directly; the selected network is sent to
// SasPay and the secret key remains in Supabase. Deployed with --no-verify-jwt:
// the function verifies the caller's user token itself (GET /auth/v1/user).
// Every order belongs to one account (public.vip_payments); a confirmed payment
// activates that account's subscription (activate_vip_subscription).
const DEFAULT_API_BASE_URL = 'https://api.saspay.me/api/v1';
// Plans: the order id prefix decides the plan and its exact price.
const PLANS = {
    PASS: { plan: 'standard', amountXof: 30000, label: 'Pass Videos VIP 30 jours' },
    PREM: { plan: 'premium', amountXof: 50000, label: 'Pass Videos Premium 30 jours' },
} as const;
type PlanPrefix = keyof typeof PLANS;
const planFor = (orderId: string) => PLANS[orderId.slice(0, 4) as PlanPrefix];
const MIN_PLAN_MONTHS = 1;
const MAX_PLAN_MONTHS = 100;
const isPlanMonths = (value: unknown): value is number =>
    typeof value === 'number'
    && Number.isInteger(value)
    && value >= MIN_PLAN_MONTHS
    && value <= MAX_PLAN_MONTHS;
const amountFor = (orderId: string, months: number): number => planFor(orderId).amountXof * months;
const CURRENCY = 'XOF';
const ALLOWED_CHECKOUT_COUNTRIES = new Set([
    'TG', 'ZM', 'CD', 'US', 'UG', 'TZ', 'SN', 'SL', 'RW', 'NG', 'NE', 'MZ', 'MW',
    'ML', 'KE', 'IN', 'GN', 'GM', 'GH', 'GA', 'CM', 'CI', 'CG', 'CA', 'BJ', 'BF',
]);

const NETWORKS: Record<string, { country: string; dialCode: string; otpRequired?: boolean }> = {
    togocel:      { country: 'TG', dialCode: '228' },
    moov_tg:      { country: 'TG', dialCode: '228' },
    orange_sn:    { country: 'SN', dialCode: '221' },
    freemoney_sn: { country: 'SN', dialCode: '221' },
    orange_ci:    { country: 'CI', dialCode: '225', otpRequired: true },
    mtn_ci:       { country: 'CI', dialCode: '225' },
    moov_ci:      { country: 'CI', dialCode: '225' },
    orange_bf:    { country: 'BF', dialCode: '226', otpRequired: true },
    moov_bf:      { country: 'BF', dialCode: '226' },
    orange_ml:    { country: 'ML', dialCode: '223' },
    moov_ml:      { country: 'ML', dialCode: '223' },
    mtn_bj:       { country: 'BJ', dialCode: '229' },
    moov_bj:      { country: 'BJ', dialCode: '229' },
    celtiis_bj:   { country: 'BJ', dialCode: '229' },
};

const ORDER_ID_PATTERN = /^(PASS|PREM)-[0-9]{1,20}$/;
const PAYMENT_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SESSION_LIST_MAX_PAGES = 20;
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
const descriptionFor = (orderId: string) =>
    `Abonnement ${planFor(orderId).plan === 'premium' ? 'Premium' : 'Standard'} - Jojo`;
const legacyDescriptionFor = (orderId: string) => `${planFor(orderId).label} - Zone de Papy (${orderId})`;
const descriptionMatchesOrder = (description: unknown, orderId: string) =>
    description === descriptionFor(orderId) || description === legacyDescriptionFor(orderId);
const hideProviderName = (message: string): string =>
    message.replace(/\b(?:saspay\s+softpay|saspay|softpay)\b/gi, 'le service de paiement');

const sasPayErrorMessage = (body: unknown, httpStatus: number): string => {
    if (isRec(body)) {
        if (typeof body.message === 'string') return hideProviderName(body.message);
        if (isRec(body.error)) {
            const err = body.error;
            if (typeof err.message === 'string') return hideProviderName(err.message);
            const first = Object.values(err).flat().find((value) => typeof value === 'string');
            if (typeof first === 'string') return hideProviderName(first);
        }
    }
    return `Le service de paiement a répondu avec une erreur (HTTP ${httpStatus}).`;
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

const handleListCountries = async (): Promise<Response> => {
    let response;
    try {
        response = await callSasPay('/countries/', { method: 'GET' });
    } catch (error) {
        console.error('Unable to load payment countries.', error);
        return jsonResp({ error: 'Impossible de charger la liste des pays.' }, 502);
    }
    if (!response.ok) return jsonResp({ error: sasPayErrorMessage(response.body, response.status) }, 502);

    const data = isRec(response.body) && Array.isArray(response.body.data)
        ? response.body.data
        : response.body;
    if (!Array.isArray(data)) {
        console.error('Payment country catalog returned an invalid response.');
        return jsonResp({ error: 'La liste des pays reçue est invalide.' }, 502);
    }

    const countries = data.flatMap((country) => {
        if (
            !isRec(country)
            || country.is_active !== true
            || typeof country.iso_code !== 'string'
            || !/^[A-Z]{2}$/i.test(country.iso_code)
            || !ALLOWED_CHECKOUT_COUNTRIES.has(country.iso_code.toUpperCase())
            || typeof country.name !== 'string'
            || typeof country.default_currency !== 'string'
        ) return [];
        return [{
            isoCode: country.iso_code.toUpperCase(),
            name: country.name,
            currency: country.default_currency,
        }];
    });
    if (countries.length === 0) {
        console.error('Payment country catalog contains no active countries.');
        return jsonResp({ error: 'Aucun pays de paiement actif n’a été trouvé.' }, 502);
    }
    return jsonResp({ countries }, 200);
};

// ---------------------------------------------------------------------------
// Accounts: the caller is resolved from its own access token, and every order
// belongs to one user (public.vip_payments).
// ---------------------------------------------------------------------------
interface CallerUser { id: string; email: string | null; username: string | null }

const serviceConfig = () => {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')?.replace(/\/$/, '');
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
    if (!supabaseUrl || !serviceRoleKey) throw new Error('Supabase service credentials are not configured.');
    return { supabaseUrl, serviceRoleKey };
};

/** Returns the signed-in user, or null when the request carries no valid user token. */
const resolveUser = async (req: Request): Promise<CallerUser | null> => {
    const header = req.headers.get('authorization') ?? '';
    const token = header.toLowerCase().startsWith('bearer ') ? header.slice(7).trim() : '';
    // No token, or the publishable key sent by signed-out clients.
    if (!token || token.startsWith('sb_') || token.split('.').length !== 3) return null;
    const { supabaseUrl, serviceRoleKey } = serviceConfig();
    const apikey = req.headers.get('apikey') || Deno.env.get('SUPABASE_ANON_KEY') || serviceRoleKey;
    let response: Response;
    try {
        response = await fetch(`${supabaseUrl}/auth/v1/user`, {
            headers: { apikey, Authorization: `Bearer ${token}` },
        });
    } catch (error) {
        console.error('Unable to verify the user token.', error);
        throw new Error('auth-unavailable');
    }
    if (!response.ok) {
        if (response.status >= 500) throw new Error('auth-unavailable');
        return null;
    }
    const user: unknown = await response.json().catch(() => null);
    if (!isRec(user) || typeof user.id !== 'string' || !PAYMENT_ID_PATTERN.test(user.id)) return null;
    const metadata = isRec(user.user_metadata) ? user.user_metadata : {};
    return {
        id: user.id,
        email: typeof user.email === 'string' && user.email ? user.email : null,
        username: typeof metadata.username === 'string' && metadata.username ? metadata.username : null,
    };
};

const callRpc = async (name: string, args: Rec): Promise<unknown> => {
    const { supabaseUrl, serviceRoleKey } = serviceConfig();
    const response = await fetch(`${supabaseUrl}/rest/v1/rpc/${name}`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            apikey: serviceRoleKey,
            Authorization: `Bearer ${serviceRoleKey}`,
        },
        body: JSON.stringify(args),
    });
    if (!response.ok) throw new Error(`${name} failed with HTTP ${response.status}.`);
    return await response.json();
};

/**
 * Records the order for this user when `create` is set (new payments), or reads
 * it back (status checks). Returns null when the order belongs to someone else
 * or, for a check, does not exist.
 */
interface ClaimedOrder {
    status: string;
    amountXof: number;
    durationMonths: number;
    plan: 'standard' | 'premium';
}

const claimOrder = async (
    orderId: string,
    user: CallerUser,
    create: boolean,
    months = MIN_PLAN_MONTHS
): Promise<ClaimedOrder | null> => {
    const result = await callRpc('register_vip_payment', {
        p_order_id: orderId,
        p_user_id: user.id,
        p_create: create,
        p_months: months,
    });
    if (result === null) return null;
    if (
        !isRec(result)
        || typeof result.userId !== 'string'
        || typeof result.status !== 'string'
        || typeof result.amountXof !== 'number'
        || !Number.isInteger(result.amountXof)
        || !isPlanMonths(result.durationMonths)
        || (result.plan !== 'standard' && result.plan !== 'premium')
    ) {
        throw new Error('register_vip_payment returned an invalid response.');
    }
    return result.userId === user.id
        ? {
            status: result.status,
            amountXof: result.amountXof,
            durationMonths: result.durationMonths,
            plan: result.plan,
        }
        : null;
};

const activateSubscription = async (orderId: string): Promise<{ plan: string; expiresAt: string }> => {
    const result = await callRpc('activate_vip_subscription', { p_order_id: orderId });
    if (!isRec(result) || typeof result.plan !== 'string' || typeof result.expiresAt !== 'string') {
        throw new Error('activate_vip_subscription returned an invalid response.');
    }
    return { plan: result.plan, expiresAt: result.expiresAt };
};

const completedResponse = async (orderId: string): Promise<Response> => {
    try {
        const access = await activateSubscription(orderId);
        return jsonResp({ status: 'completed', plan: access.plan, expiresAt: access.expiresAt }, 200);
    } catch (error) {
        console.error('Unable to activate the paid subscription.', error);
        return jsonResp({ error: 'Paiement confirmé, mais l’abonnement n’a pas pu être activé. Réessayez la vérification.' }, 503);
    }
};

const ORDER_FORBIDDEN = 'Cette commande n’appartient pas à votre compte.';

const handleCheckStatus = async (payload: Rec, user: CallerUser): Promise<Response> => {
    const { paymentId, orderId } = payload;
    if (typeof paymentId !== 'string' || !PAYMENT_ID_PATTERN.test(paymentId)) {
        return jsonResp({ error: 'Référence de paiement invalide.' }, 400);
    }
    if (typeof orderId !== 'string' || !ORDER_ID_PATTERN.test(orderId)) {
        return jsonResp({ error: 'Référence de commande invalide.' }, 400);
    }
    const order = await claimOrder(orderId, user, false);
    if (!order) return jsonResp({ error: ORDER_FORBIDDEN }, 403);
    if (order.status === 'completed') return await completedResponse(orderId);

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
        Number(transaction.requested_amount) !== order.amountXof
        || transaction.currency !== CURRENCY
        || !descriptionMatchesOrder(transaction.description, orderId)
    ) {
        console.error('SasPay payment does not match the VIP subscription.', { paymentId, orderId });
        return jsonResp({ error: 'Ce paiement ne correspond pas à cet abonnement.' }, 403);
    }

    return await completedResponse(orderId);
};

const handleInitiate = async (payload: Rec, user: CallerUser): Promise<Response> => {
    const { orderId, network, paymentPhone, otp, months } = payload;
    if (typeof orderId !== 'string' || !ORDER_ID_PATTERN.test(orderId)) {
        return jsonResp({ error: 'Référence de commande invalide.' }, 400);
    }
    if (!isPlanMonths(months)) {
        return jsonResp({ error: 'Choisissez une durée de 1 à 100 mois.' }, 400);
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
    const order = await claimOrder(orderId, user, true, months);
    if (!order) return jsonResp({ error: ORDER_FORBIDDEN }, 403);
    if (order.durationMonths !== months || order.amountXof !== amountFor(orderId, months)) {
        return jsonResp({ error: 'Cette commande ne correspond plus à la durée ou au tarif choisi. Recommencez la commande.' }, 409);
    }
    if (order.status === 'completed') return await completedResponse(orderId);

    const body: Rec = {
        amount: order.amountXof.toFixed(2),
        currency: CURRENCY,
        country: selectedNetwork.country,
        network,
        description: descriptionFor(orderId),
        metadata: {
            order_id: orderId,
            purchase_type: 'subscription',
            plan: planFor(orderId).plan,
            duration_months: months,
            user_id: user.id,
        },
        customer: {
            email: user.email || Deno.env.get('SASPAY_CUSTOMER_EMAIL') || 'vip@zonedepapy.com',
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
        return jsonResp({ error: 'Impossible de joindre le service de paiement.' }, 502);
    }
    const data = unwrapData(response.body);
    if (!response.ok || !isRec(data)) {
        return jsonResp({ error: sasPayErrorMessage(response.body, response.status) }, 502);
    }
    if (typeof data.id !== 'string' || !PAYMENT_ID_PATTERN.test(data.id)) {
        return jsonResp({ error: 'Le service de paiement n’a pas retourné de référence valide.' }, 502);
    }

    const instructions = Array.isArray(data.instructions)
        ? data.instructions.filter((value): value is string => typeof value === 'string').map(hideProviderName)
        : typeof data.instructions === 'string' && data.instructions.trim() ? [hideProviderName(data.instructions)] : [];
    return jsonResp({
        paymentId: data.id,
        message: typeof data.message === 'string'
            ? hideProviderName(data.message)
            : 'Demande envoyée. Validez sur votre téléphone.',
        amountXOF: order.amountXof,
        checkoutUrl: typeof data.checkout_url === 'string' && data.checkout_url.startsWith('https://')
            ? data.checkout_url
            : null,
        instructions,
    }, 200);
};

const isSasPayCheckoutUrl = (value: unknown): value is string => {
    if (typeof value !== 'string') return false;
    try {
        const url = new URL(value);
        const providerDomain = url.hostname === 'saspay.me'
            || url.hostname.endsWith('.saspay.me');
        return url.protocol === 'https:'
            && url.username === ''
            && url.password === ''
            && url.port === ''
            && providerDomain;
    } catch {
        return false;
    }
};

const sessionMatchesVipOrder = (session: Rec, orderId: string, amountXof: number): boolean =>
    Number(session.amount) === amountXof
    && session.currency === CURRENCY
    && descriptionMatchesOrder(session.description, orderId)
    && isRec(session.metadata)
    && session.metadata.order_id === orderId
    && session.metadata.purchase_type === 'vip_subscription';

const findExistingSession = async (
    orderId: string,
    amountXof: number,
    status: 'PENDING' | 'PAID'
): Promise<{ session: Rec | null; complete: boolean; error: string | null }> => {
    for (let page = 1; page <= SESSION_LIST_MAX_PAGES; page++) {
        let response;
        try {
            response = await callSasPay(
                `/checkout-sessions/?status=${status}&currency=${CURRENCY}&page=${page}&page_size=100`,
                { method: 'GET' }
            );
        } catch (error) {
            console.error('SasPay hosted session lookup failed.', error);
            return { session: null, complete: false, error: 'Impossible de vérifier les sessions de paiement existantes.' };
        }
        if (!response.ok) {
            return { session: null, complete: false, error: sasPayErrorMessage(response.body, response.status) };
        }

        const data = unwrapData(response.body);
        if (!isRec(data) || !Array.isArray(data.results)) {
            return { session: null, complete: false, error: 'Le service de paiement a renvoyé une liste invalide.' };
        }
        for (const candidate of data.results) {
            if (!isRec(candidate) || !isRec(candidate.metadata)) continue;
            if (
                candidate.metadata.order_id === orderId
                && candidate.metadata.purchase_type === 'vip_subscription'
            ) {
                return { session: candidate, complete: true, error: null };
            }
        }
        if (!data.next) return { session: null, complete: true, error: null };
    }
    return { session: null, complete: false, error: 'La recherche des sessions de paiement a atteint sa limite.' };
};

const hostedSessionResponse = (session: Rec, status: 'pending' | 'paid', amountXof: number): Response => {
    if (typeof session.id !== 'string' || !PAYMENT_ID_PATTERN.test(session.id)) {
        return jsonResp({ error: 'Le service de paiement n’a pas retourné une référence de session valide.' }, 502);
    }
    if (status === 'pending' && !isSasPayCheckoutUrl(session.checkout_url)) {
        return jsonResp({ error: 'Le service de paiement a renvoyé un lien invalide. Réessayez.' }, 502);
    }
    return jsonResp({
        sessionId: session.id,
        checkoutUrl: isSasPayCheckoutUrl(session.checkout_url) ? session.checkout_url : null,
        status,
        amountXOF: amountXof,
    }, 200);
};

const handleCreateHostedVipCheckout = async (payload: Rec, user: CallerUser): Promise<Response> => {
    const orderId = payload.orderId;
    const months = payload.months;
    const country = typeof payload.country === 'string' ? payload.country.trim().toUpperCase() : null;
    // The account email is used when available; the name defaults to the username.
    const customerName = (typeof payload.customerName === 'string' && payload.customerName.trim())
        || user.username
        || (user.email ? user.email.split('@')[0] : '')
        || 'Client VIP';
    const customerEmail = user.email
        || (typeof payload.customerEmail === 'string' ? payload.customerEmail.trim() : '');
    if (typeof orderId !== 'string' || !ORDER_ID_PATTERN.test(orderId)) {
        return jsonResp({ error: 'Référence de commande invalide.' }, 400);
    }
    if (!isPlanMonths(months)) {
        return jsonResp({ error: 'Choisissez une durée de 1 à 100 mois.' }, 400);
    }
    if (!country || !/^[A-Z]{2}$/.test(country) || !ALLOWED_CHECKOUT_COUNTRIES.has(country)) {
        return jsonResp({ error: 'Choisissez un pays de paiement pris en charge.' }, 400);
    }
    if (!customerName || customerName.length > 120) {
        return jsonResp({ error: 'Saisissez un nom valide.' }, 400);
    }
    if (customerEmail.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customerEmail)) {
        return jsonResp({ error: 'Saisissez une adresse e-mail valide.' }, 400);
    }
    const order = await claimOrder(orderId, user, true, months);
    if (!order) return jsonResp({ error: ORDER_FORBIDDEN }, 403);
    if (order.durationMonths !== months || order.amountXof !== amountFor(orderId, months)) {
        return jsonResp({ error: 'Cette commande ne correspond plus à la durée ou au tarif choisi. Recommencez la commande.' }, 409);
    }

    // Both lookups run at the same time; a PAID session still takes priority over a PENDING one.
    const statuses = ['PAID', 'PENDING'] as const;
    const lookups = await Promise.all(statuses.map((status) => findExistingSession(orderId, order.amountXof, status)));
    for (const [index, status] of statuses.entries()) {
        const existing = lookups[index];
        if (existing.error) return jsonResp({ error: existing.error }, 502);
        if (!existing.complete) {
            return jsonResp({ error: 'Impossible de vérifier qu’aucune session de paiement en double n’existe.' }, 503);
        }
        if (existing.session) {
            if (!sessionMatchesVipOrder(existing.session, orderId, order.amountXof)) {
                console.error('SasPay hosted session does not match the VIP order.', { orderId });
                return jsonResp({ error: 'La session existante ne correspond pas à cet abonnement.' }, 409);
            }
            return hostedSessionResponse(existing.session, status === 'PAID' ? 'paid' : 'pending', order.amountXof);
        }
    }

    let response;
    try {
        response = await callSasPay('/checkout-sessions/', {
            method: 'POST',
            body: JSON.stringify({
                amount: order.amountXof.toFixed(2),
                currency: CURRENCY,
                ...(country ? { country } : {}),
                description: descriptionFor(orderId),
                customer_email: customerEmail,
                customer_name: customerName,
                metadata: {
                    order_id: orderId,
                    purchase_type: 'vip_subscription',
                    plan: planFor(orderId).plan,
                    duration_months: months,
                    user_id: user.id,
                    ...(country ? { country_code: country } : {}),
                },
            }),
        });
    } catch (error) {
        console.error('SasPay hosted checkout creation failed.', error);
        return jsonResp({ error: 'Impossible de joindre le service de paiement.' }, 502);
    }
    if (!response.ok) return jsonResp({ error: sasPayErrorMessage(response.body, response.status) }, 502);

    const session = unwrapData(response.body);
    if (
        !isRec(session)
        || !sessionMatchesVipOrder(session, orderId, order.amountXof)
        || (country !== null && session.country !== country)
    ) {
        console.error('SasPay returned an invalid VIP checkout session.', { orderId });
        return jsonResp({ error: 'La session créée ne correspond pas au pays sélectionné.' }, 502);
    }
    return hostedSessionResponse(session, 'pending', order.amountXof);
};

const handleCheckHostedVipCheckout = async (payload: Rec, user: CallerUser): Promise<Response> => {
    const sessionId = payload.paymentId;
    const orderId = payload.orderId;
    if (typeof sessionId !== 'string' || !PAYMENT_ID_PATTERN.test(sessionId)) {
        return jsonResp({ error: 'Référence de session invalide.' }, 400);
    }
    if (typeof orderId !== 'string' || !ORDER_ID_PATTERN.test(orderId)) {
        return jsonResp({ error: 'Référence de commande invalide.' }, 400);
    }
    const order = await claimOrder(orderId, user, false);
    if (!order) return jsonResp({ error: ORDER_FORBIDDEN }, 403);
    if (order.status === 'completed') return await completedResponse(orderId);

    let statusResponse;
    try {
        statusResponse = await callSasPay(
            `/checkout-sessions/${encodeURIComponent(sessionId)}/status/`,
            { method: 'GET' }
        );
    } catch (error) {
        console.error('SasPay hosted checkout status check failed.', error);
        return jsonResp({ error: 'Impossible de vérifier le statut du paiement.' }, 502);
    }
    const statusData = unwrapData(statusResponse.body);
    if (!statusResponse.ok || !isRec(statusData)) {
        return jsonResp({ error: sasPayErrorMessage(statusResponse.body, statusResponse.status) }, 502);
    }

    const sessionStatus = typeof statusData.status === 'string' ? statusData.status.toUpperCase() : 'PENDING';
    const transactionStatus = typeof statusData.transaction_status === 'string'
        ? statusData.transaction_status.toUpperCase()
        : '';
    if (sessionStatus === 'PAID' && transactionStatus === 'SUCCESS') {
        let detailResponse;
        try {
            detailResponse = await callSasPay(
                `/checkout-sessions/${encodeURIComponent(sessionId)}/`,
                { method: 'GET' }
            );
        } catch (error) {
            console.error('SasPay hosted checkout detail check failed.', error);
            return jsonResp({ error: 'Impossible de confirmer les détails du paiement.' }, 502);
        }
        const session = unwrapData(detailResponse.body);
        if (        !detailResponse.ok
        || !isRec(session)
        || !sessionMatchesVipOrder(session, orderId, order.amountXof)
        || session.id !== sessionId) {
            console.error('Paid SasPay session does not match the VIP order.', { sessionId, orderId });
            return jsonResp({ error: 'Ce paiement ne correspond pas à cet abonnement.' }, 403);
        }

        return await completedResponse(orderId);
    }

    const status = sessionStatus === 'CANCELLED' ? 'cancelled'
        : sessionStatus === 'EXPIRED' || sessionStatus === 'FAILED' || transactionStatus === 'FAILED' ? 'failed'
        : 'pending';
    return jsonResp({ status }, 200);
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

    if (payload.action === 'list-countries') return await handleListCountries();

    // Every other action needs a signed-in account.
    let user: CallerUser | null;
    try {
        user = await resolveUser(req);
    } catch (error) {
        console.error('User verification failed.', error);
        return jsonResp({ error: 'Impossible de vérifier votre compte. Réessayez.' }, 503);
    }
    if (!user) return jsonResp({ error: 'Connectez-vous pour payer votre abonnement.' }, 401);

    try {
        if (payload.action === 'check-status') return await handleCheckStatus(payload, user);
        if (payload.action === 'create-hosted-vip-checkout') return await handleCreateHostedVipCheckout(payload, user);
        if (payload.action === 'check-checkout-session') return await handleCheckHostedVipCheckout(payload, user);
        return await handleInitiate(payload, user);
    } catch (error) {
        console.error('Subscription order handling failed.', error);
        return jsonResp({ error: 'Le service d’abonnement est momentanément indisponible. Réessayez.' }, 503);
    }
});
