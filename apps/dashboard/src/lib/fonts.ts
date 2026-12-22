import { JetBrains_Mono, Space_Grotesk, Vazirmatn } from 'next/font/google';

// The variable names match what the design tokens' theme reads (theme.css).
const latin = Space_Grotesk({ subsets: ['latin'], variable: '--font-family-latin' });
const arabic = Vazirmatn({ subsets: ['arabic'], variable: '--font-family-arabic' });
// Only the mono tokens use this font, and both are weight 500.
const mono = JetBrains_Mono({ subsets: ['latin'], weight: '500', variable: '--font-family-mono' });

export const fontVariables = `${latin.variable} ${arabic.variable} ${mono.variable}`;
