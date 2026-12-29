import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { LogoGrid } from './logo-grid';

const PATIENCE = 400;

type LogoGridLoaderProps = {
  readonly size?: number;
  /** Short waits show nothing, so the screen does not flicker. */
  readonly delay?: number;
  /** What is loading, for screen readers, when it is more than "loading". */
  readonly label?: string;
};

export const LogoGridLoader = ({ size = 40, delay = PATIENCE, label }: LogoGridLoaderProps) => {
  const { t } = useTranslation();
  const [isShown, setIsShown] = useState(delay === 0);
  useEffect(() => {
    const timer = setTimeout(() => {
      setIsShown(true);
    }, delay);
    return () => {
      clearTimeout(timer);
    };
  }, [delay]);
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={label ?? t('states.loading')}
      style={{ width: size, height: size }}
    >
      {isShown && <LogoGrid size={size} isBlinking />}
    </View>
  );
};
