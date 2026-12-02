import React from 'react';
import { KeyboardAvoidingView, Platform, type StyleProp, type ViewStyle } from 'react-native';

/**
 * Mantém o conteúdo acima do teclado. No Android o app ocupa a tela de ponta a ponta (edge-to-edge),
 * então a janela não encolhe sozinha quando o teclado abre: o espaço precisa ser reservado aqui,
 * como no iOS. Use uma vez por janela (raiz das telas, login ou modal), sem aninhar.
 */
export function KeyboardAvoider({ style, children }: { style?: StyleProp<ViewStyle>; children: React.ReactNode }) {
  return (
    <KeyboardAvoidingView style={style} behavior={Platform.OS === 'web' ? undefined : 'padding'}>
      {children}
    </KeyboardAvoidingView>
  );
}
