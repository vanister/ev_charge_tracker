import { useState } from 'react';

// With reduced motion the panel has no exit animation, so there is nothing to wait for
const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';

// Keeps the panel mounted until its CSS exit animation ends, rather than using React's
// ViewTransition, which animates a page snapshot, blocks clicks while it runs and needs Safari 18,
// or a display: none transition, which would keep the panel mounted while closed
export function useAssistantPanelExit(isOpen: boolean) {
  const [isExiting, setIsExiting] = useState(false);
  const [prevIsOpen, setPrevIsOpen] = useState(isOpen);

  // Adjusts state during render, as React recommends over an effect, so the panel never unmounts
  // for a frame between close and the start of its exit animation
  if (prevIsOpen !== isOpen) {
    setPrevIsOpen(isOpen);
    setIsExiting(!isOpen && !matchMedia(REDUCED_MOTION_QUERY).matches);
  }

  const finishExit = () => setIsExiting(false);

  const assistantPanelExit = { isPanelShown: isOpen || isExiting, isExiting, finishExit };

  return assistantPanelExit;
}
