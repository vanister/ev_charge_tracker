import { useEffect } from 'react';

export function useEscapeKey(onEscape: () => void, isEnabled = true) {
  // Listens on the document so Escape works wherever focus is, not only inside the component
  useEffect(() => {
    if (!isEnabled) {
      return;
    }

    const handleKeyDown = (e: KeyboardEvent) => {
      // An IME composition uses Escape to cancel itself, and a handled press belongs to someone else
      if (e.key !== 'Escape' || e.isComposing || e.defaultPrevented) {
        return;
      }

      onEscape();
    };

    document.addEventListener('keydown', handleKeyDown);

    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [onEscape, isEnabled]);
}
