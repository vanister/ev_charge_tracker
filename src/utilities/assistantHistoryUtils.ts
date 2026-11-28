const PANEL_STATE_KEY = 'assistantPanel';

// An open panel owns one history entry so the device back gesture closes it instead of leaving the page
export function pushPanelEntry(): void {
  window.history.pushState({ ...window.history.state, [PANEL_STATE_KEY]: true }, '');
}

// Only removes the entry when it is still the current one, so closing after navigating away never goes back a page
export function popPanelEntry(): void {
  if (window.history.state?.[PANEL_STATE_KEY]) {
    window.history.back();
  }
}
