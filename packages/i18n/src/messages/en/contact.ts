import type { LocaleMessages } from '../locale-messages.ts';
import type { contact as source } from '../ckb/contact.ts';

export const contact = {
  contact: {
    title: 'Contact us',
    aboutHouse: "Ask us about {{code}}. The owner's number is never shown.",
    general: 'Call us or message us on WhatsApp.',
    call: 'Call',
    whatsapp: 'WhatsApp',
    more: 'Contact',
    moreHint: 'Opens more ways to reach us',
    callUs: 'Call us',
    whatsappUs: 'Message us on WhatsApp',
    whatsappHouse: "Hi, I'm interested in {{code}}.",
    whatsappGeneral: 'Hi, I have a question about a house.',
    callFailed: 'The call did not start. Our number: {{phone}}',
    whatsappFailed: 'WhatsApp did not open. Our number: {{phone}}',
    notReady: 'Our number has not loaded yet. Please try again.',
    callBack: {
      title: 'Call me back',
      body: 'Leave your number and we will call you.',
      name: 'Your name',
      nameMissing: 'Please write your name.',
      phoneMissing: 'Please write your number.',
      time: 'Best time to call',
      times: { morning: 'Morning', afternoon: 'Afternoon', evening: 'Evening', any: 'Any time' },
      send: 'Call me back',
      sentTitle: 'We will call you',
      sentBody: 'We got your number: {{phone}}. Someone from our team will call you soon.',
      done: 'Done',
    },
    errors: {
      rateLimited: 'Too many tries. Please wait a few minutes and try again.',
      gone: 'This house is no longer listed. You can still call us.',
      invalid: 'Please check your name and number.',
      network: 'No internet. Check your connection and try again.',
    },
  },
} as const satisfies LocaleMessages<typeof source, 'en'>;
