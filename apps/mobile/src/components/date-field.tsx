import DateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { Platform, StyleSheet, TextInput, View } from 'react-native';
import { addDaysISO, formatDateFull, toISODate, todayISO } from '@wepaid/core/domain/dates';

import { Chip } from '@/components/chip';
import { AppText } from '@/components/text';
import { Radius, Spacing, TouchTarget } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

const fromISO = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
};

type Props = { label: string; value: string; onChange: (iso: string) => void; error?: string };

/** Today and Yesterday one tap away; any other day through the phone's own date picker. */
export function DateField({ label, value, onChange, error }: Props) {
  const theme = useTheme();
  // The phone's calendar: "today" is the person's today, wherever they are.
  const today = todayISO();
  const yesterday = addDaysISO(today, -1);
  const other = value !== today && value !== yesterday;
  const valid = /^\d{4}-\d{2}-\d{2}$/.test(value);

  const pickAndroid = () =>
    DateTimePickerAndroid.open({
      value: valid ? fromISO(value) : new Date(),
      mode: 'date',
      maximumDate: new Date(),
      onChange: (event, date) => {
        if (event.type === 'set' && date) onChange(toISODate(date));
      },
    });

  return (
    <View style={styles.wrap} accessibilityRole="radiogroup" accessibilityLabel={label}>
      <AppText variant="label">{label}</AppText>
      <View style={styles.row}>
        <Chip label="Today" selected={value === today} onPress={() => onChange(today)} />
        <Chip label="Yesterday" selected={value === yesterday} onPress={() => onChange(yesterday)} />
        {Platform.OS === 'android' ? (
          <Chip label={other && valid ? formatDateFull(value) : 'Pick a date'} selected={other} onPress={pickAndroid} />
        ) : null}
      </View>
      {Platform.OS === 'ios' ? (
        <DateTimePicker
          value={valid ? fromISO(value) : new Date()}
          mode="date"
          display="compact"
          maximumDate={new Date()}
          accentColor={theme.brand}
          onChange={(_, date) => date && onChange(toISODate(date))}
          style={styles.ios}
        />
      ) : null}
      {Platform.OS === 'web' ? (
        <TextInput
          accessibilityLabel={`${label}, as year-month-day`}
          value={value}
          onChangeText={onChange}
          placeholder="YYYY-MM-DD"
          placeholderTextColor={theme.mutedForeground}
          style={[styles.web, { borderColor: error ? theme.destructive : theme.input, color: theme.foreground }]}
        />
      ) : null}
      {error ? (
        <AppText variant="caption" tone="destructive">
          {error}
        </AppText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: Spacing.two },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  ios: { alignSelf: 'flex-start' },
  web: { minHeight: TouchTarget, borderWidth: 1, borderRadius: Radius.md, paddingHorizontal: Spacing.three, fontSize: 16 },
});
