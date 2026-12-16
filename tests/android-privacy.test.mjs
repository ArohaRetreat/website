import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

for (const page of ['privacy','delete-account']) {
  test('Android '+page+' provides a public contact and external deletion path', () => {
    const html = readFileSync(new URL('../website/legal/'+page+'.html', import.meta.url), 'utf8');
    assert.match(html, /mailto:retreataroha@gmail\.com/);
    assert.match(html, /href="\/delete-account.html"/);
    assert.match(html, /Aroha Retreat/);
    assert.doesNotMatch(html, /<script/);
  });
}
