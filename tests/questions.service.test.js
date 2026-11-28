/**
 * tests/questions.service.test.js
 * El orden oficial importa: el motor asigna temas por posición.
 */

import { describe, it, expect, vi } from 'vitest';

vi.mock('../js/services/supabaseClient.js', () => ({
  getSupabase: () => ({})
}));

vi.mock('../js/services/offlineCache.service.js', () => ({
  OfflineCacheService: {}
}));

import { sortByOfficialOrder } from '../js/services/questions.service.js';

describe('sortByOfficialOrder', () => {
  it('ordena por question_number cuando todas lo tienen', () => {
    const input = [
      { id: 900, question_number: 3 },
      { id: 100, question_number: 1 },
      { id: 500, question_number: 2 }
    ];

    expect(sortByOfficialOrder(input).map(q => q.question_number)).toEqual([1, 2, 3]);
  });

  it('usa el id correlativo cuando no hay numeración explícita', () => {
    const input = [{ id: 30 }, { id: 10 }, { id: 20 }];

    expect(sortByOfficialOrder(input).map(q => q.id)).toEqual([10, 20, 30]);
  });

  it('no muta el array original', () => {
    const input = [{ id: 2 }, { id: 1 }];
    const copy = [...input];

    sortByOfficialOrder(input);

    expect(input).toEqual(copy);
  });

  it('tolera entradas no numéricas sin romper el orden', () => {
    const input = [{ id: 'abc' }, { id: 2 }, { id: 1 }];

    const result = sortByOfficialOrder(input);

    expect(result).toHaveLength(3);
    expect(result.slice(0, 2).map(q => q.id)).toEqual([1, 2]);
    expect(result[2].id).toBe('abc');
  });
});
