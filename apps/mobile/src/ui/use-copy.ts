import { setStringAsync } from 'expo-clipboard';
import { Platform } from 'react-native';
import { useToast } from './toast';

/** Android 13 and later show their own message after a copy; a second one would repeat it. */
const systemConfirmsCopy = () => Platform.OS === 'android' && Platform.Version >= 33;

type CopyWords = { readonly copied: string; readonly failed: string };

/** Copies a text and says so, in the words for what was copied. */
export const useCopy = ({ copied, failed }: CopyWords) => {
  const toast = useToast();
  return (text: string) => {
    setStringAsync(text).then(
      () => {
        if (!systemConfirmsCopy()) toast({ text: copied, tone: 'success' });
      },
      () => {
        toast({ text: failed, tone: 'error' });
      },
    );
  };
};
