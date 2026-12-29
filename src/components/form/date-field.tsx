import { DateTimePicker } from '@expo/ui/community/datetime-picker';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, Pressable, Text, View } from 'react-native';

import { Field, formStyles, spokenName } from '@/components/form/field';
import { useTheme } from '@/hooks/use-theme';
import type { PlainDate } from '@/domain/billing';

// Local noon, never `new Date('YYYY-MM-DD')`: that is UTC midnight, the day before in Canada and the US.
const toDate = (date: PlainDate) => {
  const [y = 0, m = 1, d = 1] = date.split('-').map(Number);
  return new Date(y, m - 1, d, 12);
};
const toPlainDate = (date: Date): PlainDate =>
  [
    String(date.getFullYear()).padStart(4, '0'),
    String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0'),
  ].join('-');

type Props = {
  label: string;
  /** Shown while no date is chosen. */
  placeholder: string;
  value: PlainDate | null;
  onChange: (value: PlainDate) => void;
  /** Android dialog buttons. */
  confirmLabel: string;
  cancelLabel: string;
  error?: string;
  /** Earliest date that can be picked. */
  minimumDate?: PlainDate;
};

/** Date button: opens the Material dialog on Android, unfolds the calendar below itself on iOS. */
export function DateField(props: Props) {
  const { label, placeholder, value, onChange, confirmLabel, cancelLabel, error, minimumDate } =
    props;
  const theme = useTheme();
  const { i18n } = useTranslation();
  const [open, setOpen] = useState(false);
  const android = Platform.OS === 'android';

  const wanted = value ?? toPlainDate(new Date());
  const initial = minimumDate && minimumDate > wanted ? minimumDate : wanted;
  const shown = value
    ? new Intl.DateTimeFormat(i18n.language, { dateStyle: 'long' }).format(toDate(value))
    : placeholder;

  const press = () => {
    setOpen(!open);
    // The iOS calendar marks this day as picked and stays silent when it is tapped, so take it on opening.
    if (!android && !open && initial !== value) onChange(initial);
  };

  return (
    <Field label={label} error={error}>
      <View style={[formStyles.box, { backgroundColor: theme.backgroundElement }]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={spokenName(label, shown, error)}
          accessibilityState={android ? undefined : { expanded: open }}
          onPress={press}
          style={formStyles.row}>
          <Text style={[formStyles.text, { color: value ? theme.text : theme.textSecondary }]}>
            {shown}
          </Text>
        </Pressable>
        {open && (
          <DateTimePicker
            mode="date"
            display={android ? 'default' : 'inline'}
            presentation="dialog"
            value={toDate(initial)}
            minimumDate={minimumDate ? toDate(minimumDate) : undefined}
            locale={i18n.language}
            accentColor={theme.tint}
            positiveButton={{ label: confirmLabel }}
            negativeButton={{ label: cancelLabel }}
            onValueChange={(_, date) => {
              if (android) setOpen(false);
              onChange(toPlainDate(date));
            }}
            onDismiss={() => setOpen(false)}
          />
        )}
      </View>
    </Field>
  );
}
