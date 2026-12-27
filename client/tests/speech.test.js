import { afterEach, expect, it, vi } from 'vitest';
import { listen, speechSupported } from '../src/lib/speech';

afterEach(() => delete window.webkitSpeechRecognition);

function fakeRecognition() {
  const made = [];
  window.webkitSpeechRecognition = class {
    start = vi.fn(() => made.push(this));
    stop = vi.fn();
  };
  return made;
}

it('is not offered by a browser that cannot do it', () => {
  expect(speechSupported()).toBe(false);
});

it('hands over what was heard, once', () => {
  const made = fakeRecognition();
  const heard = vi.fn();
  const ended = vi.fn();
  listen({ onText: heard, onError: vi.fn(), onEnd: ended });
  made[0].onresult({ results: [[{ transcript: ' who is the top scorer ' }]] });
  made[0].onend();
  expect(heard).toHaveBeenCalledExactlyOnceWith('who is the top scorer');
  expect(ended).toHaveBeenCalledOnce();
});

it('explains a blocked microphone', () => {
  const made = fakeRecognition();
  const failed = vi.fn();
  listen({ onText: vi.fn(), onError: failed, onEnd: vi.fn() });
  made[0].onerror({ error: 'not-allowed' });
  expect(failed.mock.calls[0][0]).toContain('microphone');
});
