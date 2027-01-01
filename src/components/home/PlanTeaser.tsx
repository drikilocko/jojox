import React from 'react';
import { View, TouchableOpacity, StyleSheet } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Feather, MaterialCommunityIcons } from '@expo/vector-icons';
import { LocalizedText as Text, useLanguage } from '../../context/LanguageContext';
import { C, A } from '../social/theme';
import { fx } from '../social/motion';
import { TYPE } from '../social/type';

interface PlanTeaserProps {
    onSelect: (plan: 'standard' | 'premium' | 'custom') => void;
    isWide: boolean;
}

interface PlanInfo {
    key: 'standard' | 'premium' | 'custom';
    name: string;
    price: string;
    period: string;
    features: string[];
    highlighted: boolean;
}

/**
 * Compact preview of the three plans offered on the payment page.
 * Every card leads to the payment page, where the plan is actually chosen.
 */
export const PlanTeaser: React.FC<PlanTeaserProps> = ({ onSelect, isWide }) => {
    const { language } = useLanguage();
    const en = language === 'en';

    const plans: PlanInfo[] = [
        {
            key: 'standard',
            name: 'Standard',
            price: en ? '$50' : '30 500 FCFA',
            period: en ? '/ month' : '/ mois',
            features: en
                ? ['The full VIP library', 'Private messages with Jojo', '30-day access']
                : ['Toute la bibliothèque VIP', 'Messages privés avec Jojo', 'Accès 30 jours'],
            highlighted: false,
        },
        {
            key: 'premium',
            name: 'Premium',
            price: en ? '$82' : '50 000 FCFA',
            period: en ? '/ month' : '/ mois',
            features: en
                ? ['Everything in Standard', 'Unlocks Premium videos']
                : ['Tout le Standard', 'Débloque les vidéos Premium'],
            highlighted: true,
        },
        {
            key: 'custom',
            name: en ? 'Custom' : 'Sur mesure',
            price: en ? 'On request' : 'Sur demande',
            period: '',
            features: en
                ? ['Personal services', 'Tailored to your request']
                : ['Services personnels', 'Adapté à votre demande'],
            highlighted: false,
        },
    ];

    return (
        <View style={styles.section}>
            <Text style={styles.eyebrow}>{en ? 'PLANS' : 'FORMULES'}</Text>
            <Text style={[styles.title, isWide && styles.titleWide]}>
                {en ? 'Choose how far you want to go' : 'Choisissez jusqu’où vous voulez aller'}
            </Text>

            <View style={[styles.grid, isWide && styles.gridWide]}>
                {plans.map((plan) => (
                    <TouchableOpacity
                        key={plan.key}
                        {...fx('press')}
                        activeOpacity={0.9}
                        onPress={() => onSelect(plan.key)}
                        accessibilityRole="button"
                        accessibilityLabel={`${plan.name} ${plan.price} ${plan.period}`.trim()}
                        style={[styles.cardTouch, isWide && styles.cardTouchWide]}
                    >
                        <LinearGradient
                            colors={plan.highlighted
                                ? [A('accent', 18), A('panel', 95)]
                                : [A('panel', 95), A('panel', 95)]}
                            start={{ x: 0, y: 0 }}
                            end={{ x: 1, y: 1 }}
                            style={[styles.card, plan.highlighted && styles.cardHighlighted]}
                        >
                            <View style={styles.cardHeader}>
                                <View style={[styles.planIcon, plan.highlighted && styles.planIconHighlighted]}>
                                    {plan.key === 'premium' ? (
                                        <MaterialCommunityIcons name="crown-outline" size={18} color={C.onAccent} />
                                    ) : (
                                        <Feather
                                            name={plan.key === 'standard' ? 'film' : 'user-check'}
                                            size={16}
                                            color={C.lilac}
                                        />
                                    )}
                                </View>
                                <Text style={styles.planName}>{plan.name}</Text>
                                {plan.highlighted && (
                                    <View style={styles.recommendedBadge}>
                                        <Text style={styles.recommendedText}>{en ? 'Recommended' : 'Recommandé'}</Text>
                                    </View>
                                )}
                            </View>

                            <View style={styles.priceRow}>
                                <Text style={[styles.price, plan.key === 'custom' && styles.priceCustom]}>{plan.price}</Text>
                                {plan.period ? <Text style={styles.period}> {plan.period}</Text> : null}
                            </View>

                            {plan.features.map((feature) => (
                                <View key={feature} style={styles.featureRow}>
                                    <Feather name="check" size={13} color={C.gold} />
                                    <Text style={styles.featureText}>{feature}</Text>
                                </View>
                            ))}

                            <View style={styles.cardFooter}>
                                <Text style={[styles.cardCta, plan.highlighted && styles.cardCtaHighlighted]}>
                                    {plan.key === 'custom'
                                        ? (en ? 'Make a request' : 'Faire une demande')
                                        : (en ? 'Choose this plan' : 'Choisir cette formule')}
                                </Text>
                                <Feather name="arrow-right" size={14} color={plan.highlighted ? C.strong : C.violet} />
                            </View>
                        </LinearGradient>
                    </TouchableOpacity>
                ))}
            </View>
        </View>
    );
};

const styles = StyleSheet.create({
    section: {
        width: '100%',
    },
    eyebrow: {
        ...TYPE.eyebrow,
        color: C.gold,
        marginBottom: 8,
    },
    title: {
        ...TYPE.display,
        color: C.strong,
        marginBottom: 18,
    },
    titleWide: {
        fontSize: 36,
        lineHeight: 44,
    },
    grid: {
        gap: 12,
    },
    gridWide: {
        flexDirection: 'row',
        alignItems: 'stretch',
        gap: 16,
    },
    cardTouch: {
        width: '100%',
    },
    cardTouchWide: {
        flex: 1,
        width: undefined,
    },
    card: {
        flex: 1,
        borderRadius: 18,
        borderWidth: 1,
        borderColor: A('line', 18),
        padding: 16,
    },
    cardHighlighted: {
        borderColor: C.gold,
    },
    cardHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
    },
    planIcon: {
        width: 32,
        height: 32,
        borderRadius: 10,
        backgroundColor: A('accent', 15),
        alignItems: 'center',
        justifyContent: 'center',
    },
    planIconHighlighted: {
        backgroundColor: C.accent,
    },
    planName: {
        ...TYPE.heading,
        color: C.strong,
        flexShrink: 1,
    },
    recommendedBadge: {
        marginLeft: 'auto',
        borderColor: A('gold', 60),
        borderWidth: 1,
        borderRadius: 999,
        paddingHorizontal: 9,
        paddingVertical: 3,
    },
    recommendedText: {
        color: C.gold,
        fontSize: 10,
        fontWeight: '600',
        letterSpacing: 0.8,
    },
    priceRow: {
        flexDirection: 'row',
        alignItems: 'flex-end',
        flexWrap: 'wrap',
        marginTop: 14,
        marginBottom: 10,
    },
    price: {
        ...TYPE.display,
        fontSize: 27,
        lineHeight: 34,
        color: C.strong,
    },
    priceCustom: {
        fontSize: 22,
    },
    period: {
        color: C.muted,
        fontSize: 13,
        fontWeight: '600',
        marginBottom: 3,
    },
    featureRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        marginTop: 5,
    },
    featureText: {
        color: C.slate,
        fontSize: 13,
        fontWeight: '500',
        flexShrink: 1,
    },
    cardFooter: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        marginTop: 'auto',
        paddingTop: 14,
    },
    cardCta: {
        color: C.violet,
        fontSize: 13,
        fontWeight: '700',
    },
    cardCtaHighlighted: {
        color: C.strong,
    },
});
