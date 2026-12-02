import React, { useCallback, useRef, useState } from 'react';
import {
  type LayoutChangeEvent, type NativeScrollEvent, type NativeSyntheticEvent, ScrollView, type StyleProp, StyleSheet, Text,
  type TextStyle,
} from 'react-native';

type Probe = { text: string; top: number };

/**
 * Mantém o cursor do manuscrito visível enquanto o autor escreve. O ScrollView do editor não sabe onde fica o
 * cursor dentro de um TextInput de várias linhas, então medimos a altura do texto até o cursor com um Text
 * invisível, no mesmo estilo e largura do campo, e rolamos só o necessário.
 */
export function useCaretFollow(lineHeight: number) {
  const scrollRef = useRef<ScrollView>(null);
  const scrollY = useRef(0);
  const viewport = useRef(0);
  const paperY = useRef(0);
  const input = useRef({ y: 0, height: 0 });
  const atEnd = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [probe, setProbe] = useState<Probe | null>(null);

  const ensureVisible = useCallback((caretY: number) => {
    const margin = lineHeight * 1.5;
    const bottom = scrollY.current + viewport.current;
    if (caretY + margin > bottom) {
      scrollRef.current?.scrollTo({ y: caretY + margin - viewport.current, animated: true });
    } else if (caretY - lineHeight - margin < scrollY.current) {
      scrollRef.current?.scrollTo({ y: Math.max(0, caretY - lineHeight - margin), animated: true });
    }
  }, [lineHeight]);

  /** Chame quando o texto, o cursor ou o teclado mudarem. `end` é a posição final da seleção. */
  const reveal = useCallback((content: string, end: number) => {
    if (timer.current) clearTimeout(timer.current);
    atEnd.current = end >= content.length;
    if (atEnd.current) {
      // Escrevendo no fim: basta mostrar o fim do campo, que cresce a cada linha nova (ver onInputLayout).
      ensureVisible(paperY.current + input.current.y + input.current.height);
      return;
    }
    timer.current = setTimeout(() => setProbe({ text: content.slice(0, end) + '​', top: input.current.y }), 80);
  }, [ensureVisible]);

  const onScroll = useCallback((event: NativeSyntheticEvent<NativeScrollEvent>) => {
    scrollY.current = event.nativeEvent.contentOffset.y;
  }, []);
  const onViewportLayout = useCallback((event: LayoutChangeEvent) => {
    viewport.current = event.nativeEvent.layout.height;
  }, []);
  const onPaperLayout = useCallback((event: LayoutChangeEvent) => {
    paperY.current = event.nativeEvent.layout.y;
  }, []);
  const onInputLayout = useCallback((event: LayoutChangeEvent) => {
    const { y, height } = event.nativeEvent.layout;
    const grew = height > input.current.height;
    input.current = { y, height };
    if (grew && atEnd.current) ensureVisible(paperY.current + y + height);
  }, [ensureVisible]);
  const onProbeLayout = useCallback((event: LayoutChangeEvent) => {
    ensureVisible(paperY.current + input.current.y + event.nativeEvent.layout.height);
    setProbe(null);
  }, [ensureVisible]);

  return { scrollRef, reveal, onScroll, onViewportLayout, onPaperLayout, onInputLayout, probe, onProbeLayout };
}

/** Cópia invisível do texto até o cursor, usada só para medir a altura. */
export function CaretProbe({ probe, style, onLayout }: {
  probe: Probe | null; style: StyleProp<TextStyle>; onLayout: (event: LayoutChangeEvent) => void;
}) {
  if (!probe) return null;
  return (
    <Text accessible={false} importantForAccessibility="no-hide-descendants" pointerEvents="none" onLayout={onLayout}
      style={[style, styles.probe, { top: probe.top }]}>
      {probe.text}
    </Text>
  );
}

const styles = StyleSheet.create({
  probe: { position: 'absolute', left: 0, right: 0, flex: undefined, minHeight: 0, opacity: 0 },
});
