import { color, featuredGlow, radius, space } from '@uplink/design-tokens';
import { StyleSheet, View, type ViewProps } from 'react-native';

type CardProps = ViewProps & { readonly isFeatured?: boolean };

export const Card = ({ isFeatured = false, style, ...props }: CardProps) => (
  <View {...props} style={[styles.card, isFeatured && styles.featured, style]} />
);

const styles = StyleSheet.create({
  card: {
    gap: space[3],
    padding: space[5],
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: color.line,
    backgroundColor: color.surface,
  },
  featured: { boxShadow: `0 0 ${featuredGlow.blur}px ${featuredGlow.color}` },
});
