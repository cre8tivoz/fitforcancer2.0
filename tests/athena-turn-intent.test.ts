import { describe, expect, it } from 'vitest';
import {
  extractCurrentFatigueScore,
  getSwapExclusions,
  isCatalogueRequest,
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
