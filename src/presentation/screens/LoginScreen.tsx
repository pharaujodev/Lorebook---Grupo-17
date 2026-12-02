import React, { useState } from 'react';
import { AuthButton, AuthField, AuthForm } from '../components/AuthForm';
import type { LoginInput } from '../../domain/auth/authTypes';

type Props = {
  initialEmail: string;
  error: string;
  success: string;
  submitting: boolean;
  onLogin: (input: LoginInput) => void;
} & (
  | { mode?: 'local'; onRegister: () => void; onOnlineLogin?: () => void }
  | { mode: 'online'; onBack?: () => void; onRegister: () => void }
);

export function LoginScreen(props: Props) {
  const { initialEmail, error, success, submitting, onLogin } = props;
  const online = props.mode === 'online';
  const [email, setEmail] = useState(initialEmail);
  const [password, setPassword] = useState('');
  const submit = () => { if (!submitting) onLogin({ email, password }); };
  return <AuthForm title={online ? 'Sua conta LoreBook' : 'Sua biblioteca espera.'}
    description={online ? 'Entre para escrever e acessar suas obras neste dispositivo e online.' : 'Entre para continuar suas histórias. Seu universo começa aqui.'}
    error={error} success={success} note={online ? null : undefined}>
    <AuthField label="E-mail" value={email} onChangeText={setEmail} autoCapitalize="none" autoCorrect={false}
      keyboardType="email-address" autoComplete="email" editable={!submitting} />
    <AuthField label="Senha" value={password} onChangeText={setPassword} secureTextEntry autoCapitalize="none"
      autoCorrect={false} autoComplete="current-password" editable={!submitting} returnKeyType="go" onSubmitEditing={submit} />
    <AuthButton label={submitting ? 'Entrando...' : 'Entrar'} onPress={submit} busy={submitting} disabled={submitting} />
    {props.mode === 'online' ? <>
      <AuthButton label="Criar conta" onPress={props.onRegister} disabled={submitting} secondary />
      {props.onBack ? <AuthButton label="Voltar ao login local" onPress={props.onBack} secondary /> : null}
    </> : <>
      <AuthButton label="Criar conta" onPress={props.onRegister} disabled={submitting} secondary />
      {props.onOnlineLogin ? <AuthButton label="Entrar com conta online" onPress={props.onOnlineLogin} disabled={submitting} secondary /> : null}
    </>}
  </AuthForm>;
}
