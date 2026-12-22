import { useRouter, type Href } from 'expo-router';
import { Button } from '@/ui';
import { Section } from './section';

const GROUPS = [
  { name: 'Sheet, TopBar', links: [{ label: 'Sheet', href: '/kit/sheet' }] },
  { name: 'Spike A: glass', links: [{ label: 'Glass spike', href: '/kit/glass' }] },
  { name: 'Spike B: tour', links: [{ label: 'Tour', href: '/kit/tour' }] },
  { name: 'Spike C: map', links: [{ label: 'Map spike', href: '/kit/map' }] },
  {
    name: 'Screens: intro, update required',
    links: [
      { label: 'Intro', href: '/intro' },
      { label: 'Update required', href: '/update-required' },
    ],
  },
] as const satisfies readonly {
  readonly name: string;
  readonly links: readonly { readonly label: string; readonly href: Href }[];
}[];

/** The kit's ways to the spikes and to screens that are hard to reach otherwise. */
export const KitLinks = () => {
  const router = useRouter();
  return GROUPS.map((group) => (
    <Section key={group.name} name={group.name}>
      {group.links.map((link) => (
        <Button
          key={link.href}
          variant="secondary"
          label={link.label}
          language="en"
          onPress={() => {
            router.push(link.href);
          }}
        />
      ))}
    </Section>
  ));
};
