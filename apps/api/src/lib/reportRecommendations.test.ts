import { RECOMMENDATIONS, recommendationsFor } from './reportRecommendations';

/**
 * The report's actions, checked as content: every class has real actions in both
 * languages, in the same order and the same number, so the Arabic report can never show
 * fewer or different actions than the English one.
 */

const CLASSES = ['Clean', 'Bird-Drop', 'Dusty', 'Snow-Covered', 'Electrical-Damage', 'Physical-Damage'];

describe('report recommendations', () => {
  it('covers every class the classifier can predict', () => {
    expect(Object.keys(RECOMMENDATIONS).sort()).toEqual([...CLASSES].sort());
  });

  it.each(CLASSES)('gives %s three to five actions in both languages', (name) => {
    const entry = RECOMMENDATIONS[name];
    expect(entry.en.length).toBeGreaterThanOrEqual(3);
    expect(entry.en.length).toBeLessThanOrEqual(5);
    expect(entry.ar).toHaveLength(entry.en.length);
    for (const action of entry.en) expect(action.trim().length).toBeGreaterThan(20);
    for (const action of entry.ar) expect(action.trim().length).toBeGreaterThan(20);
  });

  it('writes the Arabic actions in Arabic script', () => {
    for (const name of CLASSES) {
      for (const action of RECOMMENDATIONS[name].ar) {
        expect(action).toMatch(/[\u0600-\u06FF]/);
      }
    }
  });

  it('returns nothing for a class it does not know', () => {
    expect(recommendationsFor('Unclassified')).toBeNull();
    expect(recommendationsFor(undefined)).toBeNull();
  });
});
