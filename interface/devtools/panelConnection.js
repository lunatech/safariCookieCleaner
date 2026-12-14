/* eslint-disable require-jsdoc */

export const cleanupPanelPath = 'interface/popup/cookie-list.html';
export const cleanupPanelMessage = 'safari-cookie-cleaner:inspector';

export function getInspectorConnection(api) {
  const devtools = api.devtools;
  if (!devtools) {
    return null;
  }
  const tabId = devtools.inspectedWindow?.tabId;

  return {
    onNavigated: devtools.network?.onNavigated,
    async request(action, tab, scope) {
      if (!Number.isInteger(tabId) || tabId < 0) {
        throw new Error('Safari did not provide an inspected tab.');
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
