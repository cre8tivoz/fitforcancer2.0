import type { AthenaRecommendationRef } from '../types';

/**
 * Deterministic, client-side reading of a single chat turn.
 *
 * These helpers decide three things without asking the model:
 *  1. whether a message states the person's *current* fatigue score
 *     (and only then may it be written to the Energy Bank);
 *  2. whether a message asks for catalogue food/movement (which needs a fresh
 *     score) or pivots away from it;
 *  3. whether a follow-up is a swap ("another movement") whose previously
 *     shown IDs must be excluded deterministically.
 *
 * They are intentionally conservative: when unsure, they return "no score" or
 * "no swap" so a number in ordinary conversation is never saved as fatigue.
 */

const HEDGE = String.raw`(?:it\s+is|it's|its|i\s+am|i'm|im|feeling|feel\s+like|maybe|probably|roughly|about|around|say|like|honestly|hmm+|um+|uh+|ok(?:ay)?|well|so|a|an|at)`;

// A number immediately followed by one of these is a quantity, time, dose or
// ordinal — never a fatigue score ("2 recipes", "5 minutes", "3 appointments").
const NON_SCORE_UNIT = new RegExp(
  String.raw`^\s*(?:-|–)?\s*(?:min(?:ute)?s?|mins?|hours?|hrs?|h\b|days?|weeks?|wks?|months?|years?|yrs?|recipes?|meals?|snacks?|drinks?|movements?|exercises?|options?|ideas?|cards?|items?|things?|times?|steps?|reps?|sets?|kg|kilos?|g\b|grams?|ml|litres?|liters?|cups?|glasses?|serves?|servings?|portions?|people|kids|children|pm\b|am\b|o'?clock|th\b|st\b|nd\b|rd\b|%|percent|km|k\b|metres?|meters?|pills?|tablets?|doses?|mg\b|cycles?|rounds?|sessions?|appointments?|treatments?|infusions?|nights?|hours?|lbs?|pounds?|dollars?|bucks?|:\d)`,
  'i',
);

const OUT_OF_TEN = String.raw`\s*(?:\/\s*10|out\s+of\s+(?:10|ten)|of\s+10)`;

const isHistoricalOrHypothetical = (text: string): boolean =>
  /\b(?:yesterday|last\s+(?:night|week|month|time|cycle)|earlier|previously|used\s+to|days?\s+ago|weeks?\s+ago|tomorrow|tonight|next\s+(?:week|time|cycle)|if\s+i\s+(?:hit|get|reach|feel|drop|go)|might\s+be|could\s+be|would\s+be|will\s+be|gonna\s+be|was\s+(?:at\s+|about\s+|around\s+|a\s+)?(?:10|[0-9])|were\s+(?:10|[0-9])|had\s+been)\b/i.test(
    text,
  );

const toScore = (raw: string | undefined): number | null => {
  if (raw === undefined) return null;
  const lower = raw.toLowerCase();
  const words: Record<string, number> = {
    zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5,
    six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  };
  const value = lower in words ? words[lower] : Number.parseInt(lower, 10);
  return Number.isInteger(value) && value >= 0 && value <= 10 ? value : null;
};

const NUMBER = String.raw`(10|[0-9]|zero|one|two|three|four|five|six|seven|eight|nine|ten)`;

/** True when the characters after a matched number make it a quantity, not a score. */
const followedByUnit = (text: string, endIndex: number): boolean => NON_SCORE_UNIT.test(text.slice(endIndex));

const firstAcceptedMatch = (text: string, pattern: RegExp): number | null => {
  const flags = pattern.flags.includes('g') ? pattern.flags : `${pattern.flags}g`;
  const globalPattern = new RegExp(pattern.source, flags);
  for (const match of text.matchAll(globalPattern)) {
    const raw = match[1];
    const end = (match.index ?? 0) + match[0].length;
    // Only an explicit "/10" or "out of 10" escapes the unit guard.
    const hasOutOfTen = new RegExp(`${OUT_OF_TEN}\\s*$`, 'i').test(match[0]);
    if (!hasOutOfTen && followedByUnit(text, end)) continue;
    const score = toScore(raw);
    if (score !== null) return score;
  }
  return null;
};

export interface FatigueScoreOptions {
  /** Athena has just asked "how is your fatigue?" and is waiting for an answer. */
  awaitingScore: boolean;
}

/**
 * Returns the person's current fatigue score only when the message clearly
 * states it. Historical ("I was 8 yesterday"), hypothetical ("if I hit 9"),
 * and quantity numbers ("2 recipes", "about 5 minutes") always return null.
 */
export const extractCurrentFatigueScore = (
  text: string,
  { awaitingScore }: FatigueScoreOptions,
): number | null => {
  const trimmed = text.trim();
  if (!trimmed || isHistoricalOrHypothetical(trimmed)) return null;

  // 1. Explicit request to change the score: "set my fatigue to 6".
  const explicitUpdate = firstAcceptedMatch(
    trimmed,
    new RegExp(
      String.raw`\b(?:change|update|set|make)\s+(?:my\s+)?(?:fatigue|fatigue\s+score|score|check-?in)\s*(?:to|at|as)?\s*${NUMBER}\b(?:${OUT_OF_TEN})?`,
      'i',
    ),
  );
  if (explicitUpdate !== null) return explicitUpdate;

  // 2. Fatigue-anchored statement: "my fatigue is about a 6", "tiredness 7/10".
  const anchored = firstAcceptedMatch(
    trimmed,
    new RegExp(
      String.raw`\b(?:fatigue|tiredness|exhaustion)(?:\s+(?:level|score))?(?:'s|\s+is|\s+feels|\s+at|\s+sits\s+at|\s*[:=–-])?\s*(?:(?:about|around|roughly|maybe|probably|like|at|a|an|right\s+now|today|now)\s+)*${NUMBER}\b(?:${OUT_OF_TEN})?`,
      'i',
    ),
  );
  if (anchored !== null) return anchored;

  if (!awaitingScore) {
    // 3. Outside a check-in, "N/10" counts only in a sentence about how the
    // person feels ("feeling 7/10 today"), never a rating of something else.
    if (/\b(?:i'm|i\s+am|im|feeling|feel|tired|exhausted|wiped|drained|fatigued)\b/i.test(trimmed)) {
      const rated = firstAcceptedMatch(trimmed, new RegExp(String.raw`\b${NUMBER}${OUT_OF_TEN}\b`, 'i'));
      if (rated !== null) return rated;
    }
    return null;
  }

  // 4. Awaiting a score: "7", "7/10", "about a 7, and no dairy", "I'm a 4".
  const outOfTen = firstAcceptedMatch(trimmed, new RegExp(String.raw`\b${NUMBER}${OUT_OF_TEN}\b`, 'i'));
  if (outOfTen !== null) return outOfTen;

  const leading = trimmed.match(
    new RegExp(String.raw`^(?:${HEDGE}[\s,]+)*${NUMBER}(?=\s*(?:$|[,.!;)]|\s+(?:and|but|though|today|now|right\s+now|i\s+think|ish)\b|-?ish\b))`, 'i'),
  );
  if (leading) {
    const end = (leading.index ?? 0) + leading[0].length;
    if (!followedByUnit(trimmed, end)) {
      const score = toScore(leading[1]);
      if (score !== null) return score;
    }
  }

  const inline = firstAcceptedMatch(
    trimmed,
    new RegExp(
      String.raw`\b(?:it's|it\s+is|i'm|i\s+am|im|feeling|feel\s+like|about|around|roughly|probably|maybe)\s+(?:(?:about|around|a|an|like|maybe|probably)\s+)*${NUMBER}(?=\s*(?:$|[,.!;)]|\s+(?:and|but|though|today|now|right\s+now|i\s+think)\b|-?ish\b))`,
      'i',
    ),
  );
  return inline;
};

/** "Forget food, I just want to talk" — drop any held catalogue request. */
export const isTopicPivotToPlainChat = (text: string): boolean =>
  /\b(?:forget\s+(?:about\s+)?(?:the\s+)?(?:food|eating|recipes?|meals?|movement|movements|exercise|exercises|recommendations?|cards?|it|that)|just\s+(?:want\s+to\s+|wanna\s+|like\s+to\s+)?(?:talk|chat|vent)|actually,?\s+i\s+just\s+want\s+to\s+talk|never\s*mind\s+(?:the\s+)?(?:food|eating|movement|exercise|that)|skip\s+(?:the\s+)?(?:food|movement|exercise|cards?|suggestions?)|no\s+(?:more\s+)?(?:cards|suggestions|recommendations)\b)/i.test(
    text,
  );

export interface CatalogueRequestIntent {
  wantsMovement: boolean;
  wantsRecipe: boolean;
  movementCount: number;
  recipeCount: number;
  /** "another", "different", "something else", "already suggested". */
  isSwap: boolean;
  /** "that one again", "go back to the walk" — re-admit earlier items. */
  isRevisit: boolean;
}

const countFrom = (lower: string, pattern: RegExp): number => {
  const match = lower.match(pattern);
  if (!match) return 1;
  const value = toScore(match[1]);
  return value !== null && value >= 1 && value <= 3 ? value : 1;
};

export const parseCatalogueRequest = (text: string): CatalogueRequestIntent => {
  const lower = text.toLowerCase();
  const none: CatalogueRequestIntent = {
    wantsMovement: false,
    wantsRecipe: false,
    movementCount: 0,
    recipeCount: 0,
    isSwap: false,
    isRevisit: false,
  };
  if (isTopicPivotToPlainChat(text)) return none;

  const isEach = /\b(?:one of each|both|each)\b/.test(lower);
  const isSwap =
    /\b(?:another|different|something\s+else|other\s+(?:one|option|idea)|new\s+(?:one|option|idea)|already\s+(?:suggested|shown|had)|swap|instead)\b/.test(lower);
  const isRevisit =
    /\b(?:again|go\s+back\s+to|revisit|the\s+same\s+one|that\s+one\s+again|show\s+me\s+that\s+again|earlier\s+one)\b/.test(lower);

  const mentionsMovement =
    /\b(?:movements?|exercises?|walk(?:ing)?|stretch(?:es|ing)?|activity|activities|move|breathing|mobility|strength|balance|workout)\b/.test(lower);
  const mentionsRecipe =
    /\b(?:eat|food|recipes?|meals?|snacks?|drinks?|smoothies?|soups?|breakfast|lunch|dinner|protein|cook|cooking)\b/.test(lower);

  // Venting about food or movement ("I can't eat much today") is not a
  // catalogue request; asking for one is.
  const isRequest =
    text.includes('?') ||
    /\b(?:want|wanna|need|like|give|suggest|recommend|show|find|ideas?|options?|something|what\s+(?:can|could|should)\s+i|could\s+you|can\s+you|please|help\s+(?:me\s+)?with|another|different|one|two|three|more|swap|instead)\b/.test(lower);
  const wantsMovement = isEach || (mentionsMovement && isRequest);
  const wantsRecipe = isEach || (mentionsRecipe && isRequest);

  return {
    wantsMovement,
    wantsRecipe,
    movementCount: wantsMovement
      ? isEach
        ? 1
        : countFrom(lower, /\b(one|two|three|1|2|3)\s+(?:more\s+|gentle\s+|easy\s+|short\s+)?(?:movements?|exercises?|activit(?:y|ies)|stretch(?:es)?)/)
      : 0,
    recipeCount: wantsRecipe
      ? isEach
        ? 1
        : countFrom(lower, /\b(one|two|three|1|2|3)\s+(?:more\s+|gentle\s+|easy\s+|quick\s+)?(?:recipes?|meals?|snacks?|drinks?|things?\s+to\s+eat)/)
      : 0,
    isSwap,
    isRevisit,
  };
};

export interface ExcludedRecommendationIds {
  excludedMovementIds: string[];
  excludedRecipeIds: string[];
}

interface MessageWithRecommendations {
  role: 'user' | 'model';
  recommendations?: AthenaRecommendationRef[];
  isInterrupted?: boolean;
}

/** IDs already shown in completed (not interrupted) turns of this session. */
export const deriveExcludedIds = (
  messages: readonly MessageWithRecommendations[],
): ExcludedRecommendationIds => {
  const movement = new Set<string>();
  const recipe = new Set<string>();
  for (const message of messages) {
    if (message.role !== 'model' || message.isInterrupted || !message.recommendations) continue;
    for (const ref of message.recommendations) {
      if (ref.kind === 'movement') movement.add(ref.id);
      if (ref.kind === 'recipe') recipe.add(ref.id);
    }
  }
  return { excludedMovementIds: [...movement], excludedRecipeIds: [...recipe] };
};

/**
 * Exclusions to send with this turn. Only a swap request excludes, only in the
 * requested domain ("another movement" leaves the recipe alone), and a
 * revisit request re-admits everything.
 */
export const getSwapExclusions = (
  text: string,
  completedMessages: readonly MessageWithRecommendations[],
): ExcludedRecommendationIds => {
  const intent = parseCatalogueRequest(text);
  if (!intent.isSwap || intent.isRevisit) return { excludedMovementIds: [], excludedRecipeIds: [] };

  const all = deriveExcludedIds(completedMessages);
  // "Something else" with no domain: swap whichever domains were last shown.
  if (!intent.wantsMovement && !intent.wantsRecipe) {
    const lastWithCards = [...completedMessages]
      .reverse()
      .find((message) => message.role === 'model' && !message.isInterrupted && message.recommendations?.length);
    const kinds = new Set(lastWithCards?.recommendations?.map((ref) => ref.kind) ?? []);
    return {
      excludedMovementIds: kinds.has('movement') ? all.excludedMovementIds : [],
      excludedRecipeIds: kinds.has('recipe') ? all.excludedRecipeIds : [],
    };
  }
  return {
    excludedMovementIds: intent.wantsMovement ? all.excludedMovementIds : [],
    excludedRecipeIds: intent.wantsRecipe ? all.excludedRecipeIds : [],
  };
};

/** A swap with no stated domain still asks for catalogue items. */
export const isCatalogueRequest = (text: string, completedMessages: readonly MessageWithRecommendations[]): boolean => {
  const intent = parseCatalogueRequest(text);
  if (intent.wantsMovement || intent.wantsRecipe) return true;
  if (!intent.isSwap) return false;
  const swap = getSwapExclusions(text, completedMessages);
  return swap.excludedMovementIds.length > 0 || swap.excludedRecipeIds.length > 0;
};
