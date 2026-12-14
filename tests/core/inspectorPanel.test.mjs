/* eslint-disable require-jsdoc */

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import {
  clearPageStorage,
  collectPageStorage,
} from '../../interface/core/evercookieScanner.js';
import { CleanupScopes } from '../../interface/core/urlScope.js';
import { registerInspectorMessages } from '../../interface/devtools/panelBackground.js';
import {
  cleanupPanelMessage,
  cleanupPanelPath,
  getInspectorConnection,
} from '../../interface/devtools/panelConnection.js';

const tabId = 7;
const inspectedUrl = 'https://app.example.com/dashboard';
const panelUrl = `safari-web-extension://test/${cleanupPanelPath}`;

function makePanel({
  url = inspectedUrl,
  permission = true,
  wrongPage = false,
} = {}) {
  let listener;
  const calls = { tabs: [], queries: [], removals: [], injections: [] };
  const deliver = (message, sender = { url: panelUrl, tab: { id: tabId } }) =>
    new Promise(resolve => {
      if (!listener(message, sender, resolve)) {
        resolve(undefined);
      }
    });
  const api = {
    devtools: { inspectedWindow: { tabId } },
    runtime: {
      getURL: path => `safari-web-extension://test/${path}`,
      onMessage: {
        addListener: callback => {
          listener = callback;
        },
      },
      sendMessage: deliver,
    },
    tabs: {
      get: async id => {
        calls.tabs.push(id);
        return { id, url };
      },
    },
    permissions: { contains: async () => permission },
    cookies: {
      getAllCookieStores: async () => [
        { id: 'other', tabIds: [4] },
        { id: 'inspected', tabIds: [tabId] },
      ],
      getAll: async details => {
        calls.queries.push(details);
        return [
          {
            name: 'theme',
            domain: '.app.example.com',
            path: '/',
            secure: true,
            storeId: details.storeId,
          },
        ];
      },
      remove: async details => {
        calls.removals.push(details);
        return details;
      },
    },
    scripting: {
      executeScript: async details => {
        calls.injections.push(details);
        return [
          {
            result: wrongPage
              ? { wrongPage: true }
              : { clearedMechanisms: ['localStorage'] },
          },
        ];
      },
    },
  };
  registerInspectorMessages({
    getApi: () => api,
    supportsPromises: () => true,
  });
  return { panel: getInspectorConnection(api), calls, deliver };
}

test('the manifest loads a panel bootstrap and the panel reuses the toolbar UI', () => {
  const manifest = JSON.parse(
    readFileSync(new URL('../../manifest.safari.json', import.meta.url), 'utf8')
  );
  assert.equal(manifest.devtools_page, 'interface/devtools/devtool.html');
  assert.equal(manifest.action.default_popup, cleanupPanelPath);
  const bootstrap = readFileSync(
    new URL(`../../${manifest.devtools_page}`, import.meta.url),
    'utf8'
  );
  assert.match(bootstrap, /src="devtools.js"/);
});

test('the bootstrap registers Safari Cookie Cleaner in Web Inspector', async () => {
  const previousBrowser = globalThis.browser;
  const registrations = [];
  globalThis.browser = {
    devtools: {
      panels: { create: async (...args) => registrations.push(args) },
    },
  };
  try {
    await import('../../interface/devtools/devtools.js');
    assert.deepEqual(registrations, [
      [
        'Safari Cookie Cleaner',
        'icons/cookie-shred-filled-small.svg',
        cleanupPanelPath,
      ],
    ]);
  } finally {
    if (previousBrowser === undefined) {
      delete globalThis.browser;
    } else {
      globalThis.browser = previousBrowser;
    }
  }
});

test('counts and deletes cookies using only the inspected tab and its cookie store', async () => {
  const { panel, calls } = makePanel();
  const tab = await panel.request('getTab');
  assert.deepEqual(tab, { id: tabId, url: inspectedUrl });
  assert.deepEqual(await panel.request('countCookies', tab), {
    siteCount: 1,
    subdomainCount: 1,
  });
  assert.deepEqual(
    await panel.request('deleteCookies', tab, CleanupScopes.Site),
    { matchedCount: 1, removedCount: 1 }
  );
  assert.deepEqual(calls.tabs, [tabId, tabId, tabId]);
  assert.deepEqual(
    calls.queries,
    Array(2).fill({ url: inspectedUrl, storeId: 'inspected' })
  );
  assert.deepEqual(
    calls.removals.map(detail => detail.storeId),
    ['inspected']
  );
});

test('rejects messages from websites and messages targeting a different tab', async () => {
  const { calls, deliver } = makePanel();
  const message = { type: cleanupPanelMessage, action: 'getTab', tabId };
  assert.equal(await deliver(message, { url: inspectedUrl }), undefined);
  assert.equal(
    await deliver(message, { url: panelUrl, tab: { id: 4 } }),
    undefined
  );
  assert.deepEqual(calls.tabs, []);
});

test('blocked access and stale URLs never reach cookies or page storage', async () => {
  const changed = makePanel({ url: 'https://other.example.net/' });
  const denied = makePanel({ permission: false });
  for (const { panel, calls } of [changed, denied]) {
    await assert.rejects(
      panel.request('deleteCookies', { url: inspectedUrl }, CleanupScopes.Site),
      /page changed|Allow site access/
    );
    await assert.rejects(
      panel.request('clearStorage', { url: inspectedUrl }),
      /page changed|Allow site access/
    );
    assert.deepEqual(calls.queries, []);
    assert.deepEqual(calls.injections, []);
  }
});

test('passes the inspected URL through to injection to catch a later navigation', async () => {
  const { panel, calls } = makePanel({ wrongPage: true });
  await assert.rejects(
    panel.request('clearStorage', { url: inspectedUrl }),
    /page changed/
  );
  assert.deepEqual(calls.injections, [
    { target: { tabId }, func: clearPageStorage, args: [inspectedUrl] },
  ]);

  // A changed page returns before either function touches document storage.
  const clear = new Function('location', `return (${clearPageStorage})`);
  const scan = new Function('location', `return (${collectPageStorage})`);
  for (const injected of [clear, scan]) {
    assert.deepEqual(
      await injected({ href: 'https://other.example.net/' })(inspectedUrl),
      { wrongPage: true }
    );
  }
});

test('a panel without an inspected tab never falls back to the active tab', async () => {
  assert.equal(getInspectorConnection({}), null);
  const panel = getInspectorConnection({
    devtools: { inspectedWindow: { tabId: -1 } },
  });
  await assert.rejects(
    panel.request('getTab'),
    /did not provide an inspected tab/
  );
});
