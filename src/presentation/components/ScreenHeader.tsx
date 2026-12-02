import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { theme } from '../../theme';

type Props = {
  title: string;
  subtitle?: string;
  canGoBack?: boolean;
  onBack?: () => void;
  rightLabel?: string;
  rightAccessibilityLabel?: string;
  onRightPress?: () => void;
};

export function ScreenHeader({ title, subtitle, canGoBack, onBack, rightLabel, rightAccessibilityLabel, onRightPress }: Props) {
  return (
    <View style={styles.root}>
      <View style={styles.row}>
        {canGoBack ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Voltar" onPress={onBack}
            style={({ pressed }) => [styles.backButton, pressed && styles.pressed]}>
            <Text style={styles.backText}>‹</Text>
          </Pressable>
        ) : null}
        <View style={styles.titleWrap}>
          <Text accessibilityRole="header" style={styles.title}>{title}</Text>
          {subtitle ? <Text numberOfLines={1} style={styles.subtitle}>{subtitle}</Text> : null}
        </View>
        {rightLabel ? (
          <Pressable accessibilityRole="button" accessibilityLabel={rightAccessibilityLabel ?? rightLabel}
            onPress={onRightPress} style={({ pressed }) => [styles.rightButton, pressed && styles.pressed]}>
            <Text style={styles.rightText}>{rightLabel}</Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { backgroundColor: theme.colors.navigation, borderBottomWidth: 1, borderColor: theme.colors.navigationBorder },
  row: {
    flexDirection: 'row', alignItems: 'center', minHeight: 64, gap: 10,
    paddingHorizontal: theme.layout.page, paddingVertical: 7, alignSelf: 'center', width: '100%', maxWidth: theme.layout.workspaceWidth,
  },
  backButton: { width: 48, height: 48, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  backText: { fontSize: 31, lineHeight: 34, color: theme.colors.copper },
  titleWrap: { flex: 1, minWidth: 0 },
  title: { fontSize: 24, fontFamily: theme.font.editorial, color: theme.colors.onNavigation },
  subtitle: { marginTop: 1, fontSize: 12, color: theme.colors.onNavigationMuted },
  rightButton: {
    minHeight: 48, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 13,
    borderRadius: 9, borderWidth: 1, borderColor: theme.colors.navigationBorder,
  },
  rightText: { color: theme.colors.onNavigation, fontWeight: '700' },
  pressed: { backgroundColor: theme.colors.navigationBorder },
});
