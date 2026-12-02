import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { theme } from '../../theme';

type Tab = 'home' | 'chapters' | 'characters' | 'bible' | 'notes';

type Props = { active: Tab; onChange: (tab: Tab) => void };

const items: Array<{ key: Tab; label: string; icon: string }> = [
  { key: 'home', label: 'Obra', icon: '⌂' },
  { key: 'chapters', label: 'Capítulos', icon: '☰' },
  { key: 'characters', label: 'Fichas', icon: '♙' },
  { key: 'bible', label: 'Bíblia', icon: '◇' },
  { key: 'notes', label: 'Notas', icon: '✎' },
];

export function BottomNav({ active, onChange }: Props) {
  return (
    <View style={styles.root}>
      <View accessibilityRole="tablist" style={styles.items}>
        {items.map((item) => {
          const selected = item.key === active;
          return (
            <Pressable accessibilityRole="tab" accessibilityState={{ selected }} accessibilityLabel={item.label} key={item.key}
              onPress={() => onChange(item.key)}
              style={({ pressed }) => [styles.item, selected && styles.activeItem, pressed && styles.pressed]}>
              <Text accessible={false} style={[styles.icon, selected && styles.selected]}>{item.icon}</Text>
              <Text style={[styles.label, selected && styles.selected]}>{item.label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    borderTopWidth: 1, borderColor: theme.colors.navigationBorder, backgroundColor: theme.colors.navigation,
    paddingVertical: theme.spacing.xs, paddingHorizontal: theme.spacing.xs,
  },
  items: { flexDirection: 'row', alignSelf: 'center', width: '100%', maxWidth: 680, gap: theme.spacing.xs },
  item: { flex: 1, alignItems: 'center', minHeight: 48, justifyContent: 'center', borderRadius: theme.radius.sm },
  icon: { fontSize: 18, lineHeight: 21, color: theme.colors.onNavigationMuted },
  label: { fontSize: 11, lineHeight: 15, color: theme.colors.onNavigationMuted, fontWeight: '600' },
  activeItem: { backgroundColor: '#3A303C', borderBottomWidth: 2, borderBottomColor: theme.colors.copper },
  pressed: { backgroundColor: theme.colors.navigationBorder },
  selected: { color: theme.colors.copper },
});
