import { useState, type Ref } from 'react';
import { useTranslation } from 'react-i18next';
import { Keyboard, StyleSheet, View, type TextInputInstance } from 'react-native';

import { ChoiceRows } from '@/components/form/choice-field';
import { formStyles, StatusText } from '@/components/form/field';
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

/** At least 2 characters without spaces and ASCII punctuation, like the search itself; other scripts count too. */
const isSearchable = (text: string) => text.replace(/[\s!-/:-@[-`{-~]/g, '').length >= 2;

/** Name field with catalog suggestions from 2 letters. A name that is not in the catalog is fine as typed. */
export function ServicePicker(props: Props) {
  const { services, region, serviceId, customName, onPick, onType, error, ref } = props;
  const { t } = useTranslation();
  const theme = useTheme();
  // Suggestions open by typing only, not for a name that was already there.
  const [search, setSearch] = useState<'closed' | 'open' | 'kept'>('closed');
  const picked = services.find((s) => s.id === serviceId);
  const matches = search === 'open' && !picked ? searchCatalog(services, customName, region) : [];
  const status = () => {
    if (picked) return t('subscriptionForm.serviceSelected', { name: picked.name });
    if (search === 'kept') return t('subscriptionForm.keptTyped');
    if (matches.length) return t('subscriptionForm.matches', { count: matches.length });
    return search === 'open' && isSearchable(customName)
      ? t('subscriptionForm.noMatches')
      : undefined;
  };

  return (
    <View>
      <TextField
        ref={ref}
        label={t('subscriptionForm.service')}
        placeholder={t('subscriptionForm.servicePlaceholder')}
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
              setSearch(id === KEEP_TYPED ? 'kept' : 'closed');
              if (id !== KEEP_TYPED) onPick(id);
            }}
          />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({ list: { marginTop: Spacing.two } });
