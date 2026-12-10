import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { itemInput } from '@wepaid/core/application/validation';
import { ITEM_CATEGORIES, ITEM_CATEGORY_META, ITEM_EMOJIS, type ItemCategory } from '@wepaid/core/domain/constants';

import { Button } from '@/components/button';
import { Chip } from '@/components/chip';
import { Field } from '@/components/field';
import { Screen } from '@/components/screen';
import { Problem } from '@/components/states';
import { AppText } from '@/components/text';
import { Spacing } from '@/constants/theme';
import { fieldErrorsOf, messageFor } from '@/lib/api';
import { success } from '@/lib/haptics';
import { rememberCreatedItem } from '@/lib/created-item';
import { useCreateItem } from '@/lib/queries';
import { validate, type FieldErrors } from '@/lib/validate';

/** A quick way to add a shared thing from the phone. Purchase price and date are on the web. */
export default function NewItemScreen() {
  const create = useCreateItem();
  // Opened from the expense form: the new item is picked there on return.
  const { for: opener } = useLocalSearchParams<{ for?: string }>();
  const [name, setName] = useState('');
  const [category, setCategory] = useState<ItemCategory>('vehicle');
  const [emoji, setEmoji] = useState<string>(ITEM_CATEGORY_META.vehicle.defaultEmoji);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [problem, setProblem] = useState<string | null>(null);

  const pickCategory = (next: ItemCategory) => {
    // Follow the category's emoji until one is picked by hand.
    if (emoji === ITEM_CATEGORY_META[category].defaultEmoji) setEmoji(ITEM_CATEGORY_META[next].defaultEmoji);
    setCategory(next);
  };

  const submit = () => {
    setProblem(null);
    const input = { name, category, emoji };
    const checked = validate(itemInput, input);
    if (!checked.ok) return setErrors(checked.errors);
    setErrors({});
    create.mutate(input, {
      onSuccess: (item) => {
        success();
        if (opener === 'expense') rememberCreatedItem(item.id);
        router.back();
      },
      onError: (error) => {
        setErrors(fieldErrorsOf(error));
        setProblem(messageFor(error));
      },
    });
  };

  return (
    <Screen keyboard>
      <Field label="Name" value={name} onChangeText={setName} placeholder="e.g. Car, Kitchen, Geyser" autoFocus error={errors.name} />
      <View style={styles.group} role="radiogroup" aria-label="Kind">
        <AppText variant="label">Kind</AppText>
        <View style={styles.chips}>
          {ITEM_CATEGORIES.map((c) => (
            <Chip key={c} label={ITEM_CATEGORY_META[c].label} leading={ITEM_CATEGORY_META[c].defaultEmoji} selected={c === category} onPress={() => pickCategory(c)} />
          ))}
        </View>
      </View>
      <View style={styles.group} role="radiogroup" aria-label="Emoji">
        <AppText variant="label">Emoji</AppText>
        <View style={styles.chips}>
          {ITEM_EMOJIS.map((e) => (
            <Chip key={e} label="" leading={e} accessibilityLabel={e} selected={e === emoji} onPress={() => setEmoji(e)} />
          ))}
        </View>
        {errors.emoji ? (
          <AppText variant="caption" tone="destructive">
            {errors.emoji}
          </AppText>
        ) : null}
      </View>
      <Problem>{problem}</Problem>
      <Button title="Add item" variant="brand" onPress={submit} loading={create.isPending} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  group: { gap: Spacing.two },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
});
