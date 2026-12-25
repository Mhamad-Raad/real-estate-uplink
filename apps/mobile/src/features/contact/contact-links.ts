/** Opens the dialer with our number. The number is E.164, so it needs no cleaning. */
export const dialUrl = (e164: string) => `tel:${e164}`;

/** A WhatsApp chat with our number and the message already typed. wa.me takes digits only. */
export const whatsappUrl = (e164: string, message: string) =>
  `https://wa.me/${e164.replace(/\D/g, '')}?text=${encodeURIComponent(message)}`;
