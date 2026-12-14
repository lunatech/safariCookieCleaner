/* eslint-disable require-jsdoc */

import {
  deleteCookiesForCurrentTab,
  filterCookiesForManualCleanup,
  getCookiesForCurrentTab,
} from '../core/cookieCleaner.js';
import {
  clearPageStorageForTab,
  scanTabForEvercookies,
} from '../core/evercookieScanner.js';
import { CleanupScopes } from '../core/urlScope.js';
import { cleanupPanelMessage, cleanupPanelPath } from './panelConnection.js';

export function registerInspectorMessages(browserDetector) {
  const api = browserDetector.getApi();
  const panelUrl = api.runtime.getURL(cleanupPanelPath);

  // Register synchronously so Safari can wake the worker for panel messages.
  api.runtime.onMessage.addListener((message, sender, respond) => {
    if (
      message?.type !== cleanupPanelMessage ||
      sender.url !== panelUrl ||
      (sender.tab && sender.tab.id !== message.tabId)
    ) {
      return false;
    }

    handleMessage(message).then(
      value => respond({ value }),
      error =>
        respond({ error: error.message || 'The Web Inspector action failed.' })
    );
    return true;
  });

  async function handleMessage({ action, tabId, expectedUrl, scope }) {
    if (!Number.isInteger(tabId) || tabId < 0) {
      throw new Error('Safari did not provide an inspected tab.');
    }
    if (action === 'openOptions') {
      await api.runtime.openOptionsPage();
      return null;
    }

    const tab = await api.tabs.get(tabId);
    if (action === 'getTab') {
      return { id: tab.id, url: tab.url };
    }
    if (!tab.url || tab.url !== expectedUrl) {
      throw new Error('The inspected page changed. Try again on the new page.');
    }

    const hasPermission =
      /^https?:\/\//.test(tab.url) &&
      !!api.permissions &&
      (await api.permissions.contains({
        origins: [`${new URL(tab.url).origin}/*`],
      }));
    if (action === 'checkPermissions') {
      return hasPermission;
    }
    if (!hasPermission) {
      throw new Error('Allow site access before using Web Inspector cleanup.');
    }

    switch (action) {
      case 'countCookies': {
        const cookies = await getCookiesForCurrentTab(
          browserDetector,
          tab,
          'inspector cookie count',
          true
        );
        return {
          siteCount: cookies.length,
          subdomainCount: filterCookiesForManualCleanup(
            cookies,
            tab.url,
            CleanupScopes.Subdomain
          ).length,
        };
      }
      case 'deleteCookies':
        if (scope !== CleanupScopes.Site && scope !== CleanupScopes.Subdomain) {
          throw new Error('Unknown cleanup scope.');
        }
        return deleteCookiesForCurrentTab(browserDetector, tab, scope, true);
      case 'scanStorage': {
        const { populatedMechanisms, respawnSignals } =
          await scanTabForEvercookies(browserDetector, tab, expectedUrl);
        return { populatedMechanisms, respawnSignals };
      }
      case 'clearStorage':
        return clearPageStorageForTab(browserDetector, tab, expectedUrl);
      default:
        throw new Error('Unknown Web Inspector action.');
    }
  }
}
