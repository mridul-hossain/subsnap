import { DateTimePicker } from '@expo/ui/community/datetime-picker';
import { useEffect, useImperativeHandle, useRef, useState, type Ref } from 'react';
import { useTranslation } from 'react-i18next';
import { Keyboard, Platform, Pressable, Text, View, type HostInstance } from 'react-native';

import { Field, formStyles, spokenName } from '@/components/form/field';
import {
  moveScreenReaderFocus,
  REFOCUS_AFTER_CLOSE_MS,
} from '@/components/form/screen-reader-focus';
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
  /** Earliest date that can be picked; an older `value` lowers it to itself. */
  minimumDate?: PlainDate;
  /** For moving to the first invalid field. */
  ref?: Ref<HostInstance>;
};

/** Date button: opens the Material dialog on Android, unfolds the calendar below itself on iOS. */
export function DateField(props: Props) {
  const {
    label,
    placeholder,
    value,
    onChange,
    confirmLabel,
    cancelLabel,
    error,
    minimumDate,
    ref,
  } = props;
  const theme = useTheme();
  const { i18n } = useTranslation();
  const [open, setOpen] = useState(false);
  const android = Platform.OS === 'android';

  // After the Android dialog TalkBack would land on the screen's first control. Back to the button, which by then
  // speaks the new date.
  const button = useRef<HostInstance>(null);
  useImperativeHandle(ref, () => button.current as HostInstance);
  const refocus = useRef(false);
  useEffect(() => {
    if (open || !refocus.current) return;
    refocus.current = false;
    const timer = setTimeout(() => {
      if (button.current) moveScreenReaderFocus(button.current);
    }, REFOCUS_AFTER_CLOSE_MS);
    return () => clearTimeout(timer);
  }, [open]);
  const closeDialog = () => {
    refocus.current = android;
    setOpen(false);
  };

  // `||`: forms keep "no date" as ''.
  const wanted = value || toPlainDate(new Date());
  // A saved date before the minimum stays selectable, or iOS would change it on opening.
  const minimum = value && minimumDate && value < minimumDate ? value : minimumDate;
  const initial = minimum && minimum > wanted ? minimum : wanted;
  const shown = value
    ? new Intl.DateTimeFormat(i18n.language, { dateStyle: 'long' }).format(toDate(value))
    : placeholder;

  const press = () => {
    // Also blurs: a text field that keeps focus brings the keyboard back when the dialog closes.
    Keyboard.dismiss();
    setOpen(!open);
    // The iOS calendar marks this day as picked and stays silent when it is tapped, so take it on opening.
    if (!android && !open && initial !== value) onChange(initial);
  };

  return (
    <Field label={label} error={error}>
      <View
        style={[
          formStyles.box,
          { backgroundColor: theme.backgroundElement, borderColor: theme.textSecondary },
        ]}>
        <Pressable
          ref={button}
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
            minimumDate={minimum ? toDate(minimum) : undefined}
            // iOS only: the Android dialog follows the device's language.
            locale={i18n.language}
            accentColor={theme.tint}
            positiveButton={{ label: confirmLabel }}
            negativeButton={{ label: cancelLabel }}
            onValueChange={(_, date) => {
              if (android) closeDialog();
              onChange(toPlainDate(date));
            }}
            onDismiss={closeDialog}
          />
        )}
      </View>
    </Field>
  );
}
