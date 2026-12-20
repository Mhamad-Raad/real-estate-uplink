/** The kit page is for development and preview builds only. */
export const isKitEnabled =
  process.env.NODE_ENV === 'development' || process.env.NEXT_PUBLIC_SHOW_KIT === '1';
