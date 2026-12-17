/* eslint-disable require-jsdoc */

export const cleanupPanelPath = 'interface/popup/cookie-list.html';
export const cleanupPanelMessage = 'safari-cookie-cleaner:inspector';

export function getInspectorConnection(api) {
  const devtools = api.devtools;
  if (!devtools) {
    return null;
  }
  return {
    onNavigated: devtools.network?.onNavigated,
    async request(action, tab, scope) {
      // Safari may populate the inspected tab id after the panel is created.
      // Read it for each request instead of capturing an early undefined value.
      const tabId = devtools.inspectedWindow?.tabId;
      if (!Number.isInteger(tabId) || tabId < 0) {
        throw new Error(
          'Web Inspector could not identify this page. Open Safari Cookie Cleaner from the toolbar while this page is active.'
        );
      }
      const response = await api.runtime.sendMessage({
        type: cleanupPanelMessage,
        action,
        tabId,
        expectedUrl: tab?.url,
        scope,
      });
      if (!response || response.error) {
        throw new Error(
          response?.error || 'Safari did not respond to Web Inspector.'
        );
      }
      return response.value;
    },
  };
}
