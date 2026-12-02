import React, { useState } from 'react';
import { AuthButton, AuthField, AuthForm } from '../components/AuthForm';
import type { PasswordRegistrationInput, RegisterInput } from '../../domain/auth/authTypes';

type Props = { error: string; submitting: boolean; onLogin: () => void } & (
  | { mode?: 'local'; onRegister: (input: RegisterInput) => void }
  | { mode: 'online'; onRegister: (input: PasswordRegistrationInput) => void }
);

export function RegisterScreen(props: Props) {
  const { error, submitting, onLogin } = props;
  const online = props.mode === 'online';
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const submit = () => {
    if (submitting) return;
    const input = { email, password, confirmPassword };
    if (props.mode === 'online') props.onRegister(input);
    else props.onRegister({ ...input, name });
  };
  return <AuthForm title={'Crie sua conta'}
    description={online ? 'Use a mesma conta para escrever offline e acessar suas obras em outros dispositivos.'
      : 'A primeira conta deste dispositivo será Administrador. As próximas serão Usuário. Todos podem escrever e organizar histórias.'}
    error={error} note={online ? null : undefined}>
    {!online ? <AuthField label="Nome" value={name} onChangeText={setName} autoCapitalize="words" autoComplete="name" editable={!submitting} /> : null}
    <AuthField label="E-mail" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none"
      autoCorrect={false} autoComplete="email" editable={!submitting} />
    <AuthField label="Senha" value={password} onChangeText={setPassword} placeholder="Pelo menos 6 caracteres" secureTextEntry
      autoCapitalize="none" autoCorrect={false} autoComplete="new-password" editable={!submitting} />
    <AuthField label="Confirmar senha" value={confirmPassword} onChangeText={setConfirmPassword} secureTextEntry
      autoCapitalize="none" autoCorrect={false} autoComplete="new-password" editable={!submitting}
      returnKeyType="go" onSubmitEditing={submit} />
    <AuthButton label={submitting ? 'Criando conta...' : 'Cadastrar'} onPress={submit} busy={submitting} disabled={submitting} />
    <AuthButton label="Já tenho conta · Entrar" onPress={onLogin} disabled={submitting} secondary />
  </AuthForm>;
}
