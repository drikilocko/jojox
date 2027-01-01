import React, { useCallback, useEffect, useRef } from 'react';
import { Animated, Easing, ImageBackground, Platform, StyleSheet, TouchableOpacity, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Feather, MaterialCommunityIcons } from '@expo/vector-icons';
import { LocalizedText as Text, useLanguage } from '../../context/LanguageContext';
import { FeedVideo, planNeededFor } from '../../lib/social';
import { C } from './theme';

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
            <Animated.View style={{ opacity, transform: [{ scale }] }}>
                <MaterialCommunityIcons name="heart" size={size} color="#ffffff" style={styles.heartShadow} />
            </Animated.View>
        </View>
    );
};

/** Blurred cover + lock + the plan that unlocks it. */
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
        <View style={StyleSheet.absoluteFill}>
            {video.coverUrl ? (
                <ImageBackground
                    source={{ uri: video.coverUrl }}
                    style={StyleSheet.absoluteFill}
                    imageStyle={styles.cover}
                    blurRadius={compact ? 14 : 22}
                />
            ) : (
                <LinearGradient colors={[C.media3, '#0f172a']} style={StyleSheet.absoluteFill} />
            )}
            <LinearGradient
                colors={['rgba(7, 9, 15, 0.25)', 'rgba(7, 9, 15, 0.55)', 'rgba(7, 9, 15, 0.8)']}
                style={StyleSheet.absoluteFill}
            />
            <View style={[StyleSheet.absoluteFill, styles.center, { padding: compact ? 6 : 24 }]}>
                <View style={[styles.lockCircle, compact && styles.lockCircleCompact, premium && styles.lockCirclePremium]}>
                    {premium
                        ? <MaterialCommunityIcons name="crown-outline" size={compact ? 16 : 26} color={C.mediaGold} />
                        : <Feather name="lock" size={compact ? 14 : 24} color="#ffffff" />}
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
                        <TouchableOpacity activeOpacity={0.88} onPress={() => onUnlock(plan)} accessibilityRole="button">
                            <LinearGradient
                                colors={premium ? [C.goldDeep, C.goldEnd] : [C.accent, C.accentDeep]}
                                start={{ x: 0, y: 0 }}
                                end={{ x: 1, y: 1 }}
                                style={styles.unlockButton}
                            >
                                <Feather name="unlock" size={15} color={premium ? C.onGold : '#ffffff'} />
                                <Text style={[styles.unlockText, premium && { color: C.onGold }]}>
                                    {premium
                                        ? en ? 'Unlock with Premium' : 'Débloquer avec Premium'
                                        : en ? 'Unlock with Standard' : 'Débloquer avec Standard'}
                                </Text>
                            </LinearGradient>
                        </TouchableOpacity>
                    </>
                )}
            </View>
        </View>
    );
};

const styles = StyleSheet.create({
    center: {
        alignItems: 'center',
        justifyContent: 'center',
    },
    heartShadow: {
        textShadowColor: 'rgba(0, 0, 0, 0.35)',
        textShadowRadius: 18,
        textShadowOffset: { width: 0, height: 4 },
    },
    cover: {
        resizeMode: 'cover',
    },
    lockCircle: {
        width: 58,
        height: 58,
        borderRadius: 29,
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 1.5,
        borderColor: 'rgba(255, 255, 255, 0.6)',
        backgroundColor: 'rgba(15, 23, 42, 0.45)',
        marginBottom: 12,
    },
    lockCircleCompact: {
        width: 30,
        height: 30,
        borderRadius: 15,
        borderWidth: 1,
        marginBottom: 0,
    },
    lockCirclePremium: {
        borderColor: 'rgba(253, 230, 138, 0.8)',
    },
    lockTitle: {
        color: '#ffffff',
        fontSize: 18,
        fontWeight: '800',
        textAlign: 'center',
    },
    lockText: {
        color: '#e2e8f0',
        fontSize: 14,
        fontWeight: '500',
        textAlign: 'center',
        marginTop: 6,
        marginBottom: 16,
    },
    unlockButton: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        paddingHorizontal: 18,
        paddingVertical: 12,
        borderRadius: 999,
    },
    unlockText: {
        color: '#ffffff',
        fontSize: 14,
        fontWeight: '800',
    },
});
