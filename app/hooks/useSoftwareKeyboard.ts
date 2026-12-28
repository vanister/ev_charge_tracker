import { useEffect, useState } from 'react';

// Taller than the shortcut bar a hardware keyboard shows, shorter than any on-screen keyboard
const MIN_KEYBOARD_HEIGHT_PX = 150;

// Browsers don't report the keyboard, so this reads it from how far the visual viewport shrinks
export function useSoftwareKeyboard() {
  const [isKeyboardOpen, setIsKeyboardOpen] = useState(false);

  useEffect(() => {
    const viewport = window.visualViewport;

    if (!viewport) {
      return;
    }

    let fullSize = { width: viewport.width, height: viewport.height };

    const handleResize = () => {
      const { width, height } = viewport;

      // A new width is a rotation or window resize, so the old full height no longer applies
      if (width !== fullSize.width || height > fullSize.height) {
        fullSize = { width, height };
      }

      setIsKeyboardOpen(fullSize.height - height > MIN_KEYBOARD_HEIGHT_PX);
    };

    viewport.addEventListener('resize', handleResize);

    return () => viewport.removeEventListener('resize', handleResize);
  }, []);

  return isKeyboardOpen;
}
