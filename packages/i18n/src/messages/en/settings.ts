import type { LocaleMessages } from '../locale-messages.ts';
import type { settings as source } from '../ckb/settings.ts';

export const settings = {
  appearance: { label: 'Appearance', system: 'Automatic', light: 'Light', dark: 'Dark' },
  settings: {
    about: 'About Uplink',
    privacy: 'Privacy policy',
    terms: 'Terms of use',
    info: 'Information',
    version: 'Version',
    restartTitle: 'Change the language?',
    restartBody: 'The app starts again, and what you typed in the List your house form is removed.',
    restartConfirm: 'Change',
  },
  legal: {
    version: 'Version {{version}}',
    about: {
      lead: 'Uplink Real Estate helps you find a house in Slemani and Erbil, and walk through it before you visit.',
      tours: {
        title: 'Walk through every house',
        body: 'Every house has a 360° tour, so you can look around every room from your phone.',
      },
      price: {
        title: 'A better price through us',
        body: 'Every house shows the official price and our lower price.',
      },
      contact: {
        title: 'One place to ask',
        body: 'Call us or message us on WhatsApp. We talk to the owner for you, and the owner’s number is never shown.',
      },
      list: {
        title: 'Selling or renting out?',
        body: 'List your house in the app. We call you, visit, and take the 360° photos.',
      },
      studio: {
        title: 'Made by Uplink Studio',
        body: 'Uplink Real Estate is built and run by Uplink Studio.',
      },
    },
    privacy: {
      lead: 'This page explains what Uplink Real Estate collects, why, and what you can do about it. We only collect what we need to help you buy, sell or rent a house.',
      forms: {
        title: 'What you send us',
        body: 'When you list your house or ask us to call you back, we get what you type: your name, your mobile number, the house details, your notes and the language of the app. We use it only to contact you about that house.',
      },
      photos: {
        title: 'Photos',
        body: 'In this version of the app, the photos you pick for your house stay on your phone and are not sent to us.',
      },
      installId: {
        title: 'The install number',
        body: 'When the app is installed, it makes a random number and keeps it on your phone. It is sent with what the app asks our server, so we can count house views once and stop spam, and it is kept with the forms you send. It does not hold your name or number. Deleting the app deletes it.',
      },
      server: {
        title: 'Our server',
        body: 'Like any server, ours sees your phone’s internet address (IP) when the app asks it something. We use it for a short time to stop spam, and we do not keep it with your requests.',
      },
      usage: {
        title: 'What the app counts',
        body: 'We count house views, 360° tour opens, saves, shares and taps on Call and WhatsApp, together with the install number, to learn which houses people like.',
      },
      location: {
        title: 'Location',
        body: 'The app may ask once for your approximate location, to pick the nearest city. It is used on your phone only; it is never sent to us and never stored on our servers. You can say no and pick a city yourself.',
      },
      map: {
        title: 'The map',
        body: 'Map pictures and letters come from {{host}}. Like any website, it sees your phone’s internet address (IP) and the part of the map you look at. We send it nothing else.',
      },
      device: {
        title: 'Kept on your phone',
        body: 'Your saved houses, language, appearance and city stay on your phone only.',
      },
      crashes: {
        title: 'Error reports',
        body: 'If the app crashes, it may send a report with the app version and the phone model, so we can fix it. It holds no name or number.',
      },
      sharing: {
        title: 'Who sees it',
        body: 'Only the Uplink team. We never sell your data, never show ads and do not track you across other apps. The companies that host our server keep the data for us and do not use it for themselves. If you list your house, your name and number are never shown in the app.',
      },
      keep: {
        title: 'How long we keep it',
        body: 'We delete the contact details of requests and listed houses after 24 months, unless they are part of an open deal.',
      },
      rights: {
        title: 'Your rights',
        body: 'At any time you can ask to see, correct or delete your details. Use “Contact us” in Settings.',
      },
      changes: {
        title: 'Changes',
        body: 'If this policy changes, we update this page in the app.',
      },
    },
    terms: {
      lead: 'By using Uplink Real Estate, you agree to these terms.',
      service: {
        title: 'What the app does',
        body: 'Uplink Real Estate shows houses for sale and rent in Slemani and Erbil, and Uplink Studio runs it. You contact only us, never the owner.',
      },
      prices: {
        title: 'Prices',
        body: 'Every house shows the official price and our price. Our price holds only when you buy or rent through Uplink. Prices and availability can change until a contract is signed.',
      },
      details: {
        title: 'Details and tours',
        body: 'We check every house, but details, photos and 360° tours show the house as it was when they were made. Visit the house before you decide.',
      },
      listing: {
        title: 'Listing your house',
        body: 'Only list a house you own or are allowed to sell or rent out. What you send must be true. We may contact you to check it, and we may decide not to list a house.',
      },
      use: {
        title: 'Fair use',
        body: 'Do not misuse the app, send false requests or copy its content.',
      },
      liability: {
        title: 'Our responsibility',
        body: 'We work to keep the app correct and working, but we cannot promise it is always free of errors. Every deal is made in a written contract between the people involved.',
      },
      changes: {
        title: 'Changes',
        body: 'We may update these terms. The newest version is always in the app.',
      },
      questions: {
        title: 'Questions',
        body: 'Use “Contact us” in Settings.',
      },
    },
  },
} as const satisfies LocaleMessages<typeof source, 'en'>;
