// Date of birth as three lists (day / month / year): no free-text date to misread.
import React from 'react';
import { Platform, StyleSheet, TextInput, View } from 'react-native';
import { LocalizedText as Text, useLanguage } from '../../context/LanguageContext';
import { C } from '../../components/social/theme';

export interface Birthdate {
    day: string;
    month: string;
    year: string;
}

export const EMPTY_BIRTHDATE: Birthdate = { day: '', month: '', year: '' };

const range = (from: number, length: number, step = 1) => Array.from({ length }, (_, i) => from + i * step);

export const BirthdateField: React.FC<{ value: Birthdate; onChange: (value: Birthdate) => void }> = ({ value, onChange }) => {
    const { language } = useLanguage();
    const en = language === 'en';
    const months = range(0, 12).map((month) => new Date(2000, month, 15).toLocaleDateString(en ? 'en-US' : 'fr-FR', { month: 'long' }));
    const parts: { key: keyof Birthdate; label: string; flex: number; options: { value: string; label: string }[] }[] = [
        { key: 'day', label: en ? 'Day' : 'Jour', flex: 1, options: range(1, 31).map((n) => ({ value: String(n), label: String(n) })) },
        { key: 'month', label: en ? 'Month' : 'Mois', flex: 1.5, options: months.map((label, i) => ({ value: String(i + 1), label })) },
        { key: 'year', label: en ? 'Year' : 'Année', flex: 1.2, options: range(new Date().getFullYear(), 101, -1).map((n) => ({ value: String(n), label: String(n) })) },
    ];

    return (
        <View style={styles.block}>
            <Text style={styles.label}>{en ? 'Date of birth' : 'Date de naissance'}</Text>
            <View style={styles.row}>
                {parts.map((part) => (
                    <View key={part.key} style={[styles.box, { flex: part.flex }]}>
                        {Platform.OS === 'web' ? React.createElement(
                            'select',
                            {
                                value: value[part.key],
                                'aria-label': part.label,
                                onChange: (event: { target: { value: string } }) => onChange({ ...value, [part.key]: event.target.value }),
                                style: {
                                    width: '100%', minWidth: 0, height: 44, border: 0, outline: 'none', background: 'transparent',
                                    color: C.text, fontSize: 16, fontFamily: 'Montserrat_400Regular',
                                },
                            },
                            [{ value: '', label: part.label }, ...part.options].map((option) => React.createElement(
                                'option',
                                // The open list is drawn by the browser: give it the theme colors too.
                                { key: option.value, value: option.value, style: { background: C.card, color: C.text } },
                                option.label,
                            )),
                        ) : (
                            <TextInput
                                style={styles.input}
                                value={value[part.key]}
                                onChangeText={(text) => onChange({ ...value, [part.key]: text.replace(/\D/g, '') })}
                                keyboardType="number-pad"
                                maxLength={part.key === 'year' ? 4 : 2}
                                placeholder={part.label}
                                placeholderTextColor={C.faint}
                            />
                        )}
                    </View>
                ))}
            </View>
        </View>
    );
};

const styles = StyleSheet.create({
    block: { gap: 6 },
    label: { color: C.muted, fontSize: 13, fontWeight: '600' },
    row: { flexDirection: 'row', gap: 8 },
    box: {
        minWidth: 0, borderWidth: 1, borderColor: C.border, borderRadius: 12, backgroundColor: C.bg,
        paddingHorizontal: 6, overflow: 'hidden',
    },
    input: { height: 44, color: C.text, fontSize: 16 },
});
