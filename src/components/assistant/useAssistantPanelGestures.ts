import {
  useEffect,
  useRef,
  useState,
  type FocusEventHandler,
  type PointerEventHandler
} from 'react';
import { ASSISTANT_SWIPE_CLOSE_PX } from '../../constants';
import type { TranscriptEntry } from '../../types/assistant-types';

type UseAssistantPanelGesturesOptions = {
  transcript: TranscriptEntry[];
  isCollapsed: boolean;
  close: () => void;
  setCollapsed: (value: boolean) => void;
};

// Used while the panel is mounted, which is exactly while it is open
export function useAssistantPanelGestures(options: UseAssistantPanelGesturesOptions) {
  const { transcript, isCollapsed, close, setCollapsed } = options;
  const [isFocused, setIsFocused] = useState(false);
  const [viewportHeight, setViewportHeight] = useState(
    () => window.visualViewport?.height ?? window.innerHeight
  );
  const swipeStartRef = useRef<number | undefined>(undefined);
  const didSwipeRef = useRef(false);
  const lastEntryId = transcript.at(-1)?.id;
  // Starts at the entry already there, so reopening the panel does not replay an old outcome
  const handledEntryRef = useRef<string | undefined>(lastEntryId);
  const lastOutcomeKind = transcript.at(-1)?.outcomeKind;

  // The provider added a history entry on open, so a back gesture arrives here as a popstate
  useEffect(() => {
    const handlePopState = () => close();

    window.addEventListener('popstate', handlePopState);

    return () => window.removeEventListener('popstate', handlePopState);
  }, [close]);

  useEffect(() => {
    const viewport = window.visualViewport;

    if (!viewport) {
      return;
    }

    const handleResize = () => setViewportHeight(viewport.height);

    viewport.addEventListener('resize', handleResize);

    return () => viewport.removeEventListener('resize', handleResize);
  }, []);

  // A card or a patched form needs to be seen, so the keyboard goes away; a patched form also needs the panel out of the way
  useEffect(() => {
    if (!lastEntryId || lastEntryId === handledEntryRef.current) {
      return;
    }

    handledEntryRef.current = lastEntryId;

    if (lastOutcomeKind !== 'awaiting_approval' && lastOutcomeKind !== 'applied') {
      return;
    }

    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }

    if (lastOutcomeKind === 'applied') {
      setCollapsed(true);
    }
  }, [lastEntryId, lastOutcomeKind, setCollapsed]);

  const handlePointerDown: PointerEventHandler = (event) => {
    swipeStartRef.current = event.clientY;
    didSwipeRef.current = false;
  };

  const handlePointerUp: PointerEventHandler = (event) => {
    const start = swipeStartRef.current;
    swipeStartRef.current = undefined;

    // == null because a pointer at the very top of the screen reports 0, which is a real position
    if (start == null || event.clientY - start <= ASSISTANT_SWIPE_CLOSE_PX) {
      return;
    }

    didSwipeRef.current = true;

    if (isCollapsed) {
      close();
      return;
    }

    setCollapsed(true);
  };

  const handleClick = () => {
    // The click that ends a swipe is not a tap
    if (didSwipeRef.current) {
      didSwipeRef.current = false;
      return;
    }

    setCollapsed(!isCollapsed);
  };

  const handleFocus: FocusEventHandler = () => setIsFocused(true);
  const handleBlur: FocusEventHandler = () => setIsFocused(false);

  return {
    // The software keyboard shrinks the visual viewport but not the layout one, so the panel is lifted by the difference
    bottomOffset: isFocused ? Math.max(0, window.innerHeight - viewportHeight) : 0,
    handleProps: {
      onPointerDown: handlePointerDown,
      onPointerUp: handlePointerUp,
      onClick: handleClick
    },
    focusProps: { onFocus: handleFocus, onBlur: handleBlur }
  };
}
