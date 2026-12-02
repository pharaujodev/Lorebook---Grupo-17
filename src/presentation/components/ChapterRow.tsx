import React from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import type { Chapter } from '../../domain/types/content';
import { theme } from '../../theme';
import { StatusBadge } from './StatusBadge';

export function ChapterRow({ chapter, onOpen }: { chapter: Chapter; onOpen: (id: string) => void }) {
  const status = chapter.status === 'Revisão' ? 'Em revisão' : chapter.status;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`Abrir capítulo ${chapter.number}, ${chapter.title}`}
      accessibilityHint={status} onPress={() => onOpen(chapter.id)}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
      <Text accessible={false} style={styles.number}>{String(chapter.number).padStart(2, '0')}</Text>
      <Text numberOfLines={2} style={styles.title}>{chapter.title}</Text>
      <StatusBadge status={chapter.status} />
      <Text accessible={false} style={styles.arrow}>›</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row', alignItems: 'center', minHeight: 60, gap: 8, paddingHorizontal: 11,
    paddingVertical: 8, backgroundColor: theme.colors.surface,
  },
  pressed: { backgroundColor: theme.colors.primarySoft },
  number: { color: theme.colors.accent, fontFamily: theme.font.editorial, fontSize: 17, minWidth: 24, textAlign: 'center' },
  title: { color: theme.colors.text, fontFamily: theme.font.editorial, fontSize: 18, lineHeight: 22, flex: 1, minWidth: 0 },
  arrow: { color: theme.colors.accent, fontSize: 23, width: 12, textAlign: 'center' },
});
