// Navigation frame shared by the member app and the admin space: a side rail on desktop,
// a bottom tab bar on phones. The caller gives the colors, so each keeps its own look.
import React from 'react';
import { ScrollView, StyleSheet, TouchableOpacity, useWindowDimensions, View } from 'react-native';
import { LocalizedText as Text } from '../../context/LanguageContext';
import { WIDE_BREAKPOINT } from '../social/theme';

export interface NavItem {
    key: string;
    label: string;
    icon: (active: boolean) => React.ReactNode;
    active?: boolean;
    badge?: number;
    onPress: () => void;
}

export interface NavLook {
    bg: string;
    barBg: string;
    border: string;
    activeBg: string;
    text: string;
    soft: string;
    dot: string;
    badge: string;
    /** Member app: gold bar on the active entry and a caption under each tab. */
    refined?: boolean;
}

interface Props {
    look: NavLook;
    brand: (labels: boolean) => React.ReactNode;
    railItems: NavItem[];
    /** Extra entries pinned under the rail. */
    railFooter?: NavItem[];
    barItems: NavItem[];
    /** Header shown above the content on phones. */
    topBar?: React.ReactNode;
    children: React.ReactNode;
}

const Badge: React.FC<{ count?: number; look: NavLook }> = ({ count, look }) => (count ? (
    <View style={[styles.badge, { backgroundColor: look.badge, borderColor: look.bg }]}>
        <Text style={styles.badgeText}>{count > 9 ? '9+' : count}</Text>
    </View>
) : null);

export const NavShell: React.FC<Props> = ({ look, brand, railItems, railFooter, barItems, topBar, children }) => {
    const { width } = useWindowDimensions();
    const wide = width >= WIDE_BREAKPOINT;
    const labels = width >= 1100;

    const railEntry = (item: NavItem) => (
        <TouchableOpacity
            key={item.key}
            style={[styles.railItem, item.active && { backgroundColor: look.activeBg }]}
            onPress={item.onPress}
            accessibilityRole="tab"
            accessibilityState={{ selected: !!item.active }}
            accessibilityLabel={item.label}
        >
            {look.refined && item.active && <View style={[styles.railBar, { backgroundColor: look.dot }]} />}
            <View>
                {item.icon(!!item.active)}
                <Badge count={item.badge} look={look} />
            </View>
            {labels && (
                <Text style={[styles.railLabel, { color: item.active ? look.text : look.soft }, item.active && styles.railLabelActive]}>
                    {item.label}
                </Text>
            )}
        </TouchableOpacity>
    );

    // One tree for both sizes, so rotating the phone does not remount the screen.
    return (
        <View style={[styles.root, wide && styles.rootWide, { backgroundColor: look.bg }]}>
            {wide && (
                <View style={[styles.rail, labels && styles.railWide, { borderRightColor: look.border }]}>
                    <ScrollView contentContainerStyle={styles.railContent} showsVerticalScrollIndicator={false}>
                        <View style={styles.railBrand}>{brand(labels)}</View>
                        {railItems.map(railEntry)}
                        {!!railFooter?.length && (
                            <View style={[styles.railFooter, { borderTopColor: look.border }]}>{railFooter.map(railEntry)}</View>
                        )}
                    </ScrollView>
                </View>
            )}
            <View style={styles.main}>
                {!wide && topBar}
                <View style={styles.main}>{children}</View>
            </View>
            {!wide && (
                <View style={[styles.tabBar, { borderTopColor: look.border, backgroundColor: look.barBg }]}>
                    {barItems.map((item) => (
                        <TouchableOpacity
                            key={item.key}
                            style={styles.tabItem}
                            onPress={item.onPress}
                            accessibilityRole="tab"
                            accessibilityState={{ selected: !!item.active }}
                            accessibilityLabel={item.label}
                        >
                            {look.refined && item.active && <View style={[styles.tabBarMark, { backgroundColor: look.dot }]} />}
                            <View style={look.refined && styles.tabIcon}>
                                {item.icon(!!item.active)}
                                <Badge count={item.badge} look={look} />
                            </View>
                            {look.refined ? (
                                <Text numberOfLines={1} style={[styles.tabLabel, { color: item.active ? look.text : look.soft }]}>
                                    {item.label}
                                </Text>
                            ) : <View style={[styles.tabDot, item.active && { backgroundColor: look.dot }]} />}
                        </TouchableOpacity>
                    ))}
                </View>
            )}
        </View>
    );
};

const styles = StyleSheet.create({
    root: { flex: 1, minHeight: 0 },
    rootWide: { flexDirection: 'row' },
    main: { flex: 1, minHeight: 0, minWidth: 0 },
    rail: { width: 76, borderRightWidth: StyleSheet.hairlineWidth },
    railWide: { width: 236 },
    railContent: { flexGrow: 1, paddingHorizontal: 12, paddingVertical: 20, gap: 6 },
    railBrand: { paddingHorizontal: 10, paddingBottom: 18, paddingTop: 6 },
    railItem: { flexDirection: 'row', alignItems: 'center', gap: 16, padding: 12, borderRadius: 12 },
    railLabel: { flexShrink: 1, fontSize: 15, fontWeight: '500' },
    railLabelActive: { fontWeight: '800' },
    railFooter: { marginTop: 'auto', paddingTop: 10, borderTopWidth: StyleSheet.hairlineWidth, gap: 6 },
    tabBar: { flexDirection: 'row', borderTopWidth: StyleSheet.hairlineWidth, paddingBottom: 4 },
    tabItem: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingTop: 10, paddingBottom: 4, gap: 4 },
    tabDot: { width: 4, height: 4, borderRadius: 2, backgroundColor: 'transparent' },
    railBar: { position: 'absolute', left: 0, top: 12, bottom: 12, width: 3, borderRadius: 2 },
    tabBarMark: { position: 'absolute', top: -1, width: 28, height: 2, borderRadius: 2 },
    tabIcon: { height: 30, alignItems: 'center', justifyContent: 'center' },
    tabLabel: { fontSize: 10, letterSpacing: 0.4, fontWeight: '500' },
    badge: {
        position: 'absolute', top: -5, right: -8, minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 4,
        alignItems: 'center', justifyContent: 'center', borderWidth: 2,
    },
    badgeText: { color: '#ffffff', fontSize: 10, fontWeight: '800' },
});
