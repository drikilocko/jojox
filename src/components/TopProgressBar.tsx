import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet } from 'react-native';
import { C } from './social/theme';

interface TopProgressBarProps {
    /** While true the bar creeps toward 90 %; when it turns false it fills to 100 % and fades out. */
    active: boolean;
    color?: string;
    height?: number;
}

export const TopProgressBar: React.FC<TopProgressBarProps> = ({ active, color = C.violet, height = 2 }) => {
    const progress = useRef(new Animated.Value(0)).current;
    const opacity = useRef(new Animated.Value(0)).current;
    const [visible, setVisible] = useState(false);

    useEffect(() => {
        if (active) {
            setVisible(true);
            progress.stopAnimation();
            opacity.stopAnimation();
            progress.setValue(0);
            opacity.setValue(1);
            // Fast start, then slows down: it never reaches 100 % on its own.
            Animated.sequence([
                Animated.timing(progress, { toValue: 0.3, duration: 400, easing: Easing.out(Easing.quad), useNativeDriver: false }),
                Animated.timing(progress, { toValue: 0.9, duration: 20000, easing: Easing.out(Easing.cubic), useNativeDriver: false }),
            ]).start();
            return;
        }

        if (!visible) return;
        progress.stopAnimation();
        Animated.sequence([
            Animated.timing(progress, { toValue: 1, duration: 200, easing: Easing.out(Easing.quad), useNativeDriver: false }),
            Animated.timing(opacity, { toValue: 0, duration: 300, delay: 150, useNativeDriver: false }),
        ]).start(({ finished }) => {
            if (finished) setVisible(false);
        });
    }, [active]);

    if (!visible) return null;

    return (
        <Animated.View
            pointerEvents="none"
            accessibilityRole="progressbar"
            style={[
                styles.bar,
                {
                    height,
                    backgroundColor: color,
                    opacity,
                    width: progress.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }),
                    shadowColor: color,
                },
            ]}
        />
    );
};

const styles = StyleSheet.create({
    bar: {
        position: 'absolute',
        top: 0,
        left: 0,
        zIndex: 1000,
        shadowOpacity: 0.8,
        shadowRadius: 4,
        shadowOffset: { width: 0, height: 0 },
    },
});
