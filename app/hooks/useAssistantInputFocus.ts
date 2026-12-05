import { useEffect, useRef } from 'react';

// Matches a mouse or trackpad, where focusing a field never raises an on-screen keyboard
const FINE_POINTER_QUERY = '(pointer: fine)';

export function useAssistantInputFocus(isDisabled: boolean) {
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const hasFocusedRef = useRef(false);

  // A disabled field can't take focus, so this waits for the first enable after the panel opens and
  // for each reply to finish
  useEffect(() => {
    if (isDisabled) {
      return;
    }

    // After a reply on touch screens the keyboard stays down so a new card isn't hidden behind it
    if (hasFocusedRef.current && !matchMedia(FINE_POINTER_QUERY).matches) {
      return;
    }

    hasFocusedRef.current = true;
    // Keeps iOS from scrolling the page under the panel while it slides up
    inputRef.current?.focus({ preventScroll: true });
  }, [isDisabled]);

  return inputRef;
}
