import React, { createContext, useContext, useEffect, useState } from 'react';
import {
    ACCESS_SESSION_IDLE_MS,
    clearPaidAccessSession,
    recordPaidAccessActivity,
    restorePaidAccess,
} from '../lib/access';
import type { PlanId } from '../lib/plans';

export type ScreenName = 'admin' | 'gate' | 'quick-payment' | 'video' | 'free-preview';

interface VipContextType {
    activeScreen: ScreenName;
    navigateTo: (screen: ScreenName) => void;
    lockSite: () => Promise<void>;
    isSiteUnlocked: boolean;
    /** Plan preselected on the payment page (e.g. after an "Upgrade" tap). */
    paymentPlan: PlanId;
    setPaymentPlan: (plan: PlanId) => void;
}

const VipContext = createContext<VipContextType | undefined>(undefined);

const isAdminPath = () =>
    typeof window !== 'undefined' && window.location.pathname.replace(/\/+$/, '') === '/admin';

export const VipProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
    const [isSiteUnlocked, setIsSiteUnlocked] = useState(false);
    const [paymentPlan, setPaymentPlan] = useState<PlanId>('standard');
    const [activeScreen, setActiveScreen] = useState<ScreenName>(() => (isAdminPath() ? 'admin' : 'gate'));

    useEffect(() => {
        if (isAdminPath()) return;

        restorePaidAccess()
            .then((expiry) => {
                if (expiry !== null) {
                    setIsSiteUnlocked(true);
                    setActiveScreen('video');
                } else {
                    setIsSiteUnlocked(false);
                    setActiveScreen('gate');
                }
            })
            .catch((error: unknown) => {
                console.error('Unable to verify saved SasPay access.', error);
                setIsSiteUnlocked(false);
                setActiveScreen('gate');
            });
    }, []);

    useEffect(() => {
        if (typeof window === 'undefined') return;

        const handlePopState = () => {
            setActiveScreen(isAdminPath() ? 'admin' : 'gate');
        };
        window.addEventListener('popstate', handlePopState);
        return () => window.removeEventListener('popstate', handlePopState);
    }, []);

    const lockSite = async () => {
        setIsSiteUnlocked(false);
        setActiveScreen('gate');
        try {
            await clearPaidAccessSession();
        } catch (error: unknown) {
            console.error('Unable to clear the active VIP session.', error);
        }
    };

    // The VIP session locks after ACCESS_SESSION_IDLE_MS without interaction; active video playback counts as activity.
    useEffect(() => {
        if (!isSiteUnlocked || typeof document === 'undefined') return;

        let mounted = true;
        let expiring = false;
        let lastActivity = Date.now();
        let expiryTimer: ReturnType<typeof setTimeout>;

        const expireSession = () => {
            if (expiring) return;
            expiring = true;
            clearTimeout(expiryTimer);
            clearPaidAccessSession()
                .catch((error: unknown) => {
                    console.error('Unable to clear the expired VIP session.', error);
                })
                .finally(() => {
                    if (!mounted) return;
                    setIsSiteUnlocked(false);
                    setActiveScreen('gate');
                });
        };

        const scheduleExpiry = () => {
            clearTimeout(expiryTimer);
            const remaining = ACCESS_SESSION_IDLE_MS - (Date.now() - lastActivity);
            expiryTimer = setTimeout(expireSession, Math.max(remaining, 0));
        };

        const handleActivity = () => {
            if (Date.now() - lastActivity >= ACCESS_SESSION_IDLE_MS) {
                expireSession();
                return;
            }

            lastActivity = Date.now();
            recordPaidAccessActivity().catch((error: unknown) => {
                console.error('Unable to persist VIP session activity.', error);
            });
            scheduleExpiry();
        };

        const handleVideoActivity = (event: Event) => {
            const video = event.target;
            if (video instanceof HTMLVideoElement && !video.paused && !video.ended) {
                handleActivity();
            }
        };

        const handleVisibilityChange = () => {
            if (!document.hidden) handleActivity();
        };

        const activityEvents: Array<keyof DocumentEventMap> = [
            'pointerdown',
            'keydown',
            'touchstart',
            'scroll',
            'wheel',
        ];
        activityEvents.forEach((eventName) => {
            document.addEventListener(eventName, handleActivity, { passive: true });
        });
        document.addEventListener('timeupdate', handleVideoActivity, true);
        document.addEventListener('visibilitychange', handleVisibilityChange);
        recordPaidAccessActivity().catch((error: unknown) => {
            console.error('Unable to persist VIP session activity.', error);
        });
        scheduleExpiry();

        return () => {
            mounted = false;
            clearTimeout(expiryTimer);
            activityEvents.forEach((eventName) => {
                document.removeEventListener(eventName, handleActivity);
            });
            document.removeEventListener('timeupdate', handleVideoActivity, true);
            document.removeEventListener('visibilitychange', handleVisibilityChange);
        };
    }, [isSiteUnlocked]);

    const navigateTo = (screen: ScreenName) => {
        setActiveScreen(screen);
        if (typeof window !== 'undefined') {
            const nextPath = screen === 'admin' ? '/admin' : '/';
            if (window.location.pathname !== nextPath) {
                window.history.pushState(null, '', nextPath);
            }
            window.scrollTo({ top: 0, behavior: 'smooth' });
        }
    };

    return (
        <VipContext.Provider value={{ activeScreen, navigateTo, lockSite, isSiteUnlocked, paymentPlan, setPaymentPlan }}>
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
