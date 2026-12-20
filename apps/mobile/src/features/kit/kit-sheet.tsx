import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, PhoneField, Sheet } from '@/ui';

export const KitSheet = () => {
  const { t } = useTranslation();
  const router = useRouter();
  const [phone, setPhone] = useState('');
  return (
    <Sheet title={t('tabs.submit')}>
      <PhoneField value={phone} onChangeText={setPhone} />
      <Button
        label={t('actions.close')}
        onPress={() => {
          router.back();
        }}
      />
    </Sheet>
  );
};
