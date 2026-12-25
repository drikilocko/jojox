import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { supabase } from '../lib/supabase';

interface RecentPayment {
    orderId: string;
    paidAt: string;
    expiresAt: string | null;
    active: boolean;
}

interface VipStats {
    priceXof: number;
    activeSubscribers: number;
    activePaid: number;
    activeCodes: number;
    paidTotal: number;
    paidThisMonth: number;
    paidLast7Days: number;
    revenueTotalXof: number;
    revenueThisMonthXof: number;
    codesUnused: number;
    codesUsed: number;
    recentPayments: RecentPayment[];
}

interface AdminDashboardProps {
    language: 'fr' | 'en';
}

const formatXof = (amount: number, language: 'fr' | 'en') =>
    `${new Intl.NumberFormat(language === 'en' ? 'en-US' : 'fr-FR').format(amount)} FCFA`;

const formatDate = (value: string | null, language: 'fr' | 'en') =>
    value
        ? new Date(value).toLocaleDateString(language === 'en' ? 'en-GB' : 'fr-FR', {
            day: '2-digit',
            month: 'short',
            hour: '2-digit',
            minute: '2-digit',
        })
        : '—';

export const AdminDashboard: React.FC<AdminDashboardProps> = ({ language }) => {
    const t = (fr: string, en: string) => (language === 'en' ? en : fr);
    const [stats, setStats] = useState<VipStats | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    const load = useCallback(async () => {
        setLoading(true);
        setError(null);
        const { data, error: rpcError } = await supabase.rpc('vip_admin_stats');
        if (rpcError) {
            setError(rpcError.code === 'PGRST202'
                ? t('Le tableau de bord n’est pas encore installé : exécute supabase/admin-dashboard.sql.', 'The dashboard is not installed yet: run supabase/admin-dashboard.sql.')
                : rpcError.message);
        } else {
            setStats(data as VipStats);
        }
        setLoading(false);
    }, [language]);

    useEffect(() => {
        void load();
    }, [load]);

    const tiles = stats ? [
        {
            icon: 'users' as const,
            label: t('Abonnés actifs', 'Active subscribers'),
            value: String(stats.activeSubscribers),
            detail: t(`${stats.activePaid} payés · ${stats.activeCodes} par code`, `${stats.activePaid} paid · ${stats.activeCodes} by code`),
        },
        {
            icon: 'trending-up' as const,
            label: t('Reçu ce mois-ci', 'Received this month'),
            value: formatXof(stats.revenueThisMonthXof, language),
            detail: t(`${stats.paidThisMonth} paiement(s)`, `${stats.paidThisMonth} payment(s)`),
        },
        {
            icon: 'dollar-sign' as const,
            label: t('Reçu au total', 'Received in total'),
            value: formatXof(stats.revenueTotalXof, language),
            detail: t(`${stats.paidTotal} abonnement(s) payé(s)`, `${stats.paidTotal} paid subscription(s)`),
        },
        {
            icon: 'calendar' as const,
            label: t('7 derniers jours', 'Last 7 days'),
            value: String(stats.paidLast7Days),
            detail: t('nouveaux abonnés payants', 'new paying subscribers'),
        },
    ] : [];

    return (
        <View style={styles.section}>
            <View style={styles.titleRow}>
                <View>
                    <Text style={styles.title}>{t('Tableau de bord', 'Dashboard')}</Text>
                    <Text style={styles.muted}>
                        {stats
                            ? t(`Montants bruts, avant les frais du service de paiement (${formatXof(stats.priceXof, language)} par pass).`,
                                `Gross amounts, before payment provider fees (${formatXof(stats.priceXof, language)} per pass).`)
                            : t('Abonnés et paiements reçus.', 'Subscribers and payments received.')}
                    </Text>
                </View>
                <TouchableOpacity style={styles.refresh} onPress={load} disabled={loading} accessibilityLabel={t('Actualiser', 'Refresh')}>
                    {loading ? <ActivityIndicator size="small" color="#a78bfa" /> : <Feather name="refresh-cw" size={16} color="#a78bfa" />}
                </TouchableOpacity>
            </View>

            {error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}

            {stats && (
                <>
                    <View style={styles.tiles}>
                        {tiles.map((tile) => (
                            <View key={tile.label} style={styles.tile}>
                                <View style={styles.tileHead}>
                                    <Feather name={tile.icon} size={14} color="#a78bfa" />
                                    <Text style={styles.tileLabel}>{tile.label}</Text>
                                </View>
                                <Text style={styles.tileValue}>{tile.value}</Text>
                                <Text style={styles.tileDetail}>{tile.detail}</Text>
                            </View>
                        ))}
                    </View>

                    <Text style={styles.muted}>
                        {t(`Codes manuels : ${stats.codesUsed} utilisé(s), ${stats.codesUnused} disponible(s).`,
                            `Manual codes: ${stats.codesUsed} used, ${stats.codesUnused} available.`)}
                    </Text>

                    <View style={styles.table}>
                        <Text style={styles.tableTitle}>{t('Derniers paiements', 'Latest payments')}</Text>
                        {stats.recentPayments.length === 0 ? (
                            <Text style={styles.muted}>{t('Aucun paiement pour l’instant.', 'No payments yet.')}</Text>
                        ) : stats.recentPayments.map((payment) => (
                            <View key={payment.orderId} style={styles.row}>
                                <Text style={[styles.cell, styles.cellMain]}>{formatDate(payment.paidAt, language)}</Text>
                                <Text style={styles.cell}>{formatXof(stats.priceXof, language)}</Text>
                                <Text style={styles.cell}>
                                    {t('expire', 'expires')} {formatDate(payment.expiresAt, language)}
                                </Text>
                                <View style={[styles.badge, payment.active ? styles.badgeActive : styles.badgeExpired]}>
                                    <Text style={[styles.badgeText, payment.active ? styles.badgeTextActive : styles.badgeTextExpired]}>
                                        {payment.active ? t('Actif', 'Active') : t('Expiré', 'Expired')}
                                    </Text>
                                </View>
                            </View>
                        ))}
                    </View>
                </>
            )}
        </View>
    );
};

const styles = StyleSheet.create({
    section: {
        gap: 14,
        padding: 18,
        borderRadius: 16,
        borderWidth: 1,
        borderColor: 'rgba(148, 163, 184, 0.16)',
        backgroundColor: 'rgba(15, 23, 42, 0.6)',
    },
    titleRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'flex-start',
        gap: 12,
    },
    title: {
        color: '#ffffff',
        fontSize: 18,
        fontWeight: '700',
    },
    muted: {
        color: '#94a3b8',
        fontSize: 13,
        lineHeight: 20,
    },
    refresh: {
        width: 36,
        height: 36,
        borderRadius: 18,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: 'rgba(167, 139, 250, 0.12)',
    },
    error: {
        color: '#fca5a5',
        fontSize: 13,
    },
    tiles: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 12,
    },
    tile: {
        flexGrow: 1,
        flexBasis: 200,
        gap: 6,
        padding: 14,
        borderRadius: 12,
        backgroundColor: 'rgba(7, 9, 15, 0.7)',
        borderWidth: 1,
        borderColor: 'rgba(148, 163, 184, 0.12)',
    },
    tileHead: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
    },
    tileLabel: {
        color: '#cbd5e1',
        fontSize: 12,
        fontWeight: '600',
        textTransform: 'uppercase',
        letterSpacing: 0.5,
    },
    tileValue: {
        color: '#ffffff',
        fontSize: 24,
        fontWeight: '800',
        fontVariant: ['tabular-nums'],
    },
    tileDetail: {
        color: '#94a3b8',
        fontSize: 12,
    },
    table: {
        gap: 8,
    },
    tableTitle: {
        color: '#ffffff',
        fontSize: 15,
        fontWeight: '700',
    },
    row: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignItems: 'center',
        gap: 12,
        paddingVertical: 10,
        borderTopWidth: 1,
        borderTopColor: 'rgba(148, 163, 184, 0.1)',
    },
    cell: {
        color: '#cbd5e1',
        fontSize: 13,
        fontVariant: ['tabular-nums'],
    },
    cellMain: {
        color: '#ffffff',
        fontWeight: '600',
        minWidth: 120,
    },
    badge: {
        marginLeft: 'auto',
        paddingHorizontal: 10,
        paddingVertical: 3,
        borderRadius: 999,
    },
    badgeActive: {
        backgroundColor: 'rgba(16, 185, 129, 0.15)',
    },
    badgeExpired: {
        backgroundColor: 'rgba(148, 163, 184, 0.12)',
    },
    badgeText: {
        fontSize: 12,
        fontWeight: '700',
    },
    badgeTextActive: {
        color: '#34d399',
    },
    badgeTextExpired: {
        color: '#94a3b8',
    },
});
