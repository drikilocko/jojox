// App state: Supabase Auth session, the signed-in account (get_my_account) and navigation.
import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import type { PlanId } from '../lib/plans';
import { supabase } from '../lib/supabase';
import { Account, getMyAccount } from '../lib/social';
import { clearLandingHash, landingHash, signOutEverywhere } from '../lib/auth';
import { clearLegacyAccessStorage, clearPendingSasPayPayment } from '../lib/access';
import { demoParam, isDemoMode, setDemoSignedIn } from '../lib/demo';

/** 'gate' = home: the landing when signed out, the app when signed in. */
export type ScreenName = 'gate' | 'admin' | 'auth' | 'quick-payment' | 'app';
export type AppTab = 'feed' | 'reels' | 'jojo' | 'me';
export type AuthMode = 'signin' | 'signup' | 'forgot' | 'inbox';
export type SessionStatus = 'loading' | 'signed-out' | 'signed-in';

interface VipContextType {
    activeScreen: ScreenName;
    navigateTo: (screen: ScreenName) => void;
    tab: AppTab;
    setTab: (tab: AppTab) => void;
    authMode: AuthMode;
    setAuthMode: (mode: AuthMode) => void;
    /** Opens sign-in / sign-up; with `thenPayment` the payment page opens once signed in. */
    openAuth: (mode: AuthMode, thenPayment?: boolean) => void;
    /** Email shown on the "check your inbox" screen. */
    pendingEmail: string;
    setPendingEmail: (email: string) => void;
    status: SessionStatus;
    userId: string | null;
    account: Account | null;
    accountError: boolean;
    refreshAccount: () => Promise<Account | null>;
    setAccount: (account: Account) => void;
    signOut: () => Promise<void>;
    /** The visitor arrived from a password-reset link. */
    recovery: boolean;
    finishRecovery: () => void;
    /** Error carried by an auth link (expired link…). */
    linkError: string | null;
    clearLinkError: () => void;
    /** Plan preselected on the payment page (e.g. after an "Upgrade" tap). */
    paymentPlan: PlanId;
    setPaymentPlan: (plan: PlanId) => void;
    /** Opens the payment page for a plan, asking to sign up first when signed out. */
    openPayment: (plan: PlanId) => void;
    demo: boolean;
    /** ?demo only: acts as if sign-in / sign-up succeeded. */
    demoSignIn: () => void;
}

const VipContext = createContext<VipContextType | undefined>(undefined);

const isAdminPath = () =>
    typeof window !== 'undefined' && window.location.pathname.replace(/\/+$/, '') === '/admin';

const initialDemoScreen = (): { screen: ScreenName; authMode: AuthMode } => {
    const value = demoParam('screen');
    if (value === 'signin' || value === 'signup' || value === 'forgot' || value === 'inbox') {
        return { screen: 'auth', authMode: value };
    }
    if (value === 'payment') return { screen: 'quick-payment', authMode: 'signup' };
    return { screen: 'gate', authMode: 'signup' };
};

const initialDemoTab = (): AppTab => {
    const value = demoParam('tab');
    return value === 'reels' || value === 'jojo' || value === 'me' ? value : 'feed';
};

export const VipProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
    const demo = isDemoMode();
    const demoStart = demo ? initialDemoScreen() : null;
    const [activeScreen, setActiveScreen] = useState<ScreenName>(() =>
        isAdminPath() ? 'admin' : demoStart?.screen ?? 'gate');
    const [tab, setTabState] = useState<AppTab>(() => (demo ? initialDemoTab() : 'feed'));
    const [authMode, setAuthMode] = useState<AuthMode>(demoStart?.authMode ?? 'signup');
    const [pendingEmail, setPendingEmail] = useState(demo ? 'amina@example.com' : '');
    const [status, setStatus] = useState<SessionStatus>('loading');
    const [userId, setUserId] = useState<string | null>(null);
    const [account, setAccountState] = useState<Account | null>(null);
    const [accountError, setAccountError] = useState(false);
    const [recovery, setRecovery] = useState(landingHash.recovery || (demo && demoParam('screen') === 'reset'));
    const [linkError, setLinkError] = useState<string | null>(landingHash.error);
    const [paymentPlan, setPaymentPlan] = useState<PlanId>('standard');
    const paymentAfterAuth = useRef(false);
    // undefined until the first session check, so a first "signed out" result still leaves the loading state.
    const userIdRef = useRef<string | null | undefined>(undefined);

    const refreshAccount = useCallback(async (): Promise<Account | null> => {
        try {
            const next = await getMyAccount();
            setAccountState(next);
            setAccountError(false);
            return next;
        } catch (error: unknown) {
            console.error('Unable to load the account.', error);
            setAccountError(true);
            return null;
        }
    }, []);

    const applyUser = useCallback((nextUserId: string | null) => {
        if (nextUserId === userIdRef.current) return;
        userIdRef.current = nextUserId;
        setUserId(nextUserId);
        if (nextUserId) {
            setStatus('signed-in');
            setAccountState(null);
            clearLegacyAccessStorage().catch(() => undefined);
            void refreshAccount();
        } else {
            setStatus('signed-out');
            setAccountState(null);
            setAccountError(false);
        }
    }, [refreshAccount]);

    useEffect(() => {
        if (demo) {
            applyUser(demoParam('guest') === '1' || demoStart?.screen === 'auth' ? null : 'demo-user');
            return;
        }

        let mounted = true;
        supabase.auth.getSession()
            .then(({ data }) => {
                if (mounted) applyUser(data.session?.user.id ?? null);
            })
            .catch((error: unknown) => {
                console.error('Unable to restore the session.', error);
                if (mounted) applyUser(null);
            });

        const { data } = supabase.auth.onAuthStateChange((event, session) => {
            // Supabase calls must not run inside this callback: defer them.
            setTimeout(() => {
                if (!mounted) return;
                if (event === 'PASSWORD_RECOVERY') setRecovery(true);
                if (event === 'SIGNED_IN' || event === 'PASSWORD_RECOVERY') clearLandingHash();
                applyUser(session?.user.id ?? null);
            }, 0);
        });

        return () => {
            mounted = false;
            data.subscription.unsubscribe();
        };
    }, [applyUser, demo]);

    // After "sign up to pay", open the payment page as soon as the account is ready.
    useEffect(() => {
        if (status === 'signed-in' && account?.username && paymentAfterAuth.current) {
            paymentAfterAuth.current = false;
            setActiveScreen('quick-payment');
        } else if (status === 'signed-in' && activeScreen === 'auth' && account?.username) {
            setActiveScreen('gate');
        }
    }, [status, account, activeScreen]);

    useEffect(() => {
        if (typeof window === 'undefined') return;
        const handlePopState = () => setActiveScreen(isAdminPath() ? 'admin' : 'gate');
        window.addEventListener('popstate', handlePopState);
        return () => window.removeEventListener('popstate', handlePopState);
    }, []);

    const navigateTo = useCallback((screen: ScreenName) => {
        setActiveScreen(screen);
        if (typeof window !== 'undefined' && window.history) {
            const nextPath = screen === 'admin' ? '/admin' : '/';
            if (window.location.pathname !== nextPath) {
                window.history.pushState(null, '', nextPath + window.location.search);
            }
            window.scrollTo?.({ top: 0, behavior: 'smooth' });
        }
    }, []);

    const openAuth = useCallback((mode: AuthMode, thenPayment = false) => {
        paymentAfterAuth.current = thenPayment;
        setAuthMode(mode);
        navigateTo('auth');
    }, [navigateTo]);

    const openPayment = useCallback((plan: PlanId) => {
        setPaymentPlan(plan);
        if (userIdRef.current) {
            navigateTo('quick-payment');
        } else {
            openAuth('signup', true);
        }
    }, [navigateTo, openAuth]);

    const setTab = useCallback((next: AppTab) => {
        setTabState(next);
        setActiveScreen((current) => (current === 'admin' ? current : 'gate'));
    }, []);

    const signOut = useCallback(async () => {
        try {
            await signOutEverywhere();
        } catch (error: unknown) {
            console.error('Unable to sign out.', error);
        }
        await clearPendingSasPayPayment().catch(() => undefined);
        paymentAfterAuth.current = false;
        setTabState('feed');
        if (demo) {
            setDemoSignedIn(false);
            userIdRef.current = null;
            setUserId(null);
            setStatus('signed-out');
            setAccountState(null);
        } else {
            applyUser(null);
        }
        navigateTo('gate');
    }, [applyUser, demo, navigateTo]);

    const demoSignIn = useCallback(() => {
        if (!demo) return;
        setDemoSignedIn(true);
        applyUser('demo-user');
    }, [applyUser, demo]);

    const finishRecovery = useCallback(() => {
        setRecovery(false);
        clearLandingHash();
        navigateTo('gate');
    }, [navigateTo]);

    const clearLinkError = useCallback(() => {
        setLinkError(null);
        clearLandingHash();
    }, []);

    return (
        <VipContext.Provider
            value={{
                activeScreen,
                navigateTo,
                tab,
                setTab,
                authMode,
                setAuthMode,
                openAuth,
                pendingEmail,
                setPendingEmail,
                status,
                userId,
                account,
                accountError,
                refreshAccount,
                setAccount: setAccountState,
                signOut,
                recovery,
                finishRecovery,
                linkError,
                clearLinkError,
                paymentPlan,
                setPaymentPlan,
                openPayment,
                demo,
                demoSignIn,
            }}
        >
            {children}
        </VipContext.Provider>
    );
};

export const useVip = () => {
    const context = useContext(VipContext);
    if (!context) {
        throw new Error('useVip must be used within a VipProvider');
    }
    return context;
};
