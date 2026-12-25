import { radius, space } from '@uplink/design-tokens';
import { View } from 'react-native';
import { createStyles } from '@/lib/theme';
import { AppText, Icon } from '@/ui';

type NoticeProps = { readonly tone: 'warning' | 'danger'; readonly text: string };

/** A line the form needs the owner to read now: offline, or a send that failed. */
export const Notice = ({ tone, text }: NoticeProps) => {
  const styles = useStyles();
  return (
    <View accessible accessibilityRole="alert" style={styles.notice}>
      <Icon name={tone === 'warning' ? 'offline' : 'error'} tone={tone} />
      <AppText variant="caption" tone="text2" style={styles.text}>
        {text}
      </AppText>
    </View>
  );
};

const useStyles = createStyles(({ color }) => ({
  notice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
    padding: space[4],
    borderRadius: radius.input,
    backgroundColor: color.surface2,
  },
  text: { flex: 1 },
}));
