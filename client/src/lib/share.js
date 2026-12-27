import { plural } from './utils.js';

export function shareText({ rank, points, exact, streak }, fans) {
  const detail = [plural(exact, 'exact over'), streak > 0 && `${streak} in a row`].filter(Boolean).join(', ');
  return `I'm ranked #${rank} of ${fans} on Krikbuzz Live with ${plural(points, 'point')} (${detail}). Can you beat me?`;
}

/** The device's share sheet where there is one, otherwise the clipboard. True if it was copied. */
export async function share(text, url) {
  if (navigator.share) {
    // Rejects when the fan closes the sheet, which needs no message.
    await navigator.share({ text, url }).catch(() => {});
    return false;
  }
  await navigator.clipboard.writeText(`${text} ${url}`);
  return true;
}
