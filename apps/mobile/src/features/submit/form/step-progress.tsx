import { radius, space } from '@uplink/design-tokens';
import { View } from 'react-native';
import { createStyles } from '@/lib/theme';
import { AppText } from '@/ui';

type StepProgressProps = {
  readonly current: number;
  readonly total: number;
  /** "Step 2 of 4". */
  readonly label: string;
  readonly title: string;
};

/** Where the owner is in the form: the step count, a bar, and the name of the step. */
export const StepProgress = ({ current, total, label, title }: StepProgressProps) => {
  const styles = useStyles();
  return (
    <View style={styles.progress}>
      <View
        accessible
        accessibilityRole="progressbar"
        accessibilityLabel={label}
        accessibilityValue={{ min: 1, max: total, now: current }}
        style={styles.labelled}
      >
        <AppText variant="caption" tone="text3">
          {label}
        </AppText>
        <View style={styles.track}>
          <View style={[styles.fill, { width: `${(current / total) * 100}%` }]} />
        </View>
      </View>
      <AppText variant="title2" accessibilityRole="header">
        {title}
      </AppText>
    </View>
  );
};

const useStyles = createStyles(({ color }) => ({
  progress: { gap: space[3] },
  labelled: { gap: space[2] },
  track: {
    height: space[2],
    borderRadius: radius.pill,
    backgroundColor: color.surface2,
    overflow: 'hidden',
  },
  fill: { height: '100%', borderRadius: radius.pill, backgroundColor: color.accent },
}));
