import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = async (name) => JSON.parse(await readFile(new URL(name, import.meta.url), 'utf8'));
const [{ sources }, fixtures, contract] = await Promise.all([
  read('./sources.json'), read('./evaluation.json'), read('./turn.openapi.json'),
]);
const schemas = contract.components.schemas;
const response = schemas.TurnResponse.properties;
assert.deepEqual(schemas.SourceId.enum, Object.keys(sources));
assert.deepEqual(response.sourceIds.items.enum, Object.keys(sources).filter((key) => sources[key].selector));
assert.equal(new Set(fixtures.map(({ id }) => id)).size, fixtures.length);

for (const fixture of fixtures) {
  assert(response.kind.enum.includes(fixture.kind), fixture.id);
  assert(response.answer.maxLength >= fixture.answer.length, fixture.id);
  assert(fixture.destination in sources, fixture.id);
  for (const id of fixture.sources) assert(response.sourceIds.items.enum.includes(id), fixture.id);
  if (fixture.priorTopic) assert(fixtures.some(({ id }) => id === fixture.priorTopic), fixture.id);
}

for (const site of process.argv.slice(2)) {
  const origin = new URL(site).origin;
  const pages = new Map();
  for (const { path } of Object.values(sources)) {
    assert(path.startsWith('/'), 'Expected a first-party route');
    const { pathname, hash } = new URL(path, origin);
    assert.equal(new URL(path, origin).origin, origin);
    if (!pages.has(pathname)) {
      const page = await fetch(origin + pathname, { redirect: 'error', signal: AbortSignal.timeout(12000) });
      assert.equal(page.status, 200, origin + pathname);
      pages.set(pathname, await page.text());
    }
    if (hash) assert(pages.get(pathname).includes('id="' + hash.slice(1) + '"'), origin + path);
  }
  console.log(`${origin} — ${Object.keys(sources).length} destination routes and anchors verified`);
}
console.log(`${fixtures.length} guide fixtures match the source and destination contract`);
