import { expect, test } from 'vitest';
import { accountReadGate } from './account-request';

test('an old account read cannot restore private data after logout or account change', () => {
  let uid: string | null = 'author';
  const gate = accountReadGate();
  const author = gate.begin('author', () => uid);
  expect(author()).toBe(true);
  uid = null;
  expect(author()).toBe(false);
  uid = 'visitor';
  expect(author()).toBe(false);
});

test('a slow earlier refresh cannot overwrite the newest response', () => {
  const gate = accountReadGate();
  const earlier = gate.begin('author', () => 'author');
  const latest = gate.begin('author', () => 'author');
  expect(earlier()).toBe(false);
  expect(latest()).toBe(true);
  gate.invalidate();
  expect(latest()).toBe(false);
});