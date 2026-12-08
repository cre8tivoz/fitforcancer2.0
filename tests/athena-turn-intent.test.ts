import { describe, expect, it } from 'vitest';
import {
  extractCurrentFatigueScore,
  getSwapExclusions,
  isCatalogueRequest,
  isSafetyConcern,
  isUnusableScoreAnswer,
  isTopicPivotToPlainChat,
  parseCatalogueRequest,
} from '../utils/athenaTurnIntent';

const awaiting = { awaitingScore: true };
const ordinary = { awaitingScore: false };

describe('extractCurrentFatigueScore', () => {
  it.each([
    ['7', 7],
    ['7/10', 7],
    ['About a 7, and no dairy', 7],
    ["I'm a 4 today", 4],
    ['maybe 6', 6],
    ['probably an 8.', 8],
    ['10 out of 10', 10],
    ['feeling about 5', 5],
  ])('reads a reply to the check-in question: %s', (text, expected) => {
    expect(extractCurrentFatigueScore(text, awaiting)).toBe(expected);
  });

  it.each([
    ['my fatigue is about a 6 today', 6],
    ['set my fatigue to 3', 3],
    ['Feeling 7/10 today', 7],
    ['tiredness 8/10', 8],
  ])('reads an explicit current statement in ordinary chat: %s', (text, expected) => {
    expect(extractCurrentFatigueScore(text, ordinary)).toBe(expected);
  });

  it.each([
    'I was 8/10 yesterday',
    'If I hit 9/10 tomorrow, what should I do?',
    'Last week my fatigue was 9',
    'It might be a 9 later',
  ])('never saves a historical or hypothetical number: %s', (text) => {
    expect(extractCurrentFatigueScore(text, awaiting)).toBeNull();
    expect(extractCurrentFatigueScore(text, ordinary)).toBeNull();
  });

  it.each([
    '2 recipes please',
    'about 5 minutes is all I have',
    'I have 3 appointments this week',
    "I'm tired of the 3 appointments",
    'can I have 2 eggs',
    'it is 4pm and I am hungry',
    'my fatigue lasted 3 days',
  ])('never treats a quantity or time as a fatigue score: %s', (text) => {
    expect(extractCurrentFatigueScore(text, awaiting)).toBeNull();
    expect(extractCurrentFatigueScore(text, ordinary)).toBeNull();
  });

  it.each([
    'The soup was 8 out of 10',
    'I would rate that recipe 9/10',
    '7',
    'Something to eat and one movement please',
  ])('does not read ratings or bare numbers outside a check-in: %s', (text) => {
    expect(extractCurrentFatigueScore(text, ordinary)).toBeNull();
  });
});

describe('catalogue intent and pivots', () => {
  it('recognises food and movement requests and their counts', () => {
    expect(parseCatalogueRequest('Something to eat and one movement please')).toMatchObject({
      wantsMovement: true,
      wantsRecipe: true,
      movementCount: 1,
    });
    expect(parseCatalogueRequest('Could you give me two recipes?')).toMatchObject({ wantsRecipe: true, recipeCount: 2 });
  });

  it('does not treat venting about food as a request', () => {
    expect(parseCatalogueRequest("I can't eat much today and I'm fed up")).toMatchObject({
      wantsMovement: false,
      wantsRecipe: false,
    });
  });

  it('detects a pivot away from suggestions', () => {
    expect(isTopicPivotToPlainChat('Forget food, I just want to talk')).toBe(true);
    expect(isTopicPivotToPlainChat('Actually, I just want to talk')).toBe(true);
    expect(parseCatalogueRequest('Forget food, I just want to talk')).toMatchObject({ wantsRecipe: false });
  });
});

describe('getSwapExclusions', () => {
  const completed = [
    { role: 'user' as const },
    {
      role: 'model' as const,
      recommendations: [
        { kind: 'movement' as const, id: '16' },
        { kind: 'recipe' as const, id: '10' },
      ],
    },
    { role: 'model' as const, isInterrupted: true, recommendations: [{ kind: 'movement' as const, id: '99' }] },
    { role: 'model' as const, recommendations: [{ kind: 'movement' as const, id: '17' }] },
  ];

  it('excludes only the requested domain from completed turns', () => {
    expect(getSwapExclusions('Another movement please', completed)).toEqual({
      excludedMovementIds: ['16', '17'],
      excludedRecipeIds: [],
    });
    expect(getSwapExclusions('A different recipe', completed)).toEqual({
      excludedMovementIds: [],
      excludedRecipeIds: ['10'],
    });
  });

  it('uses the last shown domains for a generic "something else"', () => {
    expect(getSwapExclusions('Something else please', completed)).toEqual({
      excludedMovementIds: ['16', '17'],
      excludedRecipeIds: [],
    });
    expect(isCatalogueRequest('Something else please', completed)).toBe(true);
  });

  it('sends no exclusions for a fresh request or an explicit revisit', () => {
    expect(getSwapExclusions('One movement please', completed)).toEqual({ excludedMovementIds: [], excludedRecipeIds: [] });
    expect(getSwapExclusions('Can I see that other movement again?', completed)).toEqual({
      excludedMovementIds: [],
      excludedRecipeIds: [],
    });
  });
});

describe('review hardening', () => {
  it.each(['7.5/10', '7.5', 'about 6.5', '1.5'])('rejects a decimal as a score instead of reading part of it: %s', (text) => {
    expect(extractCurrentFatigueScore(text, awaiting)).toBeNull();
    expect(extractCurrentFatigueScore(text, ordinary)).toBeNull();
  });

  it.each([
    'My pain is 8/10',
    'My pain is 8 of 10',
    'My pain is eight out of ten',
    'My pain is about 8',
    'My dizziness is 8/10',
    'The tingling is about 6',
    'nausea: 6',
    'nausea 6/10 today',
    'the soup is 8/10',
  ])(
    'does not save a rating of something else as fatigue, even mid check-in: %s',
    (text) => {
      expect(extractCurrentFatigueScore(text, awaiting)).toBeNull();
    },
  );

  it('still accepts a fatigue statement next to another rating', () => {
    expect(extractCurrentFatigueScore('My fatigue is 6, pain is 8/10', awaiting)).toBe(6);
    expect(extractCurrentFatigueScore('My fatigue is 6, my pain is about 8', awaiting)).toBe(6);
    expect(extractCurrentFatigueScore('7', awaiting)).toBe(7);
    expect(extractCurrentFatigueScore('About a 7, and no dairy', awaiting)).toBe(7);
    expect(extractCurrentFatigueScore('My fatigue is about 6', awaiting)).toBe(6);
    // Energy runs the other way to fatigue, so it is never read as a fatigue score.
    expect(extractCurrentFatigueScore('My energy is a 4', awaiting)).toBeNull();
  });

  it.each(["I'm tired of cooking, but that soup is 8/10", "I'm fine, the walk was hard, effort 2/10"])(
    'requires the feeling word right before "N/10" in ordinary chat: %s',
    (text) => {
      expect(extractCurrentFatigueScore(text, ordinary)).toBeNull();
    },
  );

  it.each(["I'm a 2/10 cook", "I'm about a 3/10 runner"])('rejects a rating followed by the thing being rated: %s', (text) => {
    expect(extractCurrentFatigueScore(text, ordinary)).toBeNull();
  });

  it.each(['7.5', '6,5/10', '11/10', 'about 7.5'])('flags a number answer that is not a whole 0–10 score: %s', (text) => {
    expect(isUnusableScoreAnswer(text)).toBe(true);
  });

  it.each(['7', 'something to eat', 'I had 2.5 hours sleep'])('does not flag other replies: %s', (text) => {
    expect(isUnusableScoreAnswer(text)).toBe(false);
  });

  it.each(['Feeling 7/10 today', "I'm about a 6/10", 'Exhausted, 8/10'])('keeps genuine "N/10" statements: %s', (text) => {
    expect(extractCurrentFatigueScore(text, ordinary)).not.toBeNull();
  });

  it('does not treat "both"/"each" without food or movement as a request', () => {
    expect(parseCatalogueRequest('Both of my parents are worried').wantsRecipe).toBe(false);
    expect(parseCatalogueRequest('Both of my parents are worried').wantsMovement).toBe(false);
    const options = parseCatalogueRequest('Both my parents are worried about my treatment options');
    expect(options.wantsMovement || options.wantsRecipe).toBe(false);
    const snack = parseCatalogueRequest('Both please, a snack and a stretch');
    expect(snack.wantsMovement && snack.wantsRecipe).toBe(true);
    const each = parseCatalogueRequest('One of each please');
    expect(each.wantsMovement && each.wantsRecipe).toBe(true);
  });

  it.each(["I don't want to eat today", "I don't feel like going for a walk", "I can't really eat much, I don't need food"])(
    'treats negated statements as venting, not requests: %s',
    (text) => {
      const intent = parseCatalogueRequest(text);
      expect(intent.wantsMovement || intent.wantsRecipe).toBe(false);
    },
  );

  it('does not let a bare "again" cancel swap exclusions', () => {
    const shown = [{ role: 'model' as const, recommendations: [{ kind: 'movement' as const, id: '16' }] }];
    expect(getSwapExclusions("Another movement please, I'm tired again", shown).excludedMovementIds).toEqual(['16']);
    expect(getSwapExclusions('Show me the walk again', shown).excludedMovementIds).toEqual([]);
  });

  it.each([
    'I have chest pain and trouble breathing. What should I do?',
    'I fainted this morning',
    'I have a fever of 38.5',
    "I suddenly can't breathe properly",
    'I am gasping for breath. What should I do about my breathing?',
    "I'm struggling for air",
  ])('flags a possible safety concern: %s', (text) => {
    expect(isSafetyConcern(text)).toBe(true);
  });

  it.each(['Something to eat please', 'A gentle breathing exercise please', 'Snack ideas before my hospital appointment?'])(
    'does not flag ordinary requests: %s',
    (text) => {
      expect(isSafetyConcern(text)).toBe(false);
    },
  );

  it.each([
    '-1/10',
    '-2',
    'My fatigue is -1/10',
    'feeling -3/10 today',
    'set my fatigue to -1',
    '−1/10',
    '−2',
    'My fatigue is −1/10',
    'feeling −3/10 today',
  ])(
    'never treats a negative number as a valid fatigue score: %s',
    (text) => {
      expect(extractCurrentFatigueScore(text, awaiting)).toBeNull();
      expect(extractCurrentFatigueScore(text, ordinary)).toBeNull();
    },
  );

  it.each([
    '-1/10',
    '-2',
    'about -1',
    '−1/10',
    '−2',
    'My fatigue is -1/10',
    'My fatigue is −1/10',
    'My fatigue is 11',
    'My fatigue is 7.5',
    'My fatigue is 7.5.',
    'My fatigue is 7.5/10',
    'My fatigue is 6,5/10',
    'Set my fatigue to -1',
    'Feeling 11/10 today',
    'Feeling -3/10 today',
    'Feeling −3/10 today',
  ])('flags negative and sentence-form invalid check-in replies as unusable scores: %s', (text) => {
    expect(isUnusableScoreAnswer(text)).toBe(true);
  });

  it.each([
    'My fatigue is 7',
    'My pain is 11/10',
    'My fatigue lasted 12 days',
    'my fatigue lasted 12.5 hours',
    'fatigue: 12.5 hours after treatment',
    'Yesterday my fatigue was 11',
  ])('does not misclassify valid or unrelated sentences as unusable scores: %s', (text) => {
    expect(isUnusableScoreAnswer(text)).toBe(false);
  });

  it('still accepts a separator hyphen before a positive score', () => {
    expect(extractCurrentFatigueScore('fatigue - 7', ordinary)).toBe(7);
    expect(extractCurrentFatigueScore('tiredness - 6/10', ordinary)).toBe(6);
  });
});
