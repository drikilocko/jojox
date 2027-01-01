import React from 'react';
import { StyleSheet, TouchableOpacity, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { LocalizedText as Text } from '../../context/LanguageContext';
import { C, A } from '../social/theme';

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
        backgroundColor: A('line', 25),
    },
    lineDone: {
        backgroundColor: C.amber,
    },
    circle: {
        width: 30,
        height: 30,
        borderRadius: 15,
        borderWidth: 1.5,
        borderColor: A('line', 40),
        backgroundColor: C.panel,
        alignItems: 'center',
        justifyContent: 'center',
    },
    circleActive: {
        borderColor: C.amber,
        backgroundColor: A('amber', 18),
    },
    circleDone: {
        borderColor: C.amber,
        backgroundColor: C.amber,
    },
    number: {
        color: C.muted,
        fontSize: 13,
        fontWeight: '800',
    },
    numberActive: {
        color: C.gold,
    },
    label: {
        color: C.muted,
        fontSize: 12,
        fontWeight: '600',
    },
    labelDone: {
        color: C.soft,
    },
    labelActive: {
        color: C.gold,
        fontWeight: '800',
    },
});
