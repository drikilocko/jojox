// Theme swatches: a small preview card per preset, plus the "Personnalisé" editor.
// Used by the first-visit flow and by the settings.
import React from 'react';
import { StyleSheet, TouchableOpacity, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { LocalizedText as Text, useLanguage } from '../../context/LanguageContext';
import { useTheme } from '../../context/ThemeContext';
import { ACCENT_SWATCHES, customTokens, PRESETS, ThemeGroup, ThemeMode, Tokens } from './palettes';
import { C } from './theme';

const ThemeCard: React.FC<{ tokens: Tokens; name: string; selected: boolean; onPress: () => void }> = ({ tokens, name, selected, onPress }) => (
    <TouchableOpacity
        style={[styles.card, selected && styles.cardSelected]}
        onPress={onPress}
        activeOpacity={0.85}
        accessibilityRole="radio"
        accessibilityState={{ selected }}
        accessibilityLabel={name}
    >
        <View style={[styles.preview, { backgroundColor: tokens.bg }]}>
            <View style={styles.row}>
                {[0, 1, 2].map((i) => (
                    <View key={i} style={[styles.story, { borderColor: i === 0 ? tokens.ring1 : tokens.ring3, backgroundColor: tokens.raised }]} />
                ))}
            </View>
            <View style={[styles.post, { backgroundColor: tokens.card }]}>
                <View style={[styles.line, { width: '70%', backgroundColor: tokens.text }]} />
                <View style={[styles.line, { width: '45%', backgroundColor: tokens.muted }]} />
                <View style={styles.row}>
                    <View style={[styles.button, { backgroundColor: tokens.accent }]} />
                    <View style={[styles.button, styles.buttonSmall, { backgroundColor: tokens.accentDeep }]} />
                    <View style={[styles.dot, { backgroundColor: tokens.goldDeep }]} />
                </View>
            </View>
        </View>
        <View style={styles.nameRow}>
            <Text style={styles.name} numberOfLines={1}>{name}</Text>
            {selected && <Feather name="check-circle" size={15} color={C.violet} />}
        </View>
    </TouchableOpacity>
);

export const ThemeGrid: React.FC<{ groups: ThemeGroup[] }> = ({ groups }) => {
    const { language } = useLanguage();
    const { choice, setTheme } = useTheme();
    return (
        <View style={styles.grid}>
            {PRESETS.filter((preset) => groups.includes(preset.group)).map((preset) => (
                <ThemeCard
                    key={preset.id}
                    tokens={preset.tokens}
                    name={preset.name[language]}
                    selected={choice.id === preset.id}
                    onPress={() => setTheme(preset.id)}
                />
            ))}
        </View>
    );
};

export const CustomTheme: React.FC = () => {
    const { language } = useLanguage();
    const en = language === 'en';
    const { choice, setCustom } = useTheme();
    const selected = choice.id === 'custom';
    const modes: { mode: ThemeMode; label: string; icon: React.ComponentProps<typeof Feather>['name'] }[] = [
        { mode: 'dark', label: en ? 'Dark' : 'Sombre', icon: 'moon' },
        { mode: 'light', label: en ? 'Light' : 'Clair', icon: 'sun' },
    ];
    return (
        <View style={styles.custom}>
            <View style={styles.grid}>
                <ThemeCard
                    tokens={customTokens(choice.accent, choice.mode)}
                    name={en ? 'Custom' : 'Personnalisé'}
                    selected={selected}
                    onPress={() => setCustom(choice.accent, choice.mode)}
                />
            </View>
            <View style={styles.swatches}>
                {ACCENT_SWATCHES.map((color, index) => (
                    <TouchableOpacity
                        key={color}
                        style={[styles.swatch, { backgroundColor: color }, selected && choice.accent === color && styles.swatchSelected]}
                        onPress={() => setCustom(color, choice.mode)}
                        accessibilityLabel={`${en ? 'Color' : 'Couleur'} ${index + 1}`}
                    >
                        {selected && choice.accent === color && <Feather name="check" size={16} color="#ffffff" />}
                    </TouchableOpacity>
                ))}
            </View>
            <View style={styles.modes}>
                {modes.map((item) => {
                    const active = selected && choice.mode === item.mode;
                    return (
                        <TouchableOpacity
                            key={item.mode}
                            style={[styles.mode, active && styles.modeActive]}
                            onPress={() => setCustom(choice.accent, item.mode)}
                            accessibilityState={{ selected: active }}
                        >
                            <Feather name={item.icon} size={15} color={active ? C.onAccent : C.soft} />
                            <Text style={[styles.modeText, active && { color: C.onAccent }]}>{item.label}</Text>
                        </TouchableOpacity>
                    );
                })}
            </View>
        </View>
    );
};

const styles = StyleSheet.create({
    grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
    card: { width: 132, flexGrow: 1, maxWidth: 190, borderRadius: 14, padding: 4, borderWidth: 2, borderColor: C.border },
    cardSelected: { borderColor: C.accent },
    preview: { height: 100, borderRadius: 10, padding: 8, gap: 7, overflow: 'hidden' },
    row: { flexDirection: 'row', alignItems: 'center', gap: 5 },
    story: { width: 20, height: 20, borderRadius: 10, borderWidth: 2 },
    post: { flex: 1, borderRadius: 8, padding: 7, gap: 5, justifyContent: 'center' },
    line: { height: 4, borderRadius: 2 },
    button: { width: 34, height: 11, borderRadius: 4 },
    buttonSmall: { width: 20 },
    dot: { marginLeft: 'auto', width: 11, height: 11, borderRadius: 6 },
    nameRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6, paddingHorizontal: 6, paddingVertical: 6 },
    name: { flexShrink: 1, color: C.text, fontSize: 13, fontWeight: '700' },
    custom: { gap: 12 },
    swatches: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
    swatch: {
        width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center',
        borderWidth: 2, borderColor: 'transparent',
    },
    swatchSelected: { borderColor: C.strong },
    modes: { flexDirection: 'row', gap: 8 },
    mode: {
        flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, minHeight: 40,
        borderRadius: 10, backgroundColor: C.raised,
    },
    modeActive: { backgroundColor: C.accent },
    modeText: { color: C.soft, fontSize: 14, fontWeight: '700' },
});
