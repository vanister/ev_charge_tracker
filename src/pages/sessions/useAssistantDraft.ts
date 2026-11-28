import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import type { SessionFormData } from './session-types';
import { parseAssistantDraft, toSessionFormPatch } from './sessionAssistantHelpers';

type UseAssistantDraftOptions = {
  // Only once the form has finished loading, or its own defaults would overwrite the draft
  isReady: boolean;
  patchForm: (patch: Partial<SessionFormData>) => void;
};

export function useAssistantDraft(options: UseAssistantDraftOptions) {
  const { isReady, patchForm } = options;
  const location = useLocation();
  const draftRef = useRef(parseAssistantDraft(location.state));

  useEffect(() => {
    const draft = draftRef.current;

    if (!draft || !isReady) {
      return;
    }

    draftRef.current = undefined;
    patchForm(toSessionFormPatch(draft));

    // Cleared in place because navigating would remount the page and drop the form state
    window.history.replaceState({ ...window.history.state, usr: null }, '');
  }, [isReady, patchForm]);
}
