// Signed-in app: bottom tab bar on phones, side rail on desktop.
import React from 'react';
import { StyleSheet, TouchableOpacity, useWindowDimensions, View } from 'react-native';
import { Feather, MaterialCommunityIcons } from '@expo/vector-icons';
import { LocalizedText as Text, useLanguage } from '../../context/LanguageContext';
import { useSocial } from '../../context/SocialContext';
import { AppTab, useVip } from '../../context/VipContext';
import { Avatar, CreatorAvatar } from '../../components/social/Avatar';
import { C, WIDE_BREAKPOINT } from '../../components/social/theme';
import { FeedScreen } from './FeedScreen';
import { ReelsScreen } from './ReelsScreen';
import { CreatorProfileScreen } from './CreatorProfileScreen';
import { MySpaceScreen } from './MySpaceScreen';

const Wordmark: React.FC<{ size?: number }> = ({ size = 26 }) => (
    <Text style={[styles.wordmark, { fontSize: size }]}>
        Jojo<Text style={[styles.wordmark, { fontSize: size, color: C.gold }]}>.</Text>
    </Text>
);

const UnreadBadge: React.FC<{ count: number }> = ({ count }) => (count > 0 ? (
    <View style={styles.badge}>
        <Text style={styles.badgeText}>{count > 9 ? '9+' : count}</Text>
    </View>
) : null);

export const AppShell: React.FC = () => {
    const { language } = useLanguage();
    const en = language === 'en';
    const { tab, setTab, account } = useVip();
    const { openChat, unreadChat, creator } = useSocial();
    const { width } = useWindowDimensions();
    const wide = width >= WIDE_BREAKPOINT;
    const railLabels = width >= 1100;

    const items: { key: AppTab; label: string; icon: (active: boolean) => React.ReactNode }[] = [
        {
            key: 'feed',
            label: en ? 'Home' : 'Accueil',
            icon: (active) => <MaterialCommunityIcons name={active ? 'home-variant' : 'home-variant-outline'} size={27} color={C.text} />,
        },
        {
            key: 'reels',
            label: 'Reels',
            icon: (active) => <MaterialCommunityIcons name={active ? 'play-box-multiple' : 'play-box-multiple-outline'} size={26} color={C.text} />,
        },
        {
            key: 'jojo',
            label: 'Jojo',
            icon: (active) => (
                <View style={[styles.avatarIcon, active && styles.avatarIconActive]}>
                    <CreatorAvatar uri={creator.avatarUrl} size={24} />
                </View>
            ),
        },
        {
            key: 'me',
            label: en ? 'My space' : 'Mon espace',
            icon: (active) => (
                <View style={[styles.avatarIcon, active && styles.avatarIconActive]}>
                    <Avatar uri={account?.avatarUrl} name={account?.username} size={24} />
                </View>
            ),
        },
    ];

    const screen = tab === 'reels' ? <ReelsScreen />
        : tab === 'jojo' ? <CreatorProfileScreen />
            : tab === 'me' ? <MySpaceScreen />
                : (
                    <FeedScreen
                        header={!wide ? (
                            <View style={styles.phoneHeader}>
                                <Wordmark />
                                <View style={{ flex: 1 }} />
                                <TouchableOpacity onPress={openChat} style={styles.headerButton} accessibilityLabel="Messages">
                                    <Feather name="send" size={23} color={C.text} />
                                    <UnreadBadge count={unreadChat} />
                                </TouchableOpacity>
                            </View>
                        ) : undefined}
                    />
                );

    if (wide) {
        return (
            <View style={styles.wideRoot}>
                <View style={[styles.rail, railLabels && styles.railWide]}>
                    <View style={styles.railBrand}>
                        {railLabels ? <Wordmark size={28} /> : <Text style={[styles.wordmark, { fontSize: 26 }]}>J</Text>}
                    </View>
                    {items.map((item) => {
                        const active = tab === item.key;
                        return (
                            <TouchableOpacity
                                key={item.key}
                                style={[styles.railItem, active && styles.railItemActive]}
                                onPress={() => setTab(item.key)}
                                accessibilityRole="tab"
                                accessibilityState={{ selected: active }}
                                accessibilityLabel={item.label}
                            >
                                {item.icon(active)}
                                {railLabels && <Text style={[styles.railLabel, active && styles.railLabelActive]}>{item.label}</Text>}
                            </TouchableOpacity>
                        );
                    })}
                    <TouchableOpacity style={styles.railItem} onPress={openChat} accessibilityLabel="Messages">
                        <View>
                            <Feather name="send" size={24} color={C.text} />
                            <UnreadBadge count={unreadChat} />
                        </View>
                        {railLabels && <Text style={styles.railLabel}>Messages</Text>}
                    </TouchableOpacity>
                </View>
                <View style={styles.wideContent}>{screen}</View>
            </View>
        );
    }

    return (
        <View style={styles.root}>
            <View style={styles.content}>{screen}</View>
            <View style={[styles.tabBar, tab === 'reels' && styles.tabBarDark]}>
                {items.map((item) => {
                    const active = tab === item.key;
                    return (
                        <TouchableOpacity
                            key={item.key}
                            style={styles.tabItem}
                            onPress={() => setTab(item.key)}
                            accessibilityRole="tab"
                            accessibilityState={{ selected: active }}
                            accessibilityLabel={item.label}
                        >
                            {item.icon(active)}
                            <View style={[styles.tabDot, active && styles.tabDotActive]} />
                        </TouchableOpacity>
                    );
                })}
            </View>
        </View>
    );
};

const styles = StyleSheet.create({
    root: {
        flex: 1,
        backgroundColor: C.bg,
    },
    content: {
        flex: 1,
    },
    wordmark: {
        color: C.text,
        fontWeight: '900',
        letterSpacing: -0.5,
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
    tabBar: {
        flexDirection: 'row',
        borderTopWidth: StyleSheet.hairlineWidth,
        borderTopColor: C.border,
        backgroundColor: C.bg,
        paddingBottom: 4,
    },
    tabBarDark: {
        backgroundColor: '#000',
    },
    tabItem: {
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        paddingTop: 10,
        paddingBottom: 4,
        gap: 4,
    },
    tabDot: {
        width: 4,
        height: 4,
        borderRadius: 2,
        backgroundColor: 'transparent',
    },
    tabDotActive: {
        backgroundColor: C.gold,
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
        borderColor: C.text,
    },
    wideRoot: {
        flex: 1,
        flexDirection: 'row',
        backgroundColor: C.bg,
    },
    rail: {
        width: 76,
        paddingHorizontal: 10,
        paddingVertical: 20,
        gap: 6,
        alignItems: 'center',
        borderRightWidth: StyleSheet.hairlineWidth,
        borderRightColor: C.border,
    },
    railWide: {
        width: 236,
        alignItems: 'stretch',
        paddingHorizontal: 14,
    },
    railBrand: {
        paddingHorizontal: 10,
        paddingBottom: 22,
        paddingTop: 6,
    },
    railItem: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 16,
        padding: 12,
        borderRadius: 12,
    },
    railItemActive: {
        backgroundColor: C.raised,
    },
    railLabel: {
        color: C.soft,
        fontSize: 16,
        fontWeight: '500',
    },
    railLabelActive: {
        color: C.text,
        fontWeight: '800',
    },
    wideContent: {
        flex: 1,
    },
});
