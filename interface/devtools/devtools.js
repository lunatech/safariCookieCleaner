import { cleanupPanelPath } from './panelConnection.js';

const panels = (globalThis.browser ?? globalThis.chrome)?.devtools?.panels;

if (panels) {
  panels
    .create(
      'Safari Cookie Cleaner',
      'icons/cookie-shred-filled-small.svg',
      cleanupPanelPath
    )
    .catch(error =>
      console.error('Could not create the cookie cleanup panel', error)
    );
}
