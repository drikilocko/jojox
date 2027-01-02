import React, { useCallback, useMemo, useRef, useState } from 'react';
import { Modal, PanResponder, StyleSheet, TouchableOpacity, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { LocalizedText as Text, useLanguage } from '../../context/LanguageContext';
import { C, A } from '../social/theme';
import { formatPlanPrice, MAX_PLAN_MONTHS, MIN_PLAN_MONTHS, PaidPlanId, PLANS } from '../../lib/plans';

interface PlanDurationModalProps {
    visible: boolean;
    plan: PaidPlanId | null;
    months: number;
    onChangeMonths: (months: number) => void;
    onCancel: () => void;
    onConfirm: () => void;
}

export const PlanDurationModal: React.FC<PlanDurationModalProps> = ({
    visible,
    plan,
    months,
    onChangeMonths,
    onCancel,
    onConfirm,
}) => {
    const { language } = useLanguage();
    const en = language === 'en';
    const sliderRef = useRef<View>(null);
    const [sliderBounds, setSliderBounds] = useState({ left: 0, width: 0 });

    const setValueFromPosition = useCallback((pageX: number) => {
        if (sliderBounds.width <= 0) return;
        const position = Math.max(0, Math.min(1, (pageX - sliderBounds.left) / sliderBounds.width));
        onChangeMonths(MIN_PLAN_MONTHS + Math.round(position * (MAX_PLAN_MONTHS - MIN_PLAN_MONTHS)));
    }, [onChangeMonths, sliderBounds]);

    const panResponder = useMemo(() => PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderGrant: (_event, gesture) => setValueFromPosition(gesture.moveX),
        onPanResponderMove: (_event, gesture) => setValueFromPosition(gesture.moveX),
    }), [setValueFromPosition]);

    if (!plan) return null;

    const planInfo = PLANS[plan];
    const progress = ((months - MIN_PLAN_MONTHS) / (MAX_PLAN_MONTHS - MIN_PLAN_MONTHS)) * 100;

    const measureSlider = () => {
        sliderRef.current?.measureInWindow((left, _top, width) => setSliderBounds({ left, width }));
    };

    return (
        <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
            <View style={styles.overlay}>
                <TouchableOpacity
                    style={StyleSheet.absoluteFill}
                    onPress={onCancel}
                    activeOpacity={1}
                    accessibilityLabel={en ? 'Close duration selection' : 'Fermer le choix de durée'}
                />
                <View style={styles.card}>
                    <View style={styles.header}>
                        <View style={styles.heading}>
                            <Text style={styles.title}>{en ? 'Choose your subscription duration' : 'Choisissez la durée de votre abonnement'}</Text>
                            <Text style={styles.subtitle}>{planInfo.name[language]}</Text>
                        </View>
                        <TouchableOpacity
                            style={styles.closeButton}
                            onPress={onCancel}
                            accessibilityRole="button"
                            accessibilityLabel={en ? 'Close' : 'Fermer'}
                        >
                            <Feather name="x" size={18} color={C.slate} />
                        </TouchableOpacity>
                    </View>

                    <Text style={styles.monthlyPrice}>
                        {formatPlanPrice(planInfo, language)} {en ? '/ month' : '/ mois'}
                    </Text>

                    <View style={styles.monthCountRow}>
                        <TouchableOpacity
                            style={styles.stepButton}
                            onPress={() => onChangeMonths(Math.max(MIN_PLAN_MONTHS, months - 1))}
                            disabled={months <= MIN_PLAN_MONTHS}
                            accessibilityRole="button"
                            accessibilityLabel={en ? 'One month less' : 'Un mois de moins'}
                        >
                            <Feather name="minus" size={17} color={months <= MIN_PLAN_MONTHS ? C.muted : C.strong} />
                        </TouchableOpacity>
                        <View style={styles.monthCount}>
                            <Text style={styles.monthCountValue}>{months}</Text>
                            <Text style={styles.monthCountLabel}>{en ? (months === 1 ? 'month' : 'months') : (months === 1 ? 'mois' : 'mois')}</Text>
                        </View>
                        <TouchableOpacity
                            style={styles.stepButton}
                            onPress={() => onChangeMonths(Math.min(MAX_PLAN_MONTHS, months + 1))}
                            disabled={months >= MAX_PLAN_MONTHS}
                            accessibilityRole="button"
                            accessibilityLabel={en ? 'One month more' : 'Un mois de plus'}
                        >
                            <Feather name="plus" size={17} color={months >= MAX_PLAN_MONTHS ? C.muted : C.strong} />
                        </TouchableOpacity>
                    </View>

                    <View style={styles.sliderRow}>
                        <Text style={styles.sliderBound}>{MIN_PLAN_MONTHS}</Text>
                        <View
                            ref={sliderRef}
                            onLayout={measureSlider}
                            style={styles.sliderTouchArea}
                            {...panResponder.panHandlers}
                            accessibilityRole="adjustable"
                            accessibilityLabel={en ? 'Subscription duration in months' : 'Durée de l’abonnement en mois'}
                            accessibilityValue={{ min: MIN_PLAN_MONTHS, max: MAX_PLAN_MONTHS, now: months }}
                        >
                            <View style={styles.sliderTrack} />
                            <View style={[styles.sliderFill, { width: `${progress}%` }]} />
                            <View style={[styles.sliderThumbPosition, { left: `${progress}%` }]}>
                                <View style={styles.sliderThumb} />
                            </View>
                        </View>
                        <Text style={styles.sliderBound}>{MAX_PLAN_MONTHS}</Text>
                    </View>

                    <Text style={styles.rangeLabel}>
                        {en ? 'Drag the control to choose from 1 to 100 months' : 'Faites glisser le curseur de 1 à 100 mois'}
                    </Text>

                    <View style={styles.totalBox}>
                        <Text style={styles.totalLabel}>{en ? 'Total to pay' : 'Total à payer'}</Text>
                        <Text style={styles.totalPrice}>{formatPlanPrice(planInfo, language, months)}</Text>
                        <Text style={styles.totalCaption}>
                            {en
                                ? `One payment for ${months} ${months === 1 ? 'month' : 'months'} • no extra fee from us`
                                : `Paiement unique pour ${months} mois • aucun frais ajouté par notre site`}
                        </Text>
                    </View>

                    <View style={styles.actions}>
                        <TouchableOpacity style={styles.cancelButton} onPress={onCancel} accessibilityRole="button">
                            <Text style={styles.cancelText}>{en ? 'Cancel' : 'Annuler'}</Text>
                        </TouchableOpacity>
                        <TouchableOpacity style={styles.confirmButton} onPress={onConfirm} accessibilityRole="button">
                            <Feather name="arrow-right" size={16} color={C.onAccent} />
                            <Text style={styles.confirmText}>{en ? 'Continue to payment' : 'Continuer vers le paiement'}</Text>
                        </TouchableOpacity>
                    </View>
                </View>
            </View>
        </Modal>
    );
};

const styles = StyleSheet.create({
    overlay: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        padding: 18,
        backgroundColor: 'rgba(8, 7, 14, 0.78)',
    },
    card: {
        width: '100%',
        maxWidth: 440,
        borderRadius: 22,
        padding: 22,
        backgroundColor: C.panel,
        borderWidth: 1,
        borderColor: A('line', 35),
    },
    header: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: 12,
    },
    heading: {
        flex: 1,
        gap: 5,
    },
    title: {
        color: C.strong,
        fontSize: 18,
        lineHeight: 24,
        fontWeight: '800',
    },
    subtitle: {
        color: C.lilac,
        fontSize: 13,
        fontWeight: '700',
    },
    closeButton: {
        width: 32,
        height: 32,
        borderRadius: 16,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: A('line', 12),
    },
    monthlyPrice: {
        color: C.muted,
        fontSize: 13,
        fontWeight: '600',
        marginTop: 18,
        textAlign: 'center',
    },
    monthCountRow: {
        flexDirection: 'row',
        justifyContent: 'center',
        alignItems: 'center',
        gap: 20,
        marginTop: 14,
    },
    stepButton: {
        width: 38,
        height: 38,
        borderRadius: 19,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: A('line', 14),
    },
    monthCount: {
        minWidth: 96,
        alignItems: 'center',
    },
    monthCountValue: {
        color: C.strong,
        fontSize: 30,
        lineHeight: 36,
        fontWeight: '800',
    },
    monthCountLabel: {
        color: C.muted,
        fontSize: 12,
        fontWeight: '600',
    },
    sliderRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        marginTop: 20,
    },
    sliderBound: {
        width: 26,
        color: C.muted,
        fontSize: 12,
        fontWeight: '700',
        textAlign: 'center',
    },
    sliderTouchArea: {
        flex: 1,
        height: 42,
        justifyContent: 'center',
    },
    sliderTrack: {
        height: 5,
        borderRadius: 3,
        backgroundColor: A('line', 30),
    },
    sliderFill: {
        position: 'absolute',
        left: 0,
        height: 5,
        borderRadius: 3,
        backgroundColor: C.violet,
    },
    sliderThumbPosition: {
        position: 'absolute',
        width: 24,
        height: 24,
        marginLeft: -12,
        alignItems: 'center',
        justifyContent: 'center',
    },
    sliderThumb: {
        width: 20,
        height: 20,
        borderRadius: 10,
        borderWidth: 3,
        borderColor: C.strong,
        backgroundColor: C.violet,
    },
    rangeLabel: {
        marginTop: 2,
        color: C.muted,
        fontSize: 11,
        textAlign: 'center',
    },
    totalBox: {
        alignItems: 'center',
        gap: 4,
        marginTop: 20,
        padding: 14,
        borderRadius: 14,
        backgroundColor: A('accent', 12),
        borderWidth: 1,
        borderColor: A('accent', 24),
    },
    totalLabel: {
        color: C.muted,
        fontSize: 12,
        fontWeight: '600',
    },
    totalPrice: {
        color: C.strong,
        fontSize: 25,
        fontWeight: '800',
    },
    totalCaption: {
        color: C.muted,
        fontSize: 11,
        textAlign: 'center',
    },
    actions: {
        flexDirection: 'row',
        gap: 10,
        marginTop: 18,
    },
    cancelButton: {
        minHeight: 46,
        justifyContent: 'center',
        paddingHorizontal: 16,
        borderRadius: 12,
        backgroundColor: A('line', 12),
    },
    cancelText: {
        color: C.slate,
        fontSize: 13,
        fontWeight: '700',
    },
    confirmButton: {
        flex: 1,
        minHeight: 46,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        paddingHorizontal: 12,
        borderRadius: 12,
        backgroundColor: C.accent,
    },
    confirmText: {
        color: C.onAccent,
        fontSize: 13,
        fontWeight: '800',
    },
});
