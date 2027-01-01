// Motion helpers, brand pieces and loading skeletons of the user app.
import React from 'react';
import { DimensionValue, StyleProp, StyleSheet, TextStyle, View, ViewStyle } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { LocalizedText as Text } from '../../context/LanguageContext';
import { C, isWeb, RING_COLORS } from './theme';
import { SERIF } from './type';

/** Opts a View into the CSS motion of lib/webDesign: <View {...fx('sheen')} />. */
export const fx = (...names: string[]): object => (isWeb ? { dataSet: { fx: names.join(' ') } } : {});

export const Wordmark: React.FC<{ size?: number; short?: boolean; style?: StyleProp<TextStyle> }> = ({ size = 27, short, style }) => {
    const text = [styles.wordmark, { fontSize: size, lineHeight: Math.round(size * 1.25) }, style];
    return (
        <Text style={text}>
            {short ? 'J' : 'Jojo'}<Text style={[text, { color: C.gold }]}>.</Text>
        </Text>
    );
};

/** A round gold gradient ring that slowly turns around its (still) content. */
export const GoldRing: React.FC<{ size: number; children: React.ReactNode }> = ({ size, children }) => (
    <View style={[styles.ring, { width: size, height: size, borderRadius: size / 2 }]}>
        <View {...fx('spin')} style={StyleSheet.absoluteFill}>
            <LinearGradient
                colors={[...RING_COLORS]}
                start={{ x: 0, y: 1 }}
                end={{ x: 1, y: 0 }}
                style={{ flex: 1, borderRadius: size / 2 }}
            />
        </View>
        {children}
    </View>
);

export const Skeleton: React.FC<{
    width?: DimensionValue;
    height?: DimensionValue;
    radius?: number;
    style?: StyleProp<ViewStyle>;
}> = ({ width = '100%', height = 12, radius = 6, style }) => (
    <View {...fx('shimmer')} style={[{ width, height, borderRadius: radius, backgroundColor: C.raised }, style]} />
);

export const FeedSkeleton: React.FC = () => (
    <View accessibilityLabel="…" accessibilityRole="progressbar">
        <View style={styles.row}>
            {[0, 1, 2, 3, 4].map((key) => <Skeleton key={key} width={64} height={64} radius={32} />)}
        </View>
        {[0, 1].map((key) => (
            <View key={key} style={styles.post}>
                <View style={styles.row}>
                    <Skeleton width={38} height={38} radius={19} />
                    <View style={styles.lines}>
                        <Skeleton width={120} />
                        <Skeleton width={70} height={9} />
                    </View>
                </View>
                <View style={styles.media}><Skeleton height="100%" radius={18} /></View>
                <View style={[styles.lines, { paddingHorizontal: 16 }]}>
                    <Skeleton width="80%" />
                    <Skeleton width="55%" />
                </View>
            </View>
        ))}
    </View>
);

export const GridSkeleton: React.FC<{ count?: number }> = ({ count = 9 }) => (
    <View style={styles.grid} accessibilityRole="progressbar">
        {Array.from({ length: count }, (_, key) => (
            <View key={key} style={styles.cell}>
                <View style={styles.tile}><Skeleton height="100%" radius={8} /></View>
            </View>
        ))}
    </View>
);

const styles = StyleSheet.create({
    wordmark: { color: C.text, fontFamily: SERIF, fontWeight: '700', letterSpacing: -0.3 },
    ring: { alignItems: 'center', justifyContent: 'center' },
    row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 12, overflow: 'hidden' },
    post: { gap: 4, paddingBottom: 18 },
    lines: { gap: 8 },
    media: { aspectRatio: 4 / 5, marginHorizontal: 10, marginBottom: 10 },
    grid: { flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: 1 },
    cell: { width: '33.3333%', padding: 2 },
    tile: { width: '100%', aspectRatio: 3 / 4 },
});
