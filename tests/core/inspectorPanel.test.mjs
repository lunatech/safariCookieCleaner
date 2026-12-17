import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const root = new URL('../../', import.meta.url);

test('Safari does not register a custom Web Inspector panel', () => {
  const manifest = JSON.parse(
    readFileSync(new URL('manifest.safari.json', root), 'utf8')
  );
  const background = readFileSync(new URL('cookie-editor.js', root), 'utf8');

  assert.equal(manifest.devtools_page, undefined);
  assert.doesNotMatch(background, /registerInspectorMessages|panelBackground/);
});
