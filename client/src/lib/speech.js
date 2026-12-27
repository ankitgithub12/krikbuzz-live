/** Speech to text, using the browser's own recogniser. Not every browser has one. */
const Recognition = () => window.SpeechRecognition ?? window.webkitSpeechRecognition;

export const speechSupported = () => Boolean(Recognition());

const PROBLEMS = {
  'not-allowed': 'Allow the microphone for this site to ask by voice.',
  'service-not-allowed': 'Allow the microphone for this site to ask by voice.',
  'audio-capture': 'No microphone was found.',
  'no-speech': 'Nothing was heard. Try again.',
  network: 'Voice needs a connection. Type your question instead.',
};

/** Listen for one question. Returns a function that stops listening. */
export function listen({ onText, onError, onEnd }) {
  const recogniser = new (Recognition())();
  recogniser.lang = 'en-IN';
  recogniser.interimResults = false;
  recogniser.onresult = (event) => {
    const text = event.results[0][0].transcript.trim();
    if (text) onText(text);
  };
  recogniser.onerror = ({ error }) => {
    if (error !== 'aborted') onError(PROBLEMS[error] ?? 'Voice input did not work. Type your question instead.');
  };
  recogniser.onend = onEnd;
  recogniser.start();
  return () => recogniser.stop();
}
