import React, { useState } from 'react';
import { ActivityIndicator, SafeAreaView, StatusBar, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useFonts } from 'expo-font';
import {
    Montserrat_400Regular,
} from '@expo-google-fonts/montserrat/400Regular';
import {
    Montserrat_500Medium,
} from '@expo-google-fonts/montserrat/500Medium';
import {
    Montserrat_600SemiBold,
} from '@expo-google-fonts/montserrat/600SemiBold';
import {
    Montserrat_700Bold,
} from '@expo-google-fonts/montserrat/700Bold';
import {
    Montserrat_800ExtraBold,
} from '@expo-google-fonts/montserrat/800ExtraBold';
import {
    Montserrat_900Black,
} from '@expo-google-fonts/montserrat/900Black';
import { VipProvider, useVip } from './src/context/VipContext';
import { SocialProvider } from './src/context/SocialContext';
import { ThemeProvider, useTheme } from './src/context/ThemeContext';
import { Onboarding } from './src/components/onboarding/Onboarding';
import { AccessDenied } from './src/components/AccessDenied';
import { C } from './src/components/social/theme';
import { isSiteDenied } from './src/lib/age';
import { demoParam } from './src/lib/demo';
import { GateScreen } from './src/screens/GateScreen';
import { QuickPaymentScreen } from './src/screens/QuickPaymentScreen';
import { VideoAdminScreen } from './src/screens/VideoAdminScreen';
import { AppShell } from './src/screens/social/AppShell';
import { AuthScreen } from './src/screens/auth/AuthScreen';
import { UsernameScreen } from './src/screens/auth/UsernameScreen';
import { ResetPasswordScreen } from './src/screens/auth/ResetPasswordScreen';
import { LanguageProvider, LocalizedText, useLanguage } from './src/context/LanguageContext';
import { installWebScrollbar } from './src/lib/webScrollbar';
import { installWebInputFocus } from './src/lib/webInputFocus';
import { installWebDesign } from './src/lib/webDesign';
import { Wordmark } from './src/components/social/motion';

installWebInputFocus();
installWebScrollbar();
installWebDesign();

const Splash: React.FC = () => (
    <View style={styles.loadingScreen}>
        <Wordmark size={42} />
        <ActivityIndicator size="small" color={C.gold} />
    </View>
);

const AccountError: React.FC = () => {
    const { refreshAccount, signOut } = useVip();
    const { language } = useLanguage();
    const en = language === 'en';
    return (
        <View style={styles.loadingScreen}>
            <LocalizedText style={styles.errorTitle}>{en ? 'Unable to load your account' : 'Impossible de charger votre compte'}</LocalizedText>
            <LocalizedText style={styles.loadingText}>{en ? 'Check your connection and try again.' : 'Vérifiez votre connexion et réessayez.'}</LocalizedText>
            <TouchableOpacity style={styles.retryButton} onPress={() => { void refreshAccount(); }}>
                <LocalizedText style={styles.retryText}>{en ? 'Try again' : 'Réessayer'}</LocalizedText>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => { void signOut(); }}>
                <LocalizedText style={styles.loadingText}>{en ? 'Sign out' : 'Se déconnecter'}</LocalizedText>
            </TouchableOpacity>
        </View>
    );
};

const MainNavigator: React.FC = () => {
    const { activeScreen, status, account, accountError, recovery } = useVip();
    const signedIn = status === 'signed-in';

    const renderScreen = () => {
        // The admin route keeps its own sign-in (owned by the admin screen).
        if (activeScreen === 'admin') return <VideoAdminScreen />;
        if (status === 'loading' || (signedIn && !account && !accountError)) return <Splash />;
        if (recovery) return <ResetPasswordScreen />;
        if (signedIn && !account) return <AccountError />;
        if (signedIn && account && !account.username) return <UsernameScreen />;
        if (activeScreen === 'quick-payment') return signedIn ? <QuickPaymentScreen /> : <AuthScreen />;
        if (activeScreen === 'auth' && !signedIn) return <AuthScreen />;
        return signedIn ? <AppShell /> : <GateScreen />;
    };

    return <View style={styles.appWrapper}>{renderScreen()}</View>;
};

/** Theme, data and screens. The admin space has its own theme choice and is not age-gated. */
const ThemedApp: React.FC = () => {
    const { activeScreen } = useVip();
    const admin = activeScreen === 'admin';
    return (
        <ThemeProvider admin={admin}>
            <SocialProvider>
                <AppFrame admin={admin} />
            </SocialProvider>
        </ThemeProvider>
    );
};

const AppFrame: React.FC<{ admin: boolean }> = ({ admin }) => {
    const { dark, colors } = useTheme();
    // ?demo=fr&screen=age-denied previews the refusal.
    const [denied, setDenied] = useState(() => demoParam('screen') === 'age-denied' || isSiteDenied());
    const blocked = denied && !admin;
    return (
        <SafeAreaView style={styles.safeArea}>
            <StatusBar barStyle={dark ? 'light-content' : 'dark-content'} backgroundColor={colors.bg} />
            {blocked ? <AccessDenied site onRetry={() => setDenied(false)} /> : <MainNavigator />}
            {!blocked && <Onboarding languageOnly={admin} onDenied={() => setDenied(true)} />}
        </SafeAreaView>
    );
};

export default function App() {
    const [fontsLoaded, fontError] = useFonts({
        Montserrat_400Regular,
        Montserrat_500Medium,
        Montserrat_600SemiBold,
        Montserrat_700Bold,
        Montserrat_800ExtraBold,
        Montserrat_900Black,
    });

    if (fontError) {
        throw fontError;
    }

    if (!fontsLoaded) {
        return (
            <View style={styles.loadingScreen}>
                <View style={styles.loadingMark}>
                    <Text style={styles.loadingMarkText}>J</Text>
                </View>
                <ActivityIndicator size="small" color="#c4b5fd" />
                <Text style={styles.loadingText}>Jojo</Text>
            </View>
        );
    }

    return (
        <LanguageProvider>
            <VipProvider>
                <ThemedApp />
            </VipProvider>
        </LanguageProvider>
    );
}

const styles = StyleSheet.create({
    loadingScreen: {
        flex: 1,
        minHeight: '100%',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 14,
        backgroundColor: C.bg,
    },
    loadingMark: {
        width: 58,
        height: 58,
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: 19,
        backgroundColor: C.deep,
        borderWidth: 1,
        borderColor: C.borderStrong,
    },
    loadingMarkText: {
        color: C.lilac,
        fontSize: 30,
        fontWeight: '800',
    },
    loadingText: {
        color: C.muted,
        fontSize: 14,
        fontWeight: '600',
    },
    errorTitle: {
        color: C.strong,
        fontSize: 17,
        fontWeight: '700',
        textAlign: 'center',
    },
    retryButton: {
        paddingHorizontal: 22,
        paddingVertical: 12,
        borderRadius: 12,
        backgroundColor: C.accentDeep,
    },
    retryText: {
        color: '#ffffff',
        fontSize: 15,
        fontWeight: '700',
    },
    safeArea: {
        flex: 1,
        backgroundColor: C.bg,
    },
    appWrapper: {
        flex: 1,
    },
});
