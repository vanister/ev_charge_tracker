import { useEffect, useState } from 'react';
import { ASSISTANT_THINKING_INTERVAL_MS, ASSISTANT_THINKING_WORDS } from '../../constants';

export function AssistantThinking() {
  // Starts on a random word so every wait does not open with the same one
  const [index, setIndex] = useState(() =>
    Math.floor(Math.random() * ASSISTANT_THINKING_WORDS.length)
  );

  useEffect(() => {
    const timer = setInterval(
      () => setIndex((current) => (current + 1) % ASSISTANT_THINKING_WORDS.length),
      ASSISTANT_THINKING_INTERVAL_MS
    );

    return () => clearInterval(timer);
  }, []);

  return (
    <p className="assistant-thinking text-body-tertiary text-sm italic" aria-live="polite">
      {ASSISTANT_THINKING_WORDS[index]}...
    </p>
  );
}
