// Signed-in app: bottom tab bar on phones, side rail on desktop.
import React, { useState } from 'react';
import { StyleSheet, TouchableOpacity, useWindowDimensions, View } from 'react-native';
import { Feather, MaterialCommunityIcons } from '@expo/vector-icons';
import { LocalizedText as Text, useLanguage } from '../../context/LanguageContext';
import { useSocial } from '../../context/SocialContext';
import { AppTab, useVip } from '../../context/VipContext';
import { Avatar, CreatorAvatar } from '../../components/social/Avatar';
import { NavItem, NavShell } from '../../components/nav/NavShell';
import { C, WIDE_BREAKPOINT } from '../../components/social/theme';
import { fx, Wordmark } from '../../components/social/motion';
import { demoParam } from '../../lib/demo';
import { FeedScreen } from './FeedScreen';
import { ReelsScreen } from './ReelsScreen';
import { CreatorProfileScreen } from './CreatorProfileScreen';
import { MySpaceScreen } from './MySpaceScreen';
import { SettingsPage, SettingsScreen } from './SettingsScreen';

// ?demo=fr&settings=1 (or =password, =appearance, =profile) opens the settings directly.
const initialSettings = (): SettingsPage | null => {
    const value = demoParam('settings');
    if (value === null) return null;
    return value === 'password' || value === 'appearance' || value === 'profile' ? value : 'main';
};

export const AppShell: React.FC = () => {
    const { language } = useLanguage();
    const en = language === 'en';
    const { tab, setTab, account } = useVip();
    const { openChat, unreadChat, creator } = useSocial();
    const { width } = useWindowDimensions();
    const wide = width >= WIDE_BREAKPOINT;
    const [settings, setSettings] = useState<SettingsPage | null>(initialSettings);

    const tabItem = (key: AppTab, label: string, icon: NavItem['icon']): NavItem => ({
        key,
        label,
        icon,
        active: !settings && tab === key,
        onPress: () => {
            setSettings(null);
            setTab(key);
        },
    });

    const items: NavItem[] = [
        tabItem('feed', en ? 'Home' : 'Accueil',
            (active) => <MaterialCommunityIcons name={active ? 'home-variant' : 'home-variant-outline'} size={27} color={active ? C.violet : C.muted} />),
        tabItem('reels', 'Reels',
            (active) => <MaterialCommunityIcons name={active ? 'play-box-multiple' : 'play-box-multiple-outline'} size={26} color={active ? C.violet : C.muted} />),
        tabItem('jojo', 'Jojo', (active) => (
            <View style={[styles.avatarIcon, active && styles.avatarIconActive]}>
                <CreatorAvatar uri={creator.avatarUrl} size={24} />
            </View>
        )),
        tabItem('me', en ? 'My space' : 'Mon espace', (active) => (
            <View style={[styles.avatarIcon, active && styles.avatarIconActive]}>
                <Avatar uri={account?.avatarUrl} name={account?.username} size={24} />
            </View>
        )),
    ];

    const railItems: NavItem[] = [
        ...items,
        {
            key: 'messages',
            label: 'Messages',
            icon: () => <Feather name="send" size={24} color={C.text} />,
            badge: unreadChat,
            onPress: openChat,
        },
        {
            key: 'settings',
            label: en ? 'Settings' : 'Paramètres',
            icon: () => <Feather name="settings" size={24} color={C.text} />,
            active: !!settings,
            onPress: () => setSettings('main'),
        },
    ];

    const screen = settings ? <SettingsScreen page={settings} onNavigate={setSettings} />
        : tab === 'reels' ? <ReelsScreen />
            : tab === 'jojo' ? <CreatorProfileScreen />
                : tab === 'me' ? <MySpaceScreen onOpenSettings={() => setSettings('main')} />
                    : (
                        <FeedScreen
                            header={!wide ? (
                                <View style={styles.phoneHeader}>
                                    <Wordmark />
                                    <View style={{ flex: 1 }} />
                                    <TouchableOpacity onPress={openChat} style={styles.headerButton} accessibilityLabel="Messages">
                                        <Feather name="send" size={23} color={C.text} />
                                        {unreadChat > 0 && (
                                            <View style={styles.badge}>
                                                <Text style={styles.badgeText}>{unreadChat > 9 ? '9+' : unreadChat}</Text>
                                            </View>
                                        )}
                                    </TouchableOpacity>
                                </View>
                            ) : undefined}
                        />
                    );

    return (
        <NavShell
            look={{
                bg: C.bg,
                barBg: tab === 'reels' && !settings ? C.reelBar : C.bg,
                border: C.border,
                activeBg: C.raised,
                text: C.text,
                soft: C.soft,
                dot: C.gold,
                badge: C.like,
                refined: true,
            }}
            brand={(labels) => <Wordmark size={labels ? 30 : 26} short={!labels} />}
            railItems={railItems}
            barItems={items}
        >
            {/* A short fade between tabs and settings pages. */}
            <View key={settings ?? tab} {...fx('fade')} style={styles.screen}>
                {screen}
            </View>
        </NavShell>
    );
};

const styles = StyleSheet.create({
    screen: {
        flex: 1,
        minHeight: 0,
    },
    phoneHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 14,
        paddingTop: 10,
        paddingBottom: 4,
    },
    headerButton: {
        padding: 6,
    },
    badge: {
        position: 'absolute',
        top: -4,
        right: -6,
        minWidth: 18,
        height: 18,
        borderRadius: 9,
        paddingHorizontal: 4,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: C.like,
        borderWidth: 2,
        borderColor: C.bg,
    },
    badgeText: {
        color: '#ffffff',
        fontSize: 10,
        fontWeight: '800',
    },
    avatarIcon: {
        width: 28,
        height: 28,
        borderRadius: 14,
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 2,
        borderColor: 'transparent',
    },
    avatarIconActive: {
        borderColor: C.gold,
    },
});
