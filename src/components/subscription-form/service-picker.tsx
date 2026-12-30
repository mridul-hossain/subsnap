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

/** Name field with catalog suggestions from 2 letters. A name that is not in the catalog is fine as typed. */
export function ServicePicker(props: Props) {
  const { services, region, serviceId, customName, onPick, onType, error, ref } = props;
  const { t } = useTranslation();
  const theme = useTheme();
  // Suggestions open by typing only, not for a name that was already there.
  const [open, setOpen] = useState(false);
  const picked = services.find((s) => s.id === serviceId);
  const matches = open && !picked ? searchCatalog(services, customName, region) : [];
  const summary = matches.length
    ? t('subscriptionForm.matches', { count: matches.length })
    : undefined;

  return (
    <View>
      <TextField
        ref={ref}
        label={t('subscriptionForm.service')}
        placeholder={t('subscriptionForm.servicePlaceholder')}
        value={picked?.name ?? customName}
        onChangeText={(name) => {
          setOpen(true);
          onType(name);
        }}
        maxLength={200}
        returnKeyType="done"
        error={error}
      />
      <StatusText text={picked ? t('subscriptionForm.serviceSelected') : summary} />
      {summary && (
        <View
          style={[
            formStyles.box,
            styles.list,
            { backgroundColor: theme.backgroundElement, borderColor: theme.textSecondary },
          ]}>
          <ChoiceRows
            label={summary}
            options={[
              ...matches.map((s) => ({ value: s.id, label: s.name })),
              { value: KEEP_TYPED, label: t('subscriptionForm.keepTyped') },
            ]}
            value={null}
            onChange={(id) => {
              Keyboard.dismiss();
              setOpen(false);
              if (id !== KEEP_TYPED) onPick(id);
            }}
          />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({ list: { marginTop: Spacing.two } });
