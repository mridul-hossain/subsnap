import { useEffect, useImperativeHandle, useRef, useState, type Ref } from 'react';
import { useTranslation } from 'react-i18next';
import { Keyboard, StyleSheet, View, type TextInputInstance } from 'react-native';

import { ChoiceRows } from '@/components/form/choice-field';
import { formStyles, StatusText } from '@/components/form/field';
import { moveScreenReaderFocus } from '@/components/form/screen-reader-focus';
import { TextField } from '@/components/form/text-field';
import { Spacing } from '@/constants/theme';
import { searchCatalog } from '@/domain/catalog';
import { useTheme } from '@/hooks/use-theme';

export type CatalogService = { id: string; name: string; regions: readonly string[] };

type Props = {
  services: readonly CatalogService[];
  region: 'CA' | 'US';
  serviceId: string | null;
  /** The typed name; empty while a service is picked. */
  customName: string;
  onPick: (serviceId: string) => void;
  /** Typing always means a custom name, so the parent drops the picked service. */
  onType: (name: string) => void;
  error?: string;
  ref?: Ref<TextInputInstance>;
};

// Service ids are never empty.
const KEEP_TYPED = '';

// Android reports removed views to TalkBack at most this much later (its interval for content-change events).
const ROWS_GONE_MS = 100;

/** At least 2 characters without spaces and ASCII punctuation, like the search itself; other scripts count too. */
const isSearchable = (text: string) => text.replace(/[\s!-/:-@[-`{-~]/g, '').length >= 2;

/** Name field with catalog suggestions from 2 letters. A name that is not in the catalog is fine as typed. */
export function ServicePicker(props: Props) {
  const { services, region, serviceId, customName, onPick, onType, error, ref } = props;
  const { t } = useTranslation();
  const theme = useTheme();
  // Suggestions open by typing only, not for a name that was already there.
  const [search, setSearch] = useState<'closed' | 'open' | 'picked' | 'kept'>('closed');

  // The chosen row disappears with the list, and TalkBack would land on the header. Back to the input, without
  // giving it keyboard focus.
  const input = useRef<TextInputInstance>(null);
  useImperativeHandle(ref, () => input.current as TextInputInstance);
  useEffect(() => {
    if (search !== 'picked' && search !== 'kept') return;
    const timer = setTimeout(() => {
      if (input.current) moveScreenReaderFocus(input.current);
    }, ROWS_GONE_MS);
    return () => clearTimeout(timer);
  }, [search]);

  const picked = services.find((s) => s.id === serviceId);
  // A stored service that the catalog does not list (now). The fallback name is only a placeholder: as the input's text
  // it would become a custom name with the first letter typed.
  const unnamed = serviceId !== null && !picked && !customName;
  const matches = search === 'open' && !picked ? searchCatalog(services, customName, region) : [];
  const status = () => {
    if (picked) return t('subscriptionForm.serviceSelected', { name: picked.name });
    if (unnamed) return t('subscriptionForm.savedServiceKept');
    if (search === 'kept') return t('subscriptionForm.keptTyped');
    if (matches.length) return t('subscriptionForm.matches', { count: matches.length });
    return search === 'open' && isSearchable(customName)
      ? t('subscriptionForm.noMatches')
      : undefined;
  };

  return (
    <View>
      <TextField
        ref={input}
        label={t('subscriptionForm.service')}
        placeholder={t(`subscriptionForm.${unnamed ? 'savedService' : 'servicePlaceholder'}`)}
        accessibilityHint={unnamed ? t('subscriptionForm.savedServiceKept') : undefined}
        value={picked?.name ?? customName}
        onChangeText={(name) => {
          setSearch('open');
          onType(name);
        }}
        maxLength={200}
        returnKeyType="done"
        error={error}
      />
      <StatusText text={status()} />
      {matches.length > 0 && (
        <View
          style={[
            formStyles.box,
            styles.list,
            { backgroundColor: theme.backgroundElement, borderColor: theme.textSecondary },
          ]}>
          <ChoiceRows
            options={[
              ...matches.map((s) => ({ value: s.id, label: s.name })),
              { value: KEEP_TYPED, label: t('subscriptionForm.keepTyped') },
            ]}
            onChange={(id) => {
              Keyboard.dismiss();
              setSearch(id === KEEP_TYPED ? 'kept' : 'picked');
              if (id !== KEEP_TYPED) onPick(id);
            }}
          />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({ list: { marginTop: Spacing.two } });
