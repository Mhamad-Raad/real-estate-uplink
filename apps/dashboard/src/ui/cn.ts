import { clsx, type ClassValue } from 'clsx';
import { extendTailwindMerge } from 'tailwind-merge';

// The theme replaces Tailwind's sizes and radii with ours, so tailwind-merge must know their names.
const merge = extendTailwindMerge({
  extend: {
    classGroups: {
      'font-size': [
        { text: ['display', 'title-1', 'title-2', 'title-3', 'body', 'body-strong', 'caption'] },
        { text: ['mono-price', 'mono-label'] },
      ],
      rounded: [{ rounded: ['chip', 'input', 'card', 'sheet', 'pill', 'square'] }],
    },
  },
});

export const cn = (...classes: ClassValue[]) => merge(clsx(classes));
