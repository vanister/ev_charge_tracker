import { useEffect, useRef } from 'react';

// Matches a mouse or trackpad, where focusing a field never raises an on-screen keyboard
const FINE_POINTER_QUERY = '(pointer: fine)';

export function useAssistantInputFocus(isDisabled: boolean) {
  const inputRef = useRef<HTMLTextAreaElement>(null);

  // A disabled field can't take focus, so this waits for the panel to open and each reply to finish
  useEffect(() => {
    // On touch screens the keyboard would rise with the panel and cover it, since iOS ignores the
    // interactive-widget viewport setting, and after a reply it would hide a new card
    if (isDisabled || !matchMedia(FINE_POINTER_QUERY).matches) {
      return;
    }

    inputRef.current?.focus();
  }, [isDisabled]);

  return inputRef;
}
