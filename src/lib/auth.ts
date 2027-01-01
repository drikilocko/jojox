// Accounts: Supabase Auth with email + password and a unique username.
// Only the publishable key is used here; the session is stored by supabase-js.
import { Platform } from 'react-native';
import { supabase, getErrorMessage } from './supabase';
import { isDemoMode } from './demo';

export const USERNAME_PATTERN = /^[a-z0-9._]{3,30}$/;
export const MIN_PASSWORD_LENGTH = 8;

/** Lower-cases and strips characters a username cannot contain. */
export const normalizeUsername = (value: string): string =>
    value.toLowerCase().replace(/\s+/g, '').replace(/[^a-z0-9._]/g, '').slice(0, 30);

export const isValidUsername = (value: string): boolean => USERNAME_PATTERN.test(value);

export const isValidEmail = (value: string): boolean => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());

const siteOrigin = (): string | undefined =>
    Platform.OS === 'web' && typeof window !== 'undefined' ? window.location.origin : undefined;

// The reset / confirmation link lands on the site with the result in the URL hash.
// supabase-js reads and clears it asynchronously, so it is captured here, when the module loads.
const readLandingHash = (): { recovery: boolean; error: string | null } => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return { recovery: false, error: null };
    const params = new URLSearchParams(window.location.hash.replace(/^#/, ''));
    const query = new URLSearchParams(window.location.search);
    const error = params.get('error_description') || query.get('error_description');
    return {
        recovery: params.get('type') === 'recovery',
        error: error ? error.replace(/\+/g, ' ') : null,
    };
};

export const landingHash = readLandingHash();

export type AuthErrorKind =
    | 'invalid-credentials'
    | 'email-not-confirmed'
    | 'already-registered'
    | 'weak-password'
    | 'rate-limited'
    | 'network'
    | 'underage'
    | 'other';

export class AuthFailure extends Error {
    kind: AuthErrorKind;

    constructor(kind: AuthErrorKind, message: string) {
        super(message);
        this.kind = kind;
    }
}

const classifyAuthError = (error: unknown): AuthFailure => {
    const message = getErrorMessage(error);
    const lower = message.toLowerCase();
    const code = typeof error === 'object' && error !== null && 'code' in error ? String((error as { code: unknown }).code) : '';
    if (code === 'invalid_credentials' || lower.includes('invalid login credentials')) {
        return new AuthFailure('invalid-credentials', message);
    }
    if (code === 'email_not_confirmed' || lower.includes('email not confirmed')) {
        return new AuthFailure('email-not-confirmed', message);
    }
    if (code === 'user_already_exists' || lower.includes('already registered') || lower.includes('already been registered')) {
        return new AuthFailure('already-registered', message);
    }
    if (code === 'weak_password' || lower.includes('password should')) {
        return new AuthFailure('weak-password', message);
    }
    if (code === 'over_email_send_rate_limit' || code === 'over_request_rate_limit' || lower.includes('rate limit')) {
        return new AuthFailure('rate-limited', message);
    }
    if (lower.includes('failed to fetch') || lower.includes('network')) {
        return new AuthFailure('network', message);
    }
    return new AuthFailure('other', message);
};

export const authErrorText = (error: unknown, en: boolean): string => {
    const failure = error instanceof AuthFailure ? error : classifyAuthError(error);
    switch (failure.kind) {
        case 'underage':
            return en
                ? 'Access denied. You must be 18 or older to create an account.'
                : 'Accès refusé. Vous devez avoir 18 ans ou plus pour créer un compte.';
        case 'invalid-credentials':
            return en ? 'Wrong email or password.' : 'E-mail ou mot de passe incorrect.';
        case 'email-not-confirmed':
            return en
                ? 'Confirm your email first: open the link we sent you.'
                : 'Confirmez d’abord votre e-mail : ouvrez le lien que nous vous avons envoyé.';
        case 'already-registered':
            return en
                ? 'An account already exists with this email. Sign in instead.'
                : 'Un compte existe déjà avec cet e-mail. Connectez-vous.';
        case 'weak-password':
            return en
                ? `Choose a stronger password (at least ${MIN_PASSWORD_LENGTH} characters).`
                : `Choisissez un mot de passe plus solide (au moins ${MIN_PASSWORD_LENGTH} caractères).`;
        case 'rate-limited':
            return en
                ? 'Too many attempts. Wait a few minutes and try again.'
                : 'Trop de tentatives. Patientez quelques minutes puis réessayez.';
        case 'network':
            return en
                ? 'Cannot reach the server. Check your connection.'
                : 'Impossible de joindre le serveur. Vérifiez votre connexion.';
        default:
            return failure.message || (en ? 'Something went wrong.' : 'Une erreur est survenue.');
    }
};

/** Creates the account. `needsConfirmation` is true when the project requires an email confirmation first. */
export async function signUpWithEmail(params: {
    email: string;
    password: string;
    username: string;
    /** 'YYYY-MM-DD'; the database refuses sign-ups without an 18+ birth date. */
    birthdate: string;
}): Promise<{ needsConfirmation: boolean }> {
    if (isDemoMode()) return { needsConfirmation: false };
    const { data, error } = await supabase.auth.signUp({
        email: params.email.trim(),
        password: params.password,
        options: {
            data: { username: params.username, birthdate: params.birthdate },
            emailRedirectTo: siteOrigin(),
        },
    });
    // The age trigger surfaces as this generic Supabase error.
    if (error && getErrorMessage(error).toLowerCase().includes('database error saving new user')) {
        throw new AuthFailure('underage', getErrorMessage(error));
    }
    if (error) throw classifyAuthError(error);
    // With confirmation on, an existing email comes back as a user without identities.
    if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
        throw new AuthFailure('already-registered', 'User already registered');
    }
    return { needsConfirmation: !data.session };
}

export async function signInWithEmail(email: string, password: string): Promise<void> {
    if (isDemoMode()) return;
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    if (error) throw classifyAuthError(error);
}

export async function resendConfirmation(email: string): Promise<void> {
    if (isDemoMode()) return;
    const { error } = await supabase.auth.resend({
        type: 'signup',
        email: email.trim(),
        options: { emailRedirectTo: siteOrigin() },
    });
    if (error) throw classifyAuthError(error);
}

export async function sendPasswordReset(email: string): Promise<void> {
    if (isDemoMode()) return;
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: siteOrigin() });
    if (error) throw classifyAuthError(error);
}

export async function updatePassword(password: string): Promise<void> {
    if (isDemoMode()) return;
    const { error } = await supabase.auth.updateUser({ password });
    if (error) throw classifyAuthError(error);
}

export async function signOutEverywhere(): Promise<void> {
    if (isDemoMode()) return;
    const { error } = await supabase.auth.signOut();
    if (error) throw error;
}

/** The signed-in user's access token, or null when signed out. */
export async function getAccessToken(): Promise<string | null> {
    if (isDemoMode()) return null;
    const { data } = await supabase.auth.getSession();
    return data.session?.access_token ?? null;
}

/** Removes the auth result from the address bar once it has been handled. */
export const clearLandingHash = () => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    if (window.location.hash) {
        window.history.replaceState(null, '', window.location.pathname + window.location.search);
    }
};
