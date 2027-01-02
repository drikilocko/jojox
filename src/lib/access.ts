// Device storage for a SasPay payment that is still waiting for confirmation,
// so the check resumes after a reload or a return from the payment app.
// (Access codes are gone: access now comes from the signed-in account's subscription.)
import AsyncStorage from '@react-native-async-storage/async-storage';
import { MAX_PLAN_MONTHS, MIN_PLAN_MONTHS } from './plans';

const PENDING_PAYMENT_ID_KEY = '@zone-de-papy/pending-saspay-payment-id-v1';
const PENDING_ORDER_ID_KEY = '@zone-de-papy/pending-order-id-v1';
const PENDING_CHECKOUT_URL_KEY = '@zone-de-papy/pending-saspay-checkout-url-v1';
const PENDING_PAYMENT_KIND_KEY = '@zone-de-papy/pending-saspay-payment-kind-v1';
const PENDING_PAYMENT_USER_KEY = '@zone-de-papy/pending-saspay-user-v1';
const PENDING_DURATION_MONTHS_KEY = '@zone-de-papy/pending-duration-months-v1';
const PENDING_UNIT_PRICE_XOF_KEY = '@zone-de-papy/pending-unit-price-xof-v1';

// Left behind by the access-code version of the site; removed on sign-in / sign-out.
const LEGACY_KEYS = [
    '@zone-de-papy/saspay-access-expiry-v1',
    '@zone-de-papy/access-last-activity-v1',
    '@zone-de-papy/last-issued-access-code-v1',
    '@zone-de-papy/access-code-installation-id-v1',
    '@zone-de-papy/pending-invoice-token-v1',
];

export type PendingPaymentKind = 'checkout' | 'softpay';

export interface PendingSasPayPayment {
    paymentId: string;
    orderId: string;
    checkoutUrl: string | null;
    kind: PendingPaymentKind;
    months: number | null;
    unitPriceXof: number | null;
}

export interface PendingSasPayOrder {
    orderId: string;
    kind: PendingPaymentKind;
    months: number | null;
    unitPriceXof: number | null;
}

const kindOf = (value: string | null): PendingPaymentKind => (value === 'checkout' ? 'checkout' : 'softpay');
const monthsOf = (value: string | null): number | null => {
    const months = value === null || value === '' ? NaN : Number(value);
    return Number.isInteger(months) && months >= MIN_PLAN_MONTHS && months <= MAX_PLAN_MONTHS ? months : null;
};
const unitPriceOf = (value: string | null): number | null => {
    const unitPriceXof = value === null || value === '' ? NaN : Number(value);
    return Number.isInteger(unitPriceXof) && unitPriceXof > 0 ? unitPriceXof : null;
};

/** A pending payment of another account on this device is ignored (the server would refuse it anyway). */
const belongsTo = (storedUser: string | null, userId: string) => storedUser === null || storedUser === userId;

export async function getPendingSasPayPayment(userId: string): Promise<PendingSasPayPayment | null> {
    const values = await AsyncStorage.multiGet([
        PENDING_PAYMENT_ID_KEY,
        PENDING_ORDER_ID_KEY,
        PENDING_CHECKOUT_URL_KEY,
        PENDING_PAYMENT_KIND_KEY,
        PENDING_PAYMENT_USER_KEY,
        PENDING_DURATION_MONTHS_KEY,
        PENDING_UNIT_PRICE_XOF_KEY,
    ]);
    const paymentId = values[0][1];
    const orderId = values[1][1];
    if (!paymentId || !orderId || !belongsTo(values[4][1], userId)) return null;
    return {
        paymentId,
        orderId,
        checkoutUrl: values[2][1] || null,
        kind: kindOf(values[3][1]),
        months: monthsOf(values[5][1]),
        unitPriceXof: unitPriceOf(values[6][1]),
    };
}

export async function getPendingSasPayOrder(userId: string): Promise<PendingSasPayOrder | null> {
    const [orderId, kind, user, months, unitPrice] = await AsyncStorage.multiGet([
        PENDING_ORDER_ID_KEY,
        PENDING_PAYMENT_KIND_KEY,
        PENDING_PAYMENT_USER_KEY,
        PENDING_DURATION_MONTHS_KEY,
        PENDING_UNIT_PRICE_XOF_KEY,
    ]);
    return orderId[1] && belongsTo(user[1], userId)
        ? {
            orderId: orderId[1],
            kind: kindOf(kind[1]),
            months: monthsOf(months[1]),
            unitPriceXof: unitPriceOf(unitPrice[1]),
        }
        : null;
}

export async function savePendingSasPayOrderId(
    userId: string,
    orderId: string,
    kind: PendingPaymentKind = 'softpay',
    months: number | null = null,
    unitPriceXof: number | null = null
): Promise<void> {
    await AsyncStorage.multiSet([
        [PENDING_ORDER_ID_KEY, orderId],
        [PENDING_PAYMENT_KIND_KEY, kind],
        [PENDING_PAYMENT_USER_KEY, userId],
        [PENDING_DURATION_MONTHS_KEY, months?.toString() ?? ''],
        [PENDING_UNIT_PRICE_XOF_KEY, unitPriceXof?.toString() ?? ''],
    ]);
}

export async function savePendingSasPayPayment(userId: string, payment: PendingSasPayPayment): Promise<void> {
    await AsyncStorage.multiSet([
        [PENDING_PAYMENT_ID_KEY, payment.paymentId],
        [PENDING_ORDER_ID_KEY, payment.orderId],
        [PENDING_CHECKOUT_URL_KEY, payment.checkoutUrl ?? ''],
        [PENDING_PAYMENT_KIND_KEY, payment.kind],
        [PENDING_PAYMENT_USER_KEY, userId],
        [PENDING_DURATION_MONTHS_KEY, payment.months?.toString() ?? ''],
        [PENDING_UNIT_PRICE_XOF_KEY, payment.unitPriceXof?.toString() ?? ''],
    ]);
}

export async function clearPendingSasPayPayment(): Promise<void> {
    await AsyncStorage.multiRemove([
        PENDING_PAYMENT_ID_KEY,
        PENDING_ORDER_ID_KEY,
        PENDING_CHECKOUT_URL_KEY,
        PENDING_PAYMENT_KIND_KEY,
        PENDING_PAYMENT_USER_KEY,
        PENDING_DURATION_MONTHS_KEY,
        PENDING_UNIT_PRICE_XOF_KEY,
    ]);
}

/** Removes what the access-code version stored on this device. */
export async function clearLegacyAccessStorage(): Promise<void> {
    await AsyncStorage.multiRemove(LEGACY_KEYS);
}
