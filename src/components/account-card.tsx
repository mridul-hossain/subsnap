import * as Apple from 'expo-apple-authentication';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  AccessibilityInfo,
  Platform,
  StyleSheet,
  Text,
  TextInput,
  type HostInstance,
  type TextInputProps,
} from 'react-native';

import { ConfirmSheet } from '@/components/confirm-sheet';
import { GoogleButton } from '@/components/google-button';
import { PillButton } from '@/components/pill-button';
import { BodyText, GlassCard } from '@/components/tab-screen';
import { MinTouchTarget, Radius, Spacing } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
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
import { googleConfigured, signInWithApple, signInWithGoogle } from '@/state/social-sign-in';
import { supabase } from '@/state/supabase';

/** Settings account card: Apple, Google or email-code sign-in (each also creates the account), sign out, delete. */
export function AccountCard() {
  const { t } = useTranslation();
  const theme = useTheme();
  const { mode, email: accountEmail } = useAccount();
  const [step, setStep] = useState<'email' | 'code'>('email');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState<SignInError | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const scheme = useColorScheme();
  const [appleAvailable, setAppleAvailable] = useState(false);

  // Sign in with Apple only where the device supports it (false on Android and web).
  useEffect(() => {
    Apple.isAvailableAsync().then(setAppleAvailable, () => setAppleAvailable(false));
  }, []);

  const act = async (call: () => Promise<SignInError | null>, next: () => void) => {
    setBusy(true);
    setError(null);
    let failure: SignInError | null;
    try {
      failure = await call();
    } catch {
      // A throw (a bug: these calls return error codes) must not leave every button disabled or fail silently.
      failure = 'unknown';
    }
    setBusy(false);
    if (!failure) return next();
    setError(failure);
    // The alert text's live region is Android-only; VoiceOver needs an explicit announcement.
    AccessibilityInfo.announceForAccessibility(t(`screens.settings.signIn.errors.${failure}`));
  };
  // Apple/Google return null on success and on cancel; only success has set a session (the auth listener runs
  // before the call resolves). The card switches silently, so tell screen-reader users. A cancel keeps the form.
  const social = (signIn: () => Promise<SignInError | null>) =>
    act(signIn, () => {
      if (useAccount.getState().mode === 'signedIn')
        AccessibilityInfo.announceForAccessibility(t('screens.settings.signIn.success'));
    });

  // Cancelling the delete dialog puts screen-reader focus back on the button that opened it. Wait until the
  // Modal has fully closed: a focus event sent while it fades out is lost and TalkBack lands on the screen title.
  const deleteButton = useRef<HostInstance>(null);
  const refocusDelete = useRef(false);
  useEffect(() => {
    if (confirmingDelete || !refocusDelete.current) return;
    refocusDelete.current = false;
    const timer = setTimeout(() => {
      // TalkBack ignores 'focus' (a plain TYPE_VIEW_FOCUSED on Android); a hover enter moves its focus like touch.
      if (deleteButton.current)
        AccessibilityInfo.sendAccessibilityEvent(
          deleteButton.current,
          Platform.OS === 'android' ? 'viewHoverEnter' : 'focus',
        );
    }, REFOCUS_AFTER_CLOSE_MS);
    return () => clearTimeout(timer);
  }, [confirmingDelete]);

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
  // After sign-out or deletion, leave no trace of the old address on screen.
  const reset = () => {
    startOver();
    setEmail('');
  };
  const confirmDelete = () => {
    setConfirmingDelete(false);
    // Clear now: the auth listener shows the sign-in form before deleteAccount() returns.
    setEmail('');
    void act(deleteAccount, () => {
      reset();
      // The card silently turns into the sign-in form; tell screen-reader users it worked (WCAG 4.1.3).
      AccessibilityInfo.announceForAccessibility(t('screens.settings.signIn.deleted'));
    });
  };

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
          <PillButton
            label={t('screens.settings.signIn.signOut')}
            busy={busy}
            onPress={() => {
              setEmail('');
              void act(signOut, reset);
            }}
          />
          <PillButton
            ref={deleteButton}
            tone="danger"
            label={t('screens.settings.signIn.deleteAccount')}
            busy={busy}
            onPress={() => setConfirmingDelete(true)}
          />
          {/* One confirmation (US-05). */}
          <ConfirmSheet
            visible={confirmingDelete}
            title={t('screens.settings.signIn.deleteTitle')}
            message={t('screens.settings.signIn.deleteBody')}
            confirmLabel={t('screens.settings.signIn.deleteConfirm')}
            cancelLabel={t('common.cancel')}
            onConfirm={confirmDelete}
            onCancel={() => {
              refocusDelete.current = true;
              setConfirmingDelete(false);
            }}
          />
        </>
      ) : (
        <>
          <BodyText>{t('screens.settings.accountMode.local')}</BodyText>
          {supabase && step === 'email' && (
            <>
              {appleAvailable && (
                // Apple's own button (App Store HIG); it has no disabled state, so ignore taps while busy.
                <Apple.AppleAuthenticationButton
                  accessibilityRole="button"
                  accessibilityLabel={t('screens.settings.signIn.apple')}
                  accessibilityState={{ busy, disabled: busy }}
                  buttonType={Apple.AppleAuthenticationButtonType.CONTINUE}
                  buttonStyle={
                    scheme === 'dark'
                      ? Apple.AppleAuthenticationButtonStyle.WHITE
                      : Apple.AppleAuthenticationButtonStyle.BLACK
                  }
                  cornerRadius={MinTouchTarget / 2}
                  style={styles.apple}
                  onPress={() => {
                    if (!busy) void social(signInWithApple);
                  }}
                />
              )}
              {googleConfigured && (
                <GoogleButton
                  label={t('screens.settings.signIn.google')}
                  busy={busy}
                  onPress={() => void social(signInWithGoogle)}
                />
              )}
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
              <PillButton
                filled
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
              <PillButton
                filled
                label={t('screens.settings.signIn.verify')}
                busy={busy}
                disabled={!isCode(code)}
                onPress={() =>
                  act(
                    () => verifyCode(email, code),
                    () => {
                      startOver();
                      // The card silently switches to signed in; tell screen-reader users, as for Apple/Google.
                      AccessibilityInfo.announceForAccessibility(
                        t('screens.settings.signIn.success'),
                      );
                    },
                  )
                }
              />
              <PillButton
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

// Longer than the Modal's fade-out on both platforms (Modal onDismiss is iOS-only).
const REFOCUS_AFTER_CLOSE_MS = 500;

const styles = StyleSheet.create({
  title: { fontSize: 17, fontWeight: '600' },
  body: { fontSize: 17, lineHeight: 22 },
  apple: { width: '100%', height: MinTouchTarget },
  input: {
    minHeight: MinTouchTarget,
    borderRadius: Radius.medium,
    paddingHorizontal: Spacing.three,
    fontSize: 17,
  },
});
