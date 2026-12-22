import { space } from '@uplink/design-tokens';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { Button } from './button';
import { EmptyState } from './message-state';
import { Screen } from './screen';
import { Sheet } from './sheet';

/** A way out of a screen that is still being built, to the next one in the journey. */
export type BuildingLink = { readonly label: string; readonly onPress: () => void };

type BuildingProps = {
  readonly title: string;
  /** A line under the title, such as the code of the house. */
  readonly detail?: ReactNode;
  readonly links?: readonly BuildingLink[];
  /** Shows a back button. Pushed screens need it: a full-screen one has no back gesture on iOS. */
  readonly onBack?: () => void;
};

const BuildingContent = ({ detail, links = [], onBack }: Omit<BuildingProps, 'title'>) => {
  const { t } = useTranslation();
  return (
    <>
      {detail}
      <EmptyState title={t('building.title')} body={t('building.body')} />
      <View style={styles.links}>
        {links.map((link) => (
          <Button key={link.label} variant="secondary" label={link.label} onPress={link.onPress} />
        ))}
        {onBack && <Button variant="ghost" label={t('actions.back')} onPress={onBack} />}
      </View>
    </>
  );
};

/** Holds the place of a screen until its feature builds it, with the links of its journey. */
export const BuildingScreen = ({ title, ...content }: BuildingProps) => (
  <Screen title={title}>
    <BuildingContent {...content} />
  </Screen>
);

/** The same, for a route shown as a sheet. */
export const BuildingSheet = ({ title, ...content }: BuildingProps) => (
  <Sheet title={title}>
    <BuildingContent {...content} />
  </Sheet>
);

const styles = StyleSheet.create({ links: { gap: space[3] } });
