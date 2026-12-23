import type { LocaleMessages } from '../locale-messages.ts';
import type { onboarding as source } from '../ckb/onboarding.ts';

export const onboarding = {
  language: {
    title: 'Choose your language',
    label: 'Language',
    hint: 'You can change it later in Settings.',
  },
  intro: {
    skip: 'Skip',
    next: 'Next',
    start: 'Get started',
    page: 'Page {{current}} of {{total}}',
    tours: {
      title: 'Walk through every house',
      body: 'Look around every room in 360°, before you visit.',
      door: 'Kitchen',
    },
    price: {
      title: 'A better price through us',
      body: 'Every house shows the official price and our lower price.',
    },
    contact: {
      title: 'One place to ask',
      body: 'Call or message us on WhatsApp. We handle the rest.',
      call: 'Call',
      whatsapp: 'WhatsApp',
      callBack: 'Call me back',
      ownerHidden: "The owner's number is never shown.",
    },
  },
  cityPicker: {
    title: 'Choose your city',
    reason: 'We show houses one city at a time. Your location stays on your phone.',
    useLocation: 'Use my location',
    locating: 'Finding your city',
    orPick: 'Or pick a city',
    denied: 'No problem. Pick your city below.',
    notServed: "We're not near you yet. Pick a city below.",
    unavailable: "We couldn't find your location. Pick your city below.",
    current: 'City: {{city}}',
    change: 'Change city',
  },
} as const satisfies LocaleMessages<typeof source, 'en'>;
