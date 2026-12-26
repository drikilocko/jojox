import React from 'react';
import { ActivityIndicator, SafeAreaView, StatusBar, StyleSheet, Text, View } from 'react-native';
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
import { GateScreen } from './src/screens/GateScreen';
import { QuickPaymentScreen } from './src/screens/QuickPaymentScreen';
import { VideoAdminScreen } from './src/screens/VideoAdminScreen';
import { VideoLibraryScreen } from './src/screens/VideoLibraryScreen';
import { LanguageProvider } from './src/context/LanguageContext';
import { installWebInputFocus } from './src/lib/webInputFocus';

installWebInputFocus();

const MainNavigator: React.FC = () => {
    const { activeScreen } = useVip();

    const renderScreen = () => {
        switch (activeScreen) {
            case 'quick-payment':
                return <QuickPaymentScreen />;
            case 'video':
                return <VideoLibraryScreen />;
            case 'free-preview':
                return <VideoLibraryScreen previewOnly />;
            case 'admin':
                return <VideoAdminScreen />;
            case 'gate':
            default:
                return <GateScreen />;
        }
    };

    return <View style={styles.appWrapper}>{renderScreen()}</View>;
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
                <SafeAreaView style={styles.safeArea}>
                    <StatusBar barStyle="dark-content" backgroundColor="#ffffff" />
                    <MainNavigator />
                </SafeAreaView>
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
        backgroundColor: '#07090f',
    },
    loadingMark: {
        width: 58,
        height: 58,
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: 19,
        backgroundColor: '#211b3c',
        borderWidth: 1,
        borderColor: 'rgba(196, 181, 253, 0.3)',
    },
    loadingMarkText: {
        color: '#c4b5fd',
        fontSize: 30,
        fontWeight: '800',
    },
    loadingText: {
        color: '#94a3b8',
        fontSize: 14,
        fontWeight: '600',
    },
    safeArea: {
        flex: 1,
        backgroundColor: '#07090f',
    },
    appWrapper: {
        flex: 1,
    },
});
