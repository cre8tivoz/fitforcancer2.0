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

const MINUS_SIGN = String.raw`[-\u2212\uFF0D]`;

// A whole numeric token only: "7.5/10", "1.5" or "-1/10" (including Unicode minus) never yields a positive suffix.
const NUMBER = String.raw`(?<![\d.,\-\u2212\uFF0D])(10|[0-9]|zero|one|two|three|four|five|six|seven|eight|nine|ten)(?![.,]\d)`;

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

// "My pain is 8/10", "pain is 8 of 10", "nausea six out of ten", "the soup is
// 8/10": a rating of something other than fatigue, in every score format the
// parser accepts.
const OTHER_RATED_THING = String.raw`\b(?:pain|ache|aches|nausea|nauseous|sick|anxiety|anxious|stress|stressed|mood|sleep|appetite|hunger|breath(?:lessness)?|soreness|sore|headache|discomfort|worry|worried|depression|low\s+mood|dizziness|dizzy|numbness|tingling|neuropathy|cough|itch(?:ing|iness)?|swelling|constipation|diarrho?ea|vomiting|soup|meal|food|recipe|movie|film|book|show|day|week|effort|workout|walk|class)\b`;

const ratesSomethingElse = (text: string): boolean =>
  new RegExp(String.raw`${OTHER_RATED_THING}[^.!?,;]{0,20}?(?:\b(?:is|was|at|about|around|of|feels?|sits\s+at)\b|[:=–-])?\s*(?:a\s+|an\s+)?${NUMBER}${OUT_OF_TEN}`, 'i').test(text) ||
  // A bare number straight after another symptom or item ("my pain is about
  // 8", "nausea: 6") rates that thing too.
  new RegExp(String.raw`${OTHER_RATED_THING}(?:\s+(?:is|was|at|feels?|sits\s+at|level|score))?(?:\s*[:=–-])?\s+(?:(?:about|around|roughly|maybe|probably|like|a|an|at)\s+)*${NUMBER}\b`, 'i').test(text) ||
  // Any other named thing, listed or not: "my dizziness is 8/10", "the
  // tingling is about 6". Only fatigue words may be rated this way.
  new RegExp(String.raw`\b(?:my|the|this|that)\s+(?!(?:fatigue|tiredness|exhaustion|score|level|check-?in)\b)[a-z][a-z'-]+(?:\s+(?:level|score))?\s+(?:is|was|feels?|sits\s+at|at)\s+(?:(?:about|around|roughly|maybe|probably|like|a|an|at)\s+)*${NUMBER}\b`, 'i').test(text);

// After "N/10" in ordinary chat, only time words, hedges or the end of the
// clause may follow. "I'm a 2/10 cook" rates something else.
const NOT_RATING_A_NOUN = String.raw`(?!\s+(?!(?:today|now|right\s+now|at\s+the\s+moment|this\s+(?:morning|afternoon|evening)|tonight|tbh|honestly|i\s+think|ish|and|but|so|though|thanks|thank|please|fatigue|tired(?:ness)?)\b)[a-z])`;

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
    // The feeling words must sit directly before the number, with nothing else
    // in between ("feeling 7/10", "I'm about a 6/10", "tired, 8/10"), so "I'm
    // tired of cooking, but that soup is 8/10" is not a check-in. Nor is "I'm a
    // 2/10 cook": a noun after the rating names what is being rated.
    if (ratesSomethingElse(trimmed)) return null;
    const rated = firstAcceptedMatch(
      trimmed,
      new RegExp(
        String.raw`\b(?:i'm|i\s+am|im|feeling|feel|i\s+feel|tired|exhausted|wiped(?:\s+out)?|drained|fatigued)(?:\s*[,:–-])?\s+(?:(?:about|around|like|maybe|probably|roughly|honestly|at|a|an|today|now|right\s+now)\s+)*${NUMBER}${OUT_OF_TEN}\b${NOT_RATING_A_NOUN}`,
        'i',
      ),
    );
    return rated;
  }

  // 4. Awaiting a score: "7", "7/10", "about a 7, and no dairy", "I'm a 4".
  // A rating of another symptom or item ("my pain is 8/10") is not an answer.
  if (ratesSomethingElse(trimmed)) return null;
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

/**
 * A message that may describe a safety concern (new chest pain, trouble
 * breathing, fainting, fever, bleeding…). These go straight to Athena's
 * safety guidance as ordinary chat: never held behind a fatigue check-in and
 * never answered with catalogue cards.
 */
export const isSafetyConcern = (text: string): boolean =>
  /\b(?:chest\s+(?:pain|pains|tightness|pressure|hurts?)|(?:trouble|difficulty|hard|struggling|can'?t|cannot|unable\s+to)\s+(?:to\s+)?breath(?:e|ing)|(?:severe(?:ly)?|sudden(?:ly)?|new|worse|worsening|very)\s+(?:short(?:ness)?\s+of\s+breath|breathless(?:ness)?)|can'?t\s+(?:catch|get)\s+my\s+breath|gasping|(?:struggling|fighting)\s+for\s+(?:breath|air)|choking|(?:lips|face)\s+(?:are\s+|is\s+)?(?:turning\s+)?blue|fainted|fainting|feel(?:ing)?\s+faint|passed\s+out|blacked\s+out|collaps(?:e|ed|ing)|fever|high\s+temperature|temperature\s+of|shivering|rigou?rs|bleeding|blood\s+in|coughing\s+(?:up\s+)?blood|vomiting\s+blood|severe\s+(?:pain|headache|dizziness|diarrho?ea|vomiting)|sudden\s+(?:swelling|weakness|numbness|confusion)|seizure|emergency|ambulance|000\b|suicid\w*|kill\s+myself|self[-\s]?harm)\b/i.test(
    text,
  );

const RAW_NUMERIC = String.raw`(?<![\d.,\-\u2212\uFF0D])(${MINUS_SIGN}?\d+(?:[.,]\d+)?)(?!(?:[.,]\d|\d))`;

const isInvalidScoreToken = (raw: string): boolean =>
  toScore(raw) === null || /[.,\-\u2212\uFF0D]/.test(raw);

/**
 * A reply to "how is your fatigue?" that gives a score-like number which is not
 * a usable whole 0–10 value ("7.5", "6,5/10", "11/10", "−1/10", "My fatigue is 11").
 * The caller asks again for a whole number instead of treating it as chat.
 */
export const isUnusableScoreAnswer = (text: string): boolean => {
  const trimmed = text.trim();
  if (!trimmed || isHistoricalOrHypothetical(trimmed)) return false;
  if (extractCurrentFatigueScore(trimmed, { awaitingScore: true }) !== null) return false;

  const bareMatch = trimmed.match(
    new RegExp(
      String.raw`^(?:(?:about|around|maybe|probably|roughly|like|i'?m|i\s+am|a|an)\s+)*${RAW_NUMERIC}(?:${OUT_OF_TEN})?\s*[.!]?\s*$`,
      'i',
    ),
  );
  if (bareMatch) return isInvalidScoreToken(bareMatch[1]);

  const sentencePatterns: RegExp[] = [
    new RegExp(
      String.raw`\b(?:change|update|set|make)\s+(?:my\s+)?(?:fatigue|fatigue\s+score|score|check-?in)\s*(?:to|at|as)?\s*${RAW_NUMERIC}(?:${OUT_OF_TEN})?(?=\s*(?:$|[,.!;)]|\s+(?:today|now|right\s+now|and|but|though)\b))`,
      'i',
    ),
    new RegExp(
      String.raw`\b(?:fatigue|tiredness|exhaustion)(?:\s+(?:level|score))?(?:'s|\s+is|\s+feels|\s+at|\s+sits\s+at|\s*[:=–-])?\s*(?:(?:about|around|roughly|maybe|probably|like|at|a|an|right\s+now|today|now)\s+)*${RAW_NUMERIC}(?:${OUT_OF_TEN})?(?=\s*(?:$|[,.!;)]|\s+(?:today|now|right\s+now|and|but|though|i\s+think|ish)\b))`,
      'i',
    ),
  ];
  if (!ratesSomethingElse(trimmed)) {
    sentencePatterns.push(
      new RegExp(
        String.raw`\b(?:i'm|i\s+am|im|feeling|feel|i\s+feel|tired|exhausted|wiped(?:\s+out)?|drained|fatigued)(?:\s*[,:–-])?\s+(?:(?:about|around|like|maybe|probably|roughly|honestly|at|a|an|today|now|right\s+now)\s+)*${RAW_NUMERIC}${OUT_OF_TEN}\b${NOT_RATING_A_NOUN}`,
        'i',
      ),
    );
  }

  for (const pattern of sentencePatterns) {
    const globalPattern = new RegExp(pattern.source, pattern.flags.includes('g') ? pattern.flags : `${pattern.flags}g`);
    for (const match of trimmed.matchAll(globalPattern)) {
      const end = (match.index ?? 0) + match[0].length;
      const hasOutOfTen = new RegExp(`${OUT_OF_TEN}\\s*$`, 'i').test(match[0]);
      if (!hasOutOfTen && followedByUnit(trimmed, end)) continue;
      if (isInvalidScoreToken(match[1])) return true;
    }
  }
  return false;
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

  // "One of each" is explicit; a bare "both"/"each" counts only when the
  // message is about food or movement ("both please, a snack and a stretch"),
  // never in "both of my parents are worried" or "...about my treatment
  // options" (generic words like "options" are not catalogue context).
  const isEach =
    /\bone\s+of\s+each\b/.test(lower) ||
    (/\b(?:both|each)\b/.test(lower) && /\b(?:food|eat|recipes?|meals?|snacks?|movements?|exercises?|stretch(?:es)?|activit(?:y|ies))\b/.test(lower));
  const isSwap =
    /\b(?:another|different|something\s+else|other\s+(?:one|option|idea)|new\s+(?:one|option|idea)|already\s+(?:suggested|shown|had)|swap|instead)\b/.test(lower);
  // "Again" re-admits earlier items only when it points at one ("that one
  // again", "show me the walk again"), not "I'm exhausted again".
  const isRevisit =
    /\b(?:go\s+back\s+to|revisit|the\s+same\s+one|earlier\s+one|(?:that|this|it|the\s+\w+)\s+(?:one\s+)?again|(?:show|give|send)\s+(?:me\s+)?(?:that|it|the\s+\w+)(?:\s+\w+)?\s+again)\b/.test(lower);

  const mentionsMovement =
    /\b(?:movements?|exercises?|walk(?:ing)?|stretch(?:es|ing)?|activity|activities|move|breathing|mobility|strength|balance|workout)\b/.test(lower);
  const mentionsRecipe =
    /\b(?:eat|food|recipes?|meals?|snacks?|drinks?|smoothies?|soups?|breakfast|lunch|dinner|protein|cook|cooking)\b/.test(lower);

  // Venting about food or movement ("I can't eat much today") is not a
  // catalogue request; asking for one is.
  // A trigger word right after a negation ("I don't want to eat today",
  // "I don't feel like going for a walk") is venting, not a request.
  const withoutNegatedTriggers = lower.replace(
    /\b(?:don'?t|do\s+not|doesn'?t|can'?t|cannot|can\s+not|won'?t|not|never|no)\s+(?:\w+\s+){0,2}?(?:want|wanna|need|like|feel\s+like)\b/g,
    ' ',
  );
  const isRequest =
    text.includes('?') ||
    /\b(?:want|wanna|need|like|give|suggest|recommend|show|find|ideas?|options?|something|what\s+(?:can|could|should)\s+i|could\s+you|can\s+you|please|help\s+(?:me\s+)?with|another|different|one|two|three|more|swap|instead)\b/.test(withoutNegatedTriggers);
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
