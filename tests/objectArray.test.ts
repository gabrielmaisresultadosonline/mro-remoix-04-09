import { describe, expect, it } from 'bun:test';
import { objectArray } from '../src/lib/objectArray';

describe('admin snapshot arrays', () => {
  const account = { instagram_username: 'perfil_salvo', id: 'conta-1' };
  it('preserves account objects and their saved fields', () => {
    expect(objectArray([account])).toEqual([account]);
  });
  it('reads accounts stored as JSON text', () => {
    expect(objectArray(JSON.stringify([account]))).toEqual([account]);
  });
  it('handles null or missing accounts without crashing', () => {
    expect(objectArray(null)).toEqual([]);
    expect(objectArray(undefined)).toEqual([]);
  });
  it('handles non-array values without crashing', () => {
    for (const value of [{}, 5, true, 'null', '{}', 'not-json']) {
      expect(objectArray(value)).toEqual([]);
    }
  });
  it('keeps valid accounts when a snapshot has invalid entries', () => {
    expect(objectArray([null, 5, 'invalid', [], account])).toEqual([account]);
  });
  it('also preserves the fields used in merge logs', () => {
    const snapshot = { username: 'cliente', tool: 'mro', previous_email: 'cliente@example.com' };
    expect(objectArray(JSON.stringify([snapshot]))).toEqual([snapshot]);
  });
});