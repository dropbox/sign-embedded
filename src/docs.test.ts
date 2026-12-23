// @vitest-environment node
import { readFileSync } from 'node:fs';

import { expect, test } from 'vitest';

import { eventTypes, signDataAttributes } from './index';

const read = (file: string) => readFileSync(new URL(file, import.meta.url), 'utf8');

// Compare reference rows, not snippets, so an example alone can't hide a missing entry.
test('the styling reference covers every CSS variable and selector', () => {
  const css = read('./base/styles.css');
  const styling = read('../docs/styling.md');
  const variables = new Set(css.match(/--dropbox-sign-embedded-[\w-]+/g));
  const rows = [...styling.matchAll(/^\|\s*`([^`]+)`\s*\|/gm)].map(([, name]) => name);
  expect(rows.sort()).toEqual(
    [
      ...variables,
      ...Object.values(signDataAttributes).map((attribute) => `[${attribute}]`),
    ].sort(),
  );
});

test('the event reference pairs every SDK event with its React callback', () => {
  const events = read('../docs/events.md');
  const rows = [...events.matchAll(/^\|\s*`(\w+)`\s*\|\s*`(\w+)`/gm)].map(([, event, prop]) => [
    event,
    prop,
  ]);
  const expected = Object.values(eventTypes).map((event) => [
    event,
    `on${event[0]!.toUpperCase()}${event.slice(1)}`,
  ]);
  expect(Object.fromEntries(rows)).toEqual(Object.fromEntries(expected));
});
