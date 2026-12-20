import { radius, space } from '@uplink/design-tokens';
import { View, type ViewProps } from 'react-native';
import { createStyles } from '@/lib/theme';

type CardProps = ViewProps & { readonly isFeatured?: boolean };

export const Card = ({ isFeatured = false, style, ...props }: CardProps) => {
  const styles = useStyles();
  return <View {...props} style={[styles.card, isFeatured && styles.featured, style]} />;
};

const useStyles = createStyles(({ color, featuredGlow }) => ({
  card: {
    gap: space[3],
    padding: space[5],
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: color.line,
    backgroundColor: color.surface,
  },
  featured: { boxShadow: `0 0 ${featuredGlow.blur}px ${featuredGlow.color}` },
}));
