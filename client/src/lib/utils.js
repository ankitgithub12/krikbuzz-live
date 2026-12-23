import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

export const cn = (...inputs) => twMerge(clsx(inputs));
export const plural = (count, noun) => `${count} ${noun}${count === 1 ? '' : 's'}`;
export const DEMO_MATCH_ID = 'demo';
