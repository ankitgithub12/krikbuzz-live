/**
 * Obvious abuse, caught without a model. This is a floor under AI moderation,
 * not a replacement for it.
 */
const WORDS = [
  'fuck', 'fucker', 'fucking', 'motherfucker', 'bitch', 'bastard', 'asshole', 'cunt', 'slut', 'whore',
  'nigger', 'nigga', 'faggot', 'retard', 'chutiya', 'madarchod', 'bhenchod', 'behenchod', 'bhosdike', 'randi', 'gandu',
];
const PHRASES = [/\bkill (yourself|urself)\b/, /\bgo die\b/, /\bi (will|ll) kill you\b/];
const LOOKALIKES = { 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't', '@': 'a', $: 's', '!': 'i' };

const squeeze = (word) => word.replace(/(.)\1+/g, '$1');
const BLOCKED = new Set(WORDS.map(squeeze));

function normalise(text) {
  return text
    .normalize('NFKD')
    .replace(/[\u0300-\u036f\u200b-\u200f\u2060\ufeff]/g, '')
    .toLowerCase();
}

export function containsAbuse(text) {
  const plain = normalise(text);
  if (PHRASES.some((phrase) => phrase.test(plain.replace(/[^a-z]+/g, ' ')))) return true;
  const letters = plain.replace(/[013457@$!]/g, (c) => LOOKALIKES[c]);
  const words = letters.split(/[^a-z]+/).filter(Boolean);
  if (words.some((word) => BLOCKED.has(squeeze(word)))) return true;
  // "f u c k" and "f.u.c.k": join runs of single letters
  const spaced = letters.match(/\b[a-z](?:[^a-z]+[a-z]\b){2,}/g) ?? [];
  return spaced.some((run) => hidesBlocked(run.replace(/[^a-z]/g, '')));
}

/** A run can pick up its neighbours ("a f u c k"), so look for a blocked word anywhere inside it. */
function hidesBlocked(letters) {
  for (let from = 0; from < letters.length; from += 1) {
    for (let to = from + 3; to <= letters.length; to += 1) {
      if (BLOCKED.has(squeeze(letters.slice(from, to)))) return true;
    }
  }
  return false;
}
