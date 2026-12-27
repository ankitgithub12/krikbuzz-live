import { clsx } from 'clsx';
import { extendTailwindMerge } from 'tailwind-merge';

// Without this, custom sizes such as text-label-lg are mistaken for colours and dropped.
const twMerge = extendTailwindMerge({
  extend: {
    theme: {
      text: ['display-xl', 'display-lg', 'headline-lg', 'headline-md', 'title-lg', 'title-md', 'body-lg', 'body-md', 'body-sm', 'label-lg', 'label-md', 'label-sm', 'mono-md', 'mono-sm'],
    },
  },
});

export const cn = (...inputs) => twMerge(clsx(inputs));
export const plural = (count, noun) => `${count} ${noun}${count === 1 ? '' : 's'}`;
export const DEMO_MATCH_ID = 'demo';
/** "Mumbai Mariners" -> "MM" */
export const initials = (name = '') => name.split(/\s+/).map((word) => word[0]).join('').slice(0, 2).toUpperCase();
