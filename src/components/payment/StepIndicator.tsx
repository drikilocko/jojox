import React from 'react';
import { StyleSheet, TouchableOpacity, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { LocalizedText as Text } from '../../context/LanguageContext';

export type PaymentStep = 1 | 2 | 3;

interface StepIndicatorProps {
    current: PaymentStep;
    labels: [string, string, string];
    /** The last step succeeded: it gets a check too. */
    done: boolean;
    /** True while going back is not allowed (request in flight, account activated). */
    locked: boolean;
    /** Only called for steps before the current one. */
    onBack: (step: PaymentStep) => void;
}

export const StepIndicator: React.FC<StepIndicatorProps> = ({ current, labels, done, locked, onBack }) => (
    <View style={styles.row}>
        {labels.map((label, index) => {
            const step = (index + 1) as PaymentStep;
            const completed = step < current || (done && step === current);
            const active = step === current;
            const canGoBack = step < current && !locked;
            return (
                <TouchableOpacity
                    key={step}
                    style={styles.step}
                    onPress={() => onBack(step)}
                    disabled={!canGoBack}
                    activeOpacity={0.7}
                    accessibilityRole="button"
                    accessibilityLabel={`${step}. ${label}`}
                    accessibilityState={{ selected: active, disabled: !canGoBack }}
                >
                    {index > 0 && <View style={[styles.line, step <= current && styles.lineDone]} />}
                    <View style={[styles.circle, active && styles.circleActive, completed && styles.circleDone]}>
                        {completed
                            ? <Feather name="check" size={14} color="#111827" />
                            : <Text style={[styles.number, active && styles.numberActive]}>{step}</Text>}
                    </View>
                    <Text style={[styles.label, completed && styles.labelDone, active && styles.labelActive]} numberOfLines={1}>
                        {label}
                    </Text>
                </TouchableOpacity>
            );
        })}
    </View>
);

const styles = StyleSheet.create({
    row: {
        flexDirection: 'row',
        marginBottom: 18,
    },
    step: {
        flex: 1,
        alignItems: 'center',
        gap: 6,
        minHeight: 52,
    },
    // Joins the previous circle to this one (the circles sit in the middle of equal columns).
    line: {
        position: 'absolute',
        top: 14,
        left: '-50%',
        right: '50%',
        marginHorizontal: 20,
        height: 2,
        borderRadius: 1,
        backgroundColor: 'rgba(148, 163, 184, 0.25)',
    },
    lineDone: {
        backgroundColor: '#fbbf24',
    },
    circle: {
        width: 30,
        height: 30,
        borderRadius: 15,
        borderWidth: 1.5,
        borderColor: 'rgba(148, 163, 184, 0.4)',
        backgroundColor: '#0f172a',
        alignItems: 'center',
        justifyContent: 'center',
    },
    circleActive: {
        borderColor: '#fbbf24',
        backgroundColor: 'rgba(251, 191, 36, 0.18)',
    },
    circleDone: {
        borderColor: '#fbbf24',
        backgroundColor: '#fbbf24',
    },
    number: {
        color: '#94a3b8',
        fontSize: 13,
        fontWeight: '800',
    },
    numberActive: {
        color: '#fde68a',
    },
    label: {
        color: '#94a3b8',
        fontSize: 12,
        fontWeight: '600',
    },
    labelDone: {
        color: '#e2e8f0',
    },
    labelActive: {
        color: '#fde68a',
        fontWeight: '800',
    },
});
