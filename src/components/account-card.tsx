import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, Pressable, StyleSheet, Text, TextInput, type TextInputProps } from 'react-native';

import { BodyText, GlassCard } from '@/components/tab-screen';
import { MinTouchTarget, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useAccount } from '@/state/account';
import {
  deleteAccount,
  isCode,
  isEmail,
  requestCode,
  signOut,
  verifyCode,
  type SignInError,
} from '@/state/sign-in';
import { supabase } from '@/state/supabase';

/** Settings account card: email-code sign-in (also creates the account), the signed-in email, sign out. */
export function AccountCard() {
  const { t } = useTranslation();
  const theme = useTheme();
  const { mode, email: accountEmail } = useAccount();
  const [step, setStep] = useState<'email' | 'code'>('email');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState<SignInError | null>(null);
  const [busy, setBusy] = useState(false);

  const act = async (call: () => Promise<SignInError | null>, next: () => void) => {
    setBusy(true);
    setError(null);
    const failure = await call();
    setBusy(false);
    if (failure) setError(failure);
    else next();
  };

  const sendCode = () =>
    isEmail(email)
      ? act(
          () => requestCode(email),
          () => setStep('code'),
        )
      : setError('invalidEmail');
  const startOver = () => {
    setStep('email');
    setCode('');
    setError(null);
  };
  // One confirmation (US-05), using the platform's destructive alert.
  const confirmDelete = () =>
    Alert.alert(t('screens.settings.signIn.deleteTitle'), t('screens.settings.signIn.deleteBody'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('screens.settings.signIn.deleteConfirm'),
        style: 'destructive',
        onPress: () => void act(deleteAccount, startOver),
      },
    ]);

  const field: TextInputProps = {
    editable: !busy,
    placeholderTextColor: theme.textSecondary,
    style: [styles.input, { color: theme.text, backgroundColor: theme.backgroundElement }],
  };

  return (
    <GlassCard>
      <Text accessibilityRole="header" style={[styles.title, { color: theme.text }]}>
        {t('screens.settings.account')}
      </Text>

      {mode === 'signedIn' ? (
        <>
          <BodyText>
            {t('screens.settings.accountMode.signedIn', { email: accountEmail ?? '' })}
          </BodyText>
          <Button
            label={t('screens.settings.signIn.signOut')}
            busy={busy}
            onPress={() => act(signOut, startOver)}
          />
          <Button
            danger
            label={t('screens.settings.signIn.deleteAccount')}
            busy={busy}
            onPress={confirmDelete}
          />
        </>
      ) : (
        <>
          <BodyText>{t('screens.settings.accountMode.local')}</BodyText>
          {supabase && step === 'email' && (
            <>
              <BodyText>{t('screens.settings.signIn.hint')}</BodyText>
              <TextInput
                {...field}
                accessibilityLabel={t('screens.settings.signIn.emailLabel')}
                placeholder={t('screens.settings.signIn.emailPlaceholder')}
                value={email}
                onChangeText={setEmail}
                onSubmitEditing={sendCode}
                autoCapitalize="none"
                autoCorrect={false}
                autoComplete="email"
                inputMode="email"
                textContentType="emailAddress"
                returnKeyType="send"
              />
              <Button
                primary
                label={t('screens.settings.signIn.sendCode')}
                busy={busy}
                onPress={sendCode}
              />
            </>
          )}
          {supabase && step === 'code' && (
            <>
              <BodyText>{t('screens.settings.signIn.codeSent', { email: email.trim() })}</BodyText>
              <TextInput
                {...field}
                accessibilityLabel={t('screens.settings.signIn.codeLabel')}
                placeholder={t('screens.settings.signIn.codeLabel')}
                value={code}
                onChangeText={(v) => setCode(v.replace(/\D/g, ''))}
                maxLength={6}
                autoComplete="one-time-code"
                inputMode="numeric"
                textContentType="oneTimeCode"
              />
              <Button
                primary
                label={t('screens.settings.signIn.verify')}
                busy={busy}
                disabled={!isCode(code)}
                onPress={() => act(() => verifyCode(email, code), startOver)}
              />
              <Button
                label={t('screens.settings.signIn.changeEmail')}
                busy={busy}
                onPress={startOver}
              />
            </>
          )}
        </>
      )}

      {error && (
        <Text
          accessibilityRole="alert"
          accessibilityLiveRegion="polite"
          style={[styles.body, { color: theme.danger }]}>
          {t(`screens.settings.signIn.errors.${error}`)}
        </Text>
      )}
    </GlassCard>
  );
}

type ButtonProps = {
  label: string;
  onPress: () => void;
  busy: boolean;
  primary?: boolean;
  danger?: boolean;
  disabled?: boolean;
};

/** Pill button: filled tint when primary, tinted (or danger) text otherwise. Disabled uses neutral tokens. */
function Button({ label, onPress, busy, primary, danger, disabled }: ButtonProps) {
  const theme = useTheme();
  const off = busy || Boolean(disabled);
  const fill = primary ? (off ? theme.backgroundSelected : theme.tint) : undefined;
  const text = primary ? theme.onTint : danger ? theme.danger : theme.tint;
  const color = off ? theme.textSecondary : text;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: off, busy }}
      disabled={off}
      onPress={onPress}
      style={[styles.button, fill !== undefined && { backgroundColor: fill }]}>
      <Text style={[styles.buttonLabel, { color }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: 17, fontWeight: '600' },
  body: { fontSize: 17, lineHeight: 22 },
  input: {
    minHeight: MinTouchTarget,
    borderRadius: Radius.medium,
    paddingHorizontal: Spacing.three,
    fontSize: 17,
  },
  button: {
    minHeight: MinTouchTarget,
    borderRadius: Radius.pill,
    paddingHorizontal: Spacing.three,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonLabel: { fontSize: 17, fontWeight: '600' },
});
