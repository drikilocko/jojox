// Sign up, sign in, forgot password and "check your inbox".
import React, { useState } from 'react';
import {
    ActivityIndicator,
    KeyboardAvoidingView,
    Platform,
    ScrollView,
    StyleSheet,
    TextInput,
    TextInputProps,
    TouchableOpacity,
    View,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Feather } from '@expo/vector-icons';
import { LocalizedText as Text, useLanguage } from '../../context/LanguageContext';
import { useVip } from '../../context/VipContext';
import {
    AuthFailure,
    authErrorText,
    isValidEmail,
    isValidUsername,
    MIN_PASSWORD_LENGTH,
    normalizeUsername,
    resendConfirmation,
    sendPasswordReset,
    signInWithEmail,
    signUpWithEmail,
} from '../../lib/auth';
import { A, C } from '../../components/social/theme';
import { fx, Wordmark } from '../../components/social/motion';
import { TYPE } from '../../components/social/type';
import { AccessDenied } from '../../components/AccessDenied';
import { ageOn, denyAge, isAgeDenied, isoBirthdate, MIN_AGE } from '../../lib/age';
import { Birthdate, BirthdateField, EMPTY_BIRTHDATE } from './BirthdateField';

export const Field: React.FC<TextInputProps & { icon: React.ComponentProps<typeof Feather>['name']; secure?: boolean }> = ({
    icon, secure, style, ...props
}) => {
    const [hidden, setHidden] = useState(true);
    return (
        <View {...fx('field')} style={styles.field}>
            <Feather name={icon} size={17} color={C.muted} />
            <TextInput
                {...props}
                secureTextEntry={secure ? hidden : undefined}
                placeholderTextColor={C.faint}
                style={[styles.input, style]}
            />
            {secure && (
                <TouchableOpacity onPress={() => setHidden((value) => !value)} accessibilityLabel={hidden ? 'Show password' : 'Hide password'}>
                    <Feather name={hidden ? 'eye' : 'eye-off'} size={17} color={C.muted} />
                </TouchableOpacity>
            )}
        </View>
    );
};

export const AuthFrame: React.FC<{ children: React.ReactNode; onBack?: () => void }> = ({ children, onBack }) => (
    <LinearGradient colors={[A('gold', 12), A('secondary', 5), C.bg]} locations={[0, 0.25, 0.6]} style={styles.page}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
            <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
                {onBack && (
                    <TouchableOpacity onPress={onBack} style={styles.back} accessibilityLabel="Back">
                        <Feather name="arrow-left" size={22} color={C.text} />
                    </TouchableOpacity>
                )}
                <View {...fx('fade')} style={styles.card}>
                    <Wordmark size={42} style={styles.brand} />
                    {children}
                </View>
            </ScrollView>
        </KeyboardAvoidingView>
    </LinearGradient>
);

export const PrimaryButton: React.FC<{ label: string; onPress: () => void; busy?: boolean }> = ({ label, onPress, busy }) => (
    <TouchableOpacity {...fx('press')} onPress={onPress} disabled={busy} activeOpacity={0.88} accessibilityRole="button" style={styles.primaryWrap}>
        <LinearGradient colors={[C.accent, C.accentDeep]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.primary}>
            {busy ? <ActivityIndicator color={C.onAccent} /> : <Text style={styles.primaryText}>{label}</Text>}
        </LinearGradient>
    </TouchableOpacity>
);

export const AuthScreen: React.FC = () => {
    const { language } = useLanguage();
    const en = language === 'en';
    const {
        authMode: mode, setAuthMode, navigateTo, pendingEmail, setPendingEmail, demo, demoSignIn, linkError, clearLinkError,
    } = useVip();
    const [email, setEmail] = useState(pendingEmail);
    const [password, setPassword] = useState('');
    const [username, setUsername] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [info, setInfo] = useState<string | null>(null);
    const [canResend, setCanResend] = useState(false);
    const [birthdate, setBirthdate] = useState<Birthdate>(EMPTY_BIRTHDATE);
    const [adult, setAdult] = useState(false);
    const [ageDenied, setAgeDenied] = useState(isAgeDenied);

    const switchMode = (next: typeof mode) => {
        setError(null);
        setInfo(null);
        setCanResend(false);
        setAuthMode(next);
    };

    const run = async (action: () => Promise<void>) => {
        setBusy(true);
        setError(null);
        setInfo(null);
        try {
            await action();
        } catch (actionError: unknown) {
            setError(authErrorText(actionError, en));
            setCanResend(actionError instanceof AuthFailure && actionError.kind === 'email-not-confirmed');
        } finally {
            setBusy(false);
        }
    };

    const handleSignUp = () => run(async () => {
        if (!isValidEmail(email)) throw new Error(en ? 'Enter a valid email address.' : 'Saisissez une adresse e-mail valide.');
        if (!isValidUsername(username)) {
            throw new Error(en
                ? 'Username: 3 to 30 characters, lowercase letters, numbers, dots or underscores.'
                : 'Nom d’utilisateur : 3 à 30 caractères, lettres minuscules, chiffres, points ou tirets bas.');
        }
        if (password.length < MIN_PASSWORD_LENGTH) {
            throw new Error(en
                ? `The password needs at least ${MIN_PASSWORD_LENGTH} characters.`
                : `Le mot de passe doit contenir au moins ${MIN_PASSWORD_LENGTH} caractères.`);
        }
        const born = isoBirthdate(birthdate.day, birthdate.month, birthdate.year);
        if (!born) throw new Error(en ? 'Enter your date of birth.' : 'Indiquez votre date de naissance.');
        if (ageOn(born) < MIN_AGE) {
            // No account is requested; the refusal screen lets them correct the date.
            denyAge(false);
            setAgeDenied(true);
            return;
        }
        if (!adult) throw new Error(en ? 'Confirm that you are 18 or older.' : 'Certifiez avoir 18 ans ou plus.');
        const result = await signUpWithEmail({ email, password, username, birthdate: born });
        if (demo) {
            demoSignIn();
            return;
        }
        if (result.needsConfirmation) {
            setPendingEmail(email.trim());
            switchMode('inbox');
        }
    });

    const handleSignIn = () => run(async () => {
        if (!isValidEmail(email) || !password) {
            throw new Error(en ? 'Enter your email and password.' : 'Saisissez votre e-mail et votre mot de passe.');
        }
        await signInWithEmail(email, password);
        if (demo) demoSignIn();
    });

    const handleForgot = () => run(async () => {
        if (!isValidEmail(email)) throw new Error(en ? 'Enter a valid email address.' : 'Saisissez une adresse e-mail valide.');
        await sendPasswordReset(email);
        setInfo(en
            ? 'If an account exists for this email, a reset link is on its way. Check your inbox and spam folder.'
            : 'Si un compte existe pour cet e-mail, un lien de réinitialisation arrive. Vérifiez votre boîte de réception et vos spams.');
    });

    const handleResend = () => run(async () => {
        await resendConfirmation(email || pendingEmail);
        setInfo(en ? 'Confirmation email sent again.' : 'E-mail de confirmation renvoyé.');
        setCanResend(false);
    });

    const banner = linkError ? (
        <View style={styles.errorBox}>
            <Feather name="alert-circle" size={15} color={C.danger} />
            <Text style={styles.errorText}>
                {en ? 'This link is invalid or has expired. Ask for a new one.' : 'Ce lien est invalide ou a expiré. Demandez-en un nouveau.'}
            </Text>
            <TouchableOpacity onPress={clearLinkError}><Feather name="x" size={15} color={C.muted} /></TouchableOpacity>
        </View>
    ) : null;

    if (mode === 'inbox') {
        return (
            <AuthFrame onBack={() => navigateTo('gate')}>
                <View style={styles.inboxIcon}>
                    <Feather name="mail" size={30} color={C.lilac} />
                </View>
                <Text style={styles.title}>{en ? 'Check your inbox' : 'Vérifiez votre boîte mail'}</Text>
                <Text style={styles.subtitle}>
                    {en ? 'We sent a confirmation link to ' : 'Nous avons envoyé un lien de confirmation à '}
                    <Text style={{ color: C.text, fontWeight: '700' }}>{pendingEmail || email}</Text>
                    {en ? '. Open it to activate your account, then come back here.' : '. Ouvrez-le pour activer votre compte, puis revenez ici.'}
                </Text>
                {info && <Text style={styles.info}>{info}</Text>}
                {error && <Text style={styles.errorPlain}>{error}</Text>}
                <PrimaryButton label={en ? 'I confirmed, sign in' : 'J’ai confirmé, me connecter'} onPress={() => switchMode('signin')} />
                <TouchableOpacity onPress={() => { void handleResend(); }} style={styles.linkRow} disabled={busy}>
                    <Text style={styles.link}>{en ? 'Resend the email' : 'Renvoyer l’e-mail'}</Text>
                </TouchableOpacity>
            </AuthFrame>
        );
    }

    if (mode === 'forgot') {
        return (
            <AuthFrame onBack={() => switchMode('signin')}>
                <Text style={styles.title}>{en ? 'Forgot your password?' : 'Mot de passe oublié ?'}</Text>
                <Text style={styles.subtitle}>
                    {en ? 'Enter your email: we will send you a link to choose a new password.' : 'Saisissez votre e-mail : nous vous envoyons un lien pour choisir un nouveau mot de passe.'}
                </Text>
                {banner}
                <Field icon="mail" value={email} onChangeText={setEmail} placeholder="E-mail" keyboardType="email-address" autoCapitalize="none" autoComplete="email" onSubmitEditing={() => { void handleForgot(); }} />
                {info && <Text style={styles.info}>{info}</Text>}
                {error && <Text style={styles.errorPlain}>{error}</Text>}
                <PrimaryButton label={en ? 'Send the link' : 'Envoyer le lien'} onPress={() => { void handleForgot(); }} busy={busy} />
                <TouchableOpacity onPress={() => switchMode('signin')} style={styles.linkRow}>
                    <Text style={styles.link}>{en ? 'Back to sign in' : 'Retour à la connexion'}</Text>
                </TouchableOpacity>
            </AuthFrame>
        );
    }

    const signup = mode === 'signup';
    if (signup && ageDenied) return <AccessDenied onRetry={() => setAgeDenied(false)} onHome={() => navigateTo('gate')} />;
    return (
        <AuthFrame onBack={() => navigateTo('gate')}>
            <Text style={styles.title}>{signup ? (en ? 'Create your account' : 'Créez votre compte') : (en ? 'Welcome back' : 'Bon retour')}</Text>
            <Text style={styles.subtitle}>
                {signup
                    ? en ? 'Watch, like and comment on Jojo’s videos.' : 'Regardez, aimez et commentez les vidéos de Jojo.'
                    : en ? 'Sign in to find your space.' : 'Connectez-vous pour retrouver votre espace.'}
            </Text>
            {banner}
            <Field icon="mail" value={email} onChangeText={setEmail} placeholder="E-mail" keyboardType="email-address" autoCapitalize="none" autoComplete="email" />
            {signup && (
                <Field
                    icon="at-sign"
                    value={username}
                    onChangeText={(text) => setUsername(normalizeUsername(text))}
                    placeholder={en ? 'Username' : 'Nom d’utilisateur'}
                    autoCapitalize="none"
                    autoCorrect={false}
                    maxLength={30}
                />
            )}
            <Field
                icon="lock"
                secure
                value={password}
                onChangeText={setPassword}
                placeholder={en ? 'Password' : 'Mot de passe'}
                autoCapitalize="none"
                autoComplete={signup ? 'new-password' : 'current-password'}
                onSubmitEditing={() => { void (signup ? handleSignUp() : handleSignIn()); }}
            />
            {signup && (
                <Text style={styles.hint}>
                    {en
                        ? `At least ${MIN_PASSWORD_LENGTH} characters. Username: lowercase letters, numbers, . and _`
                        : `Au moins ${MIN_PASSWORD_LENGTH} caractères. Nom d’utilisateur : minuscules, chiffres, . et _`}
                </Text>
            )}
            {signup && (
                <>
                    <BirthdateField value={birthdate} onChange={setBirthdate} />
                    <TouchableOpacity
                        style={styles.check}
                        onPress={() => setAdult((value) => !value)}
                        accessibilityRole="checkbox"
                        accessibilityState={{ checked: adult }}
                    >
                        <View style={[styles.checkBox, adult && styles.checkBoxOn]}>
                            {adult && <Feather name="check" size={15} color={C.onAccent} />}
                        </View>
                        <Text style={styles.checkText}>{en ? 'I confirm I am 18 or older' : 'Je certifie avoir 18 ans ou plus'}</Text>
                    </TouchableOpacity>
                </>
            )}
            {!signup && (
                <TouchableOpacity onPress={() => switchMode('forgot')} style={styles.forgot}>
                    <Text style={styles.linkSmall}>{en ? 'Forgot password?' : 'Mot de passe oublié ?'}</Text>
                </TouchableOpacity>
            )}
            {info && <Text style={styles.info}>{info}</Text>}
            {error && <Text style={styles.errorPlain}>{error}</Text>}
            {canResend && (
                <TouchableOpacity onPress={() => { void handleResend(); }} style={styles.linkRow}>
                    <Text style={styles.link}>{en ? 'Resend the confirmation email' : 'Renvoyer l’e-mail de confirmation'}</Text>
                </TouchableOpacity>
            )}
            <PrimaryButton
                label={signup ? (en ? 'Sign up' : 'S’inscrire') : (en ? 'Sign in' : 'Se connecter')}
                onPress={() => { void (signup ? handleSignUp() : handleSignIn()); }}
                busy={busy}
            />
            <View style={styles.divider} />
            <View style={styles.switchRow}>
                <Text style={styles.switchText}>{signup ? (en ? 'Already have an account?' : 'Déjà un compte ?') : (en ? 'New here?' : 'Pas encore de compte ?')}</Text>
                <TouchableOpacity onPress={() => switchMode(signup ? 'signin' : 'signup')}>
                    <Text style={styles.link}>{signup ? (en ? 'Sign in' : 'Se connecter') : (en ? 'Sign up' : 'S’inscrire')}</Text>
                </TouchableOpacity>
            </View>
        </AuthFrame>
    );
};

const styles = StyleSheet.create({
    page: { flex: 1 },
    scroll: { flexGrow: 1, justifyContent: 'center', padding: 20, paddingVertical: 40 },
    back: { position: 'absolute', top: 14, left: 14, padding: 6, zIndex: 2 },
    card: {
        width: '100%', maxWidth: 400, alignSelf: 'center', gap: 12, padding: 24, borderRadius: 24,
        backgroundColor: A('surface', 92), borderWidth: 1, borderColor: C.border,
    },
    brand: { textAlign: 'center', marginBottom: 2 },
    title: { ...TYPE.title, fontSize: 25, lineHeight: 32, color: C.strong, textAlign: 'center' },
    subtitle: { color: C.muted, fontSize: 14, lineHeight: 20, textAlign: 'center', marginBottom: 6 },
    field: {
        flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, borderRadius: 12,
        borderWidth: 1, borderColor: C.borderStrong, backgroundColor: C.bg,
    },
    input: { flex: 1, color: C.text, fontSize: 16, fontFamily: 'Montserrat_400Regular', paddingVertical: 13, minWidth: 0 },
    hint: { color: C.faint, fontSize: 12, lineHeight: 17 },
    forgot: { alignSelf: 'flex-end' },
    linkSmall: { color: C.violet, fontSize: 13, fontWeight: '700' },
    primaryWrap: { marginTop: 4 },
    primary: { height: 50, borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
    primaryText: { color: C.onAccent, fontSize: 16, fontWeight: '700', letterSpacing: 0.3 },
    info: { color: C.success, fontSize: 13, lineHeight: 19 },
    errorPlain: { color: C.danger, fontSize: 13, lineHeight: 19 },
    errorBox: {
        flexDirection: 'row', alignItems: 'center', gap: 8, padding: 10, borderRadius: 10,
        backgroundColor: A('dangerBg', 30), borderWidth: 1, borderColor: A('danger', 40),
    },
    errorText: { flex: 1, color: C.dangerText, fontSize: 13 },
    check: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 4 },
    checkBox: {
        width: 24, height: 24, borderRadius: 7, alignItems: 'center', justifyContent: 'center',
        borderWidth: 2, borderColor: C.borderStrong,
    },
    checkBoxOn: { backgroundColor: C.accent, borderColor: C.accent },
    checkText: { flex: 1, color: C.soft, fontSize: 14 },
    divider: { height: StyleSheet.hairlineWidth, backgroundColor: C.border, marginVertical: 6 },
    switchRow: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
    switchText: { color: C.muted, fontSize: 14 },
    link: { color: C.violet, fontSize: 14, fontWeight: '700' },
    linkRow: { alignItems: 'center', paddingVertical: 6 },
    inboxIcon: {
        alignSelf: 'center', width: 68, height: 68, borderRadius: 34, alignItems: 'center', justifyContent: 'center',
        backgroundColor: A('accent', 15), borderWidth: 1, borderColor: A('lilac', 35),
    },
});
