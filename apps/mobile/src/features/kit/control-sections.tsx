import { space } from '@uplink/design-tokens';
import { formatMoney } from '@uplink/i18n';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { useLocale } from '@/lib/locale';
import {
  Button,
  Chip,
  IconButton,
  PhoneField,
  RangeSlider,
  SegmentedControl,
  TextField,
  useToast,
  type Range,
} from '@/ui';
import { Section } from './section';

const DEALS = ['buy', 'installments', 'rent'] as const;
const PRICES = { min: 0, max: 500_000, step: 10_000 };

const Buttons = () => {
  const { t } = useTranslation();
  const showToast = useToast();
  return (
    <Section name="Button, IconButton, Toast">
      <Button
        label={t('actions.save')}
        onPress={() => {
          showToast({ text: t('actions.save'), tone: 'success' });
        }}
      />
      <Button
        variant="secondary"
        icon="search"
        label={t('actions.retry')}
        onPress={() => {
          showToast({ text: t('states.errorTitle'), tone: 'error' });
        }}
      />
      <Button variant="ghost" label={t('actions.cancel')} onPress={() => undefined} />
      <Button label={t('actions.save')} isLoading onPress={() => undefined} />
      <Button label={t('actions.save')} isDisabled onPress={() => undefined} />
      <View style={styles.row}>
        <IconButton icon="back" label={t('actions.back')} onPress={() => undefined} />
        <IconButton icon="close" label={t('actions.close')} onPress={() => undefined} />
        <IconButton icon="search" surface="none" label="search" onPress={() => undefined} />
      </View>
    </Section>
  );
};

const Choices = () => {
  const { t } = useTranslation();
  const locale = useLocale();
  const [deal, setDeal] = useState<(typeof DEALS)[number]>('buy');
  const [hasTour, setHasTour] = useState(true);
  const [range, setRange] = useState<Range>([80_000, 320_000]);
  return (
    <>
      <Section name="SegmentedControl, Chip">
        <SegmentedControl
          label={t('deal.buy')}
          options={DEALS.map((value) => ({ value, label: t(`deal.${value}`) }))}
          value={deal}
          onChange={setDeal}
        />
        <View style={styles.row}>
          <Chip
            label={t('card.tourBadge')}
            isActive={hasTour}
            onPress={() => {
              setHasTour(!hasTour);
            }}
          />
          {DEALS.map((value) => (
            <Chip
              key={value}
              label={t(`deal.${value}`)}
              isActive={deal === value}
              onPress={() => {
                setDeal(value);
              }}
            />
          ))}
        </View>
      </Section>
      <Section name="RangeSlider">
        <RangeSlider
          {...PRICES}
          label={t('price.throughUs')}
          value={range}
          onChange={setRange}
          formatValue={(dollars) => formatMoney({ amount: dollars * 100, currency: 'USD' }, locale)}
        />
      </Section>
    </>
  );
};

const Fields = () => {
  const { t } = useTranslation();
  const [text, setText] = useState('');
  const [phone, setPhone] = useState('');
  return (
    <Section name="TextField, PhoneField">
      <TextField label={t('tabs.submit')} value={text} onChangeText={setText} />
      <TextField
        label={t('tabs.submit')}
        value={text}
        onChangeText={setText}
        error={t('states.errorBody')}
      />
      <PhoneField value={phone} onChangeText={setPhone} />
    </Section>
  );
};

export const ControlSections = () => (
  <>
    <Buttons />
    <Choices />
    <Fields />
  </>
);

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2] },
});
