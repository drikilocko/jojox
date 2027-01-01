import React, { useEffect, useMemo, useState } from 'react';
import {
    ActivityIndicator,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    View,
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import { useVip } from '../context/VipContext';
import { useLanguage } from '../context/LanguageContext';
import { AdminHome } from '../components/admin/AdminHome';
import { colors } from '../components/admin/theme';
import { createDemoAdminApi } from '../components/admin/demoApi';
import { connectDemoFeed } from '../components/admin/demoFeed';
import { errorText, liveAdminApi } from '../lib/adminSocial';
import { supabase } from '../lib/supabase';

const ADMIN_EMAIL = 'jojo@gmail.com';

/** /admin: Jojo's page-owner space. Sign-in and the admin-role check stay here. */
export const VideoAdminScreen: React.FC = () => {
    const { navigateTo } = useVip();
    const { language, setLanguage } = useLanguage();
    const [email, setEmail] = useState(ADMIN_EMAIL);
    const [password, setPassword] = useState('');
    const [isAdmin, setIsAdmin] = useState(false);
    const [checkingSession, setCheckingSession] = useState(true);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const t = (fr: string, en: string) => language === 'en' ? en : fr;

    // Local demo with sample data and no network (dev builds only):
    // http://localhost:8081/admin?demo=fr or ?demo=en
    const demoLanguage = __DEV__ && typeof window !== 'undefined'
        ? new URLSearchParams(window.location.search).get('demo')
        : null;
    const demoApi = useMemo(() => {
        if (demoLanguage === null) return null;
        const api = createDemoAdminApi();
        connectDemoFeed(api);
        return api;
    }, [demoLanguage]);
    useEffect(() => {
        if (demoLanguage === 'fr' || demoLanguage === 'en') setLanguage(demoLanguage);
    }, [demoLanguage]);

    const verifyAdmin = async (userId: string) => {
        const { data, error: profileError } = await supabase
            .from('profiles')
            .select('role')
            .eq('id', userId)
            .maybeSingle();
        if (profileError) throw profileError;
        if (!data || data.role !== 'admin') {
            await supabase.auth.signOut();
            throw new Error(t('Ce compte n’a pas les droits administrateur.', 'This account does not have administrator rights.'));
        }
        setIsAdmin(true);
    };

    useEffect(() => {
        if (demoApi) {
            setCheckingSession(false);
            return;
        }
        let mounted = true;
        supabase.auth.getSession()
            .then(async ({ data, error: sessionError }) => {
                if (sessionError) throw sessionError;
                if (data.session) await verifyAdmin(data.session.user.id);
            })
            .catch((sessionError: unknown) => {
                if (mounted) setError(errorText(sessionError));
            })
            .finally(() => {
                if (mounted) setCheckingSession(false);
            });
        return () => {
            mounted = false;
        };
    }, [demoApi]);

    const handleLogin = async () => {
        setBusy(true);
        setError(null);
        try {
            const { data, error: loginError } = await supabase.auth.signInWithPassword({
                email: email.trim(),
                password,
            });
            if (loginError) throw loginError;
            if (!data.user) throw new Error(t('Connexion administrateur impossible.', 'Administrator sign-in failed.'));
            await verifyAdmin(data.user.id);
        } catch (loginError: unknown) {
            setError(errorText(loginError));
        } finally {
            setBusy(false);
            setCheckingSession(false);
        }
    };

    const handleLogout = async () => {
        if (demoApi) {
            navigateTo('gate');
            return;
        }
        setBusy(true);
        setError(null);
        try {
            const { error: logoutError } = await supabase.auth.signOut();
            if (logoutError) throw logoutError;
            setIsAdmin(false);
            setPassword('');
            navigateTo('gate');
        } catch (logoutError: unknown) {
            setError(errorText(logoutError));
        } finally {
            setBusy(false);
        }
    };

    if (demoApi) {
        return <AdminHome api={demoApi} language={language} setLanguage={setLanguage} onSignOut={() => { void handleLogout(); }} />;
    }

    if (checkingSession) {
        return (
            <View style={styles.centered}>
                <ActivityIndicator size="large" color={colors.gold} />
                <Text style={styles.muted}>{t('Vérification de la session admin…', 'Checking admin session…')}</Text>
            </View>
        );
    }

    if (isAdmin) {
        return (
            <AdminHome
                api={liveAdminApi}
                language={language}
                setLanguage={setLanguage}
                onSignOut={() => { void handleLogout(); }}
                signingOut={busy}
            />
        );
    }

    return (
        <ScrollView
            horizontal={false}
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.loginPage}
        >
            <View style={styles.loginCard}>
                <Feather name="shield" size={30} color={colors.gold} />
                <Text style={styles.heading}>{t('Espace Jojo', 'Jojo’s space')}</Text>
                <Text style={styles.muted}>{t('Connecte-toi avec le compte administrateur.', 'Sign in with the administrator account.')}</Text>
                <Text style={styles.label}>{t('E-mail', 'Email')}</Text>
                <TextInput
                    style={styles.input}
                    value={email}
                    onChangeText={setEmail}
                    autoCapitalize="none"
                    autoCorrect={false}
                    keyboardType="email-address"
                    placeholder="jojo@gmail.com"
                    placeholderTextColor={colors.faint}
                />
                <Text style={styles.label}>{t('Mot de passe', 'Password')}</Text>
                <TextInput
                    style={styles.input}
                    value={password}
                    onChangeText={setPassword}
                    secureTextEntry
                    placeholder={t('Mot de passe administrateur', 'Administrator password')}
                    placeholderTextColor={colors.faint}
                    onSubmitEditing={handleLogin}
                />
                {error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
                <TouchableOpacity style={styles.primaryButton} onPress={handleLogin} disabled={busy}>
                    {busy
                        ? <ActivityIndicator color={colors.onGold} />
                        : <Text style={styles.primaryButtonText}>{t('Se connecter', 'Sign in')}</Text>}
                </TouchableOpacity>
                <TouchableOpacity style={styles.linkButton} onPress={() => navigateTo('gate')}>
                    <Text style={styles.linkText}>{t('Retour à l’accueil', 'Back to home')}</Text>
                </TouchableOpacity>
            </View>
        </ScrollView>
    );
};

const styles = StyleSheet.create({
    loginPage: {
        flexGrow: 1,
        minHeight: '100%',
        backgroundColor: colors.bg,
        alignItems: 'center',
        justifyContent: 'center',
        padding: 20,
    },
    centered: {
        flex: 1,
        backgroundColor: colors.bg,
        alignItems: 'center',
        justifyContent: 'center',
        gap: 12,
    },
    loginCard: {
        width: '100%',
        maxWidth: 440,
        padding: 24,
        borderRadius: 16,
        backgroundColor: colors.sheet,
        gap: 12,
    },
    heading: {
        color: colors.text,
        fontSize: 24,
        fontWeight: '800',
        marginTop: 8,
    },
    muted: {
        color: colors.muted,
        fontSize: 13,
        lineHeight: 20,
    },
    label: {
        color: colors.slate,
        fontSize: 13,
        fontWeight: '600',
        marginTop: 8,
    },
    input: {
        color: colors.text,
        borderColor: colors.inputBorder,
        borderWidth: 1,
        borderRadius: 10,
        backgroundColor: colors.input,
        paddingHorizontal: 12,
        paddingVertical: 11,
        fontSize: 16,
    },
    primaryButton: {
        minHeight: 44,
        borderRadius: 10,
        backgroundColor: colors.gold,
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: 14,
        paddingVertical: 11,
        marginTop: 8,
    },
    primaryButtonText: {
        color: colors.onGold,
        fontSize: 14,
        fontWeight: '700',
    },
    linkButton: {
        alignItems: 'center',
        padding: 8,
    },
    linkText: {
        color: colors.goldSoft,
        fontSize: 13,
        fontWeight: '600',
    },
    error: {
        color: colors.errorText,
        backgroundColor: colors.loginErrorBg,
        borderRadius: 8,
        padding: 12,
    },
});
