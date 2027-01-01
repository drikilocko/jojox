import React, { useCallback, useEffect, useRef } from 'react';
import { Animated, Easing, ImageBackground, Platform, StyleSheet, TouchableOpacity, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Feather, MaterialCommunityIcons } from '@expo/vector-icons';
import { LocalizedText as Text, useLanguage } from '../../context/LanguageContext';
import { FeedVideo, planNeededFor } from '../../lib/social';
import { formatPlanPrice, PLANS } from '../../lib/plans';
import { C } from './theme';
import { fx } from './motion';
import { TYPE } from './type';

const NATIVE = Platform.OS !== 'web';

/** Single tap after a short delay, or double tap. */
export const useTaps = (onSingle: () => void, onDouble: () => void, delay = 260) => {
    const last = useRef(0);
    const timer = useRef<ReturnType<typeof setTimeout>>();
    useEffect(() => () => clearTimeout(timer.current), []);
    return useCallback(() => {
        const now = Date.now();
        if (now - last.current < delay) {
            clearTimeout(timer.current);
            last.current = 0;
            onDouble();
            return;
        }
        last.current = now;
        timer.current = setTimeout(onSingle, delay);
    }, [onSingle, onDouble, delay]);
};

const PARTICLES = [[-0.8, -0.5], [0.75, -0.65], [0.95, 0.25], [-0.9, 0.35], [0.15, -0.95], [-0.25, 0.85]];

const reducedMotion = () => Platform.OS === 'web' && typeof window !== 'undefined'
    && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** The big heart that pops on a double tap. Change `burst` to play it. */
export const HeartBurst: React.FC<{ burst: number; size?: number }> = ({ burst, size = 96 }) => {
    const scale = useRef(new Animated.Value(0)).current;
    const opacity = useRef(new Animated.Value(0)).current;

    useEffect(() => {
        if (!burst) return;
        scale.setValue(0.2);
        opacity.setValue(1);
        Animated.sequence([
            Animated.spring(scale, { toValue: 1.1, friction: 4, tension: 160, useNativeDriver: NATIVE }),
            Animated.timing(scale, { toValue: 1, duration: 90, useNativeDriver: NATIVE }),
            Animated.delay(280),
            Animated.parallel([
                Animated.timing(opacity, { toValue: 0, duration: 260, easing: Easing.in(Easing.quad), useNativeDriver: NATIVE }),
                Animated.timing(scale, { toValue: 0.6, duration: 260, useNativeDriver: NATIVE }),
            ]),
        ]).start();
    }, [burst, opacity, scale]);

    return (
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.center]}>
            {/* Small hearts that fly away with the big one. */}
            {!reducedMotion() && PARTICLES.map(([x, y], index) => (
                <Animated.View
                    key={index}
                    style={[styles.particle, {
                        opacity,
                        transform: [
                            { translateX: scale.interpolate({ inputRange: [0, 1.1], outputRange: [0, x * size] }) },
                            { translateY: scale.interpolate({ inputRange: [0, 1.1], outputRange: [0, y * size] }) },
                        ],
                    }]}
                >
                    <MaterialCommunityIcons name="heart" size={size * 0.18} color={index % 2 ? C.mediaGold : '#ffffff'} />
                </Animated.View>
            ))}
            <Animated.View style={{ opacity, transform: [{ scale }] }}>
                <MaterialCommunityIcons name="heart" size={size} color="#ffffff" style={styles.heartShadow} />
            </Animated.View>
        </View>
    );
};

/** Blurred cover under a slow gold sheen, an animated lock, the price and the unlock button. */
export const LockedOverlay: React.FC<{
    video: Pick<FeedVideo, 'visibility' | 'coverUrl'>;
    onUnlock: (plan: 'standard' | 'premium') => void;
    compact?: boolean;
    kind?: 'video' | 'photo' | 'story';
}> = ({ video, onUnlock, compact, kind = 'video' }) => {
    const { language } = useLanguage();
    const en = language === 'en';
    const plan = planNeededFor(video);
    const premium = plan === 'premium';
    const subject = kind === 'photo'
        ? en ? 'see this photo' : 'voir cette photo'
        : kind === 'story'
            ? en ? 'see this story' : 'voir cette story'
            : en ? 'watch this video' : 'voir cette vidéo';

    return (
        <View style={[StyleSheet.absoluteFill, styles.clip]}>
            {video.coverUrl ? (
                <ImageBackground
                    source={{ uri: video.coverUrl }}
                    style={StyleSheet.absoluteFill}
                    imageStyle={styles.cover}
                    blurRadius={compact ? 12 : 18}
                />
            ) : (
                <LinearGradient colors={[C.mediaFrom, C.mediaTo]} style={StyleSheet.absoluteFill} />
            )}
            <LinearGradient
                colors={['rgba(8, 7, 5, 0.1)', 'rgba(8, 7, 5, 0.45)', 'rgba(8, 7, 5, 0.85)']}
                style={StyleSheet.absoluteFill}
            />
            <View {...fx('sheen')} pointerEvents="none" style={StyleSheet.absoluteFill} />
            <View style={[StyleSheet.absoluteFill, styles.center, { padding: compact ? 6 : 24 }]}>
                <View {...fx('breathe')} style={[styles.lockCircle, compact && styles.lockCircleCompact]}>
                    {premium
                        ? <MaterialCommunityIcons name="crown-outline" size={compact ? 16 : 26} color={C.mediaGold} />
                        : <Feather name="lock" size={compact ? 14 : 23} color={C.mediaGold} />}
                </View>
                {!compact && (
                    <>
                        <Text style={styles.lockTitle}>
                            {premium
                                ? kind === 'story' ? 'Story Premium' : en ? 'Premium post' : 'Publication Premium'
                                : en ? 'Members only' : 'Réservé aux membres'}
                        </Text>
                        <Text style={styles.lockText}>
                            {premium
                                ? en ? `Go Premium to ${subject}.` : `Passez en Premium pour ${subject}.`
                                : en ? `Subscribe to ${subject}.` : `Abonnez-vous pour ${subject}.`}
                        </Text>
                        <View style={styles.priceChip}>
                            <Text style={styles.priceText}>
                                {premium ? 'Premium' : 'Standard'} · {formatPlanPrice(PLANS[plan], language)} {en ? '/ month' : '/ mois'}
                            </Text>
                        </View>
                        <TouchableOpacity {...fx('press', 'sheen')} activeOpacity={0.88} onPress={() => onUnlock(plan)} accessibilityRole="button" style={styles.unlockButton}>
                            <Feather name="unlock" size={15} color={C.onGold} />
                            <Text style={styles.unlockText}>{en ? 'Unlock' : 'Débloquer'}</Text>
                        </TouchableOpacity>
                    </>
                )}
            </View>
        </View>
    );
};

const styles = StyleSheet.create({
    center: { alignItems: 'center', justifyContent: 'center' },
    clip: { overflow: 'hidden' },
    particle: { position: 'absolute' },
    heartShadow: {
        textShadowColor: 'rgba(0, 0, 0, 0.35)',
        textShadowRadius: 18,
        textShadowOffset: { width: 0, height: 4 },
    },
    cover: { resizeMode: 'cover' },
    lockCircle: {
        width: 62,
        height: 62,
        borderRadius: 31,
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 1,
        borderColor: C.mediaGold,
        backgroundColor: 'rgba(10, 9, 8, 0.55)',
        marginBottom: 16,
    },
    lockCircleCompact: { width: 30, height: 30, borderRadius: 15, marginBottom: 0 },
    lockTitle: { ...TYPE.title, color: '#ffffff', textAlign: 'center' },
    lockText: { ...TYPE.body, fontSize: 14, color: '#ece7de', textAlign: 'center', marginTop: 6 },
    priceChip: {
        marginTop: 14,
        marginBottom: 14,
        paddingHorizontal: 12,
        paddingVertical: 5,
        borderRadius: 999,
        borderWidth: 1,
        borderColor: 'rgba(255, 255, 255, 0.28)',
        backgroundColor: 'rgba(10, 9, 8, 0.5)',
    },
    priceText: { color: C.mediaGold, fontSize: 12, fontWeight: '600', letterSpacing: 0.3 },
    unlockButton: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        minWidth: 190,
        minHeight: 46,
        paddingHorizontal: 24,
        borderRadius: 999,
        backgroundColor: C.mediaGold,
    },
    unlockText: { color: C.onGold, fontSize: 15, fontWeight: '700', letterSpacing: 0.3 },
});
