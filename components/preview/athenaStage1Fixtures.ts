import {
  AthenaRecommendationRef,
  ChatMessage,
  EnergyHistoryEntry,
} from '../../types';
import {
  deriveRecipeConstraints,
  recommendMovements,
  recommendRecipes,
} from '../../utils/athenaRecommendations';
import { detectFatigueScore, FatigueZone, getFatigueZone } from '../../utils/fatigueScore';

export type Stage1ScenarioId =
  | 'first-visit'
  | 'stale-score'
  | 'vent-only-nov27'
  | 'two-card-reply'
  | 'repeat-fixture'
  | 'changed-fatigue'
  | 'interrupted-reply';

export interface PreviewTurnMessage extends ChatMessage {
  id: string;
  turnFatigueScore?: number | null;
  turnFatigueZone?: FatigueZone | null;
  requiresFatiguePrompt?: boolean;
  isInterrupted?: boolean;
  interruptedUserPrompt?: string;
}

export interface PendingStage1Request {
  turnId: string;
  originalPrompt: string;
  wantsMovement: boolean;
  wantsRecipe: boolean;
  movementCount: number;
  recipeCount: number;
}

export interface PreviewScenarioMeta {
  id: Stage1ScenarioId;
  label: string;
  summary: string;
}

export interface Stage1ScenarioPreset {
  score: number | null;
  zone: FatigueZone | null;
  isStale: boolean;
  staleLabel: string | null;
  hasStartedConversation: boolean;
  messages: PreviewTurnMessage[];
  draft: string;
  pendingRequest: PendingStage1Request | null;
  energyHistory: EnergyHistoryEntry[];
}

export const STAGE1_SCENARIOS: PreviewScenarioMeta[] = [
  {
    id: 'first-visit',
    label: '1. First visit (no score)',
    summary: 'Calm welcome, no gate until needed',
  },
  {
    id: 'stale-score',
    label: '2. Returning visit (yesterday 7/10)',
    summary: 'Stale score confirmation or update',
  },
  {
    id: 'vent-only-nov27',
    label: '3. 27 Nov chat only (3/10)',
    summary: 'Plain conversation with zero cards',
  },
  {
    id: 'two-card-reply',
    label: '4a. Two-card reply (7/10)',
    summary: 'One movement and one recipe card',
  },
  {
    id: 'repeat-fixture',
    label: '4b. Six-card walkthrough (7/10)',
    summary: 'Recorded 3-turn repeat fixture',
  },
  {
    id: 'changed-fatigue',
    label: '5. Fatigue changed (7/10 → 4/10)',
    summary: 'Earlier turn kept at 7, new turn at 4',
  },
  {
    id: 'interrupted-reply',
    label: '6. Interrupted reply + draft',
    summary: 'Single retry with draft kept safe',
  },
];

const yesterdayIso = () => new Date(Date.now() - 26 * 60 * 60 * 1000).toISOString();

const makeYesterdayHistory = (score: number): EnergyHistoryEntry[] => [
  {
    id: 1733500000001,
    date: yesterdayIso(),
    score,
    note: '',
  },
];

export const getStage1ScenarioPreset = (scenarioId: Stage1ScenarioId): Stage1ScenarioPreset => {
  switch (scenarioId) {
    case 'first-visit':
      return {
        score: null,
        zone: null,
        isStale: false,
        staleLabel: null,
        hasStartedConversation: false,
        messages: [],
        draft: '',
        pendingRequest: null,
        energyHistory: [],
      };

    case 'stale-score':
      return {
        score: 7,
        zone: '🔴 Red',
        isStale: true,
        staleLabel: 'Last recorded yesterday · 7/10',
        hasStartedConversation: false,
        messages: [],
        draft: '',
        pendingRequest: null,
        energyHistory: makeYesterdayHistory(7),
      };

    case 'vent-only-nov27':
      return {
        score: 3,
        zone: '🟢 Green',
        isStale: false,
        staleLabel: null,
        hasStartedConversation: true,
        draft: '',
        pendingRequest: null,
        energyHistory: [
          { id: 1732670000001, date: new Date().toISOString(), score: 3, note: '' },
        ],
        messages: [
          {
            id: 'nov27-1',
            role: 'user',
            content: 'My fatigue is 3 today, I just want to talk.',
          },
          {
            id: 'nov27-2',
            role: 'model',
            content:
              'I am here to listen. How is your day treating you so far?',
          },
          {
            id: 'nov27-3',
            role: 'user',
            content:
              'It is just frustrating when people see me on a decent afternoon and assume I am completely well again.',
          },
          {
            id: 'nov27-4',
            role: 'model',
            content:
              'That is exhausting to carry on top of treatment itself. Having a steadier afternoon does not erase what your body is managing behind the scenes. Do you want a listening ear, or would you like some words you could use with them?',
          },
          {
            id: 'nov27-5',
            role: 'user',
            content: 'Actually some short words I could say back would help.',
          },
          {
            id: 'nov27-6',
            role: 'model',
            content: [
              'Here are three short lines in different tones — use whichever feels easiest:',
              '',
              '- **Warm and brief:** “Thanks for asking — I look okay today, though treatment still wipes me out pretty quickly.”',
              '- **Clear boundary:** “I am having a steadier hour, which is nice, but my energy is still much lower than usual.”',
              '- **Light deflection:** “Good days are great, even if they come with a shorter battery underneath.”',
            ].join('\n'),
          },
          {
            id: 'nov27-7',
            role: 'user',
            content: 'Those are really helpful, I might try the second one. Thanks Athena, I will head off for now.',
          },
          {
            id: 'nov27-8',
            role: 'model',
            content: 'Take good care today. I am right here whenever you want to pick back up.',
          },
        ],
      };

    case 'two-card-reply':
      return {
        score: 7,
        zone: '🔴 Red',
        isStale: false,
        staleLabel: null,
        hasStartedConversation: true,
        draft: '',
        pendingRequest: null,
        energyHistory: [
          { id: 1733550000001, date: new Date().toISOString(), score: 7, note: '' },
        ],
        messages: [
          {
            id: 'two-1',
            role: 'user',
            content: 'Something to eat and one movement please.',
          },
          {
            id: 'two-2',
            role: 'model',
            turnFatigueScore: 7,
            turnFatigueZone: '🔴 Red',
            content:
              'At 7/10 today, here are two very gentle options already in Fit for Cancer — a slow breathing practice and an easy hydrating cooler.',
            recommendations: [
              { kind: 'movement', id: '16' },
              { kind: 'recipe', id: '10' },
            ],
          },
        ],
      };

    case 'repeat-fixture':
      return {
        score: 7,
        zone: '🔴 Red',
        isStale: false,
        staleLabel: null,
        hasStartedConversation: true,
        draft: '',
        pendingRequest: null,
        energyHistory: [
          { id: 1733560000001, date: new Date().toISOString(), score: 7, note: '' },
        ],
        messages: [
          {
            id: 'rep-1',
            role: 'user',
            content: 'Recommend one recipe and one movement from the app.',
          },
          {
            id: 'rep-2',
            role: 'model',
            turnFatigueScore: 7,
            turnFatigueZone: '🔴 Red',
            content:
              'Here are two low-effort options matched to 7/10 today — slow breathing and a quick hydrating drink.',
            recommendations: [
              { kind: 'movement', id: '16' },
              { kind: 'recipe', id: '10' },
            ],
          },
          {
            id: 'rep-3',
            role: 'user',
            content: 'Another one of each please.',
          },
          {
            id: 'rep-4',
            role: 'model',
            turnFatigueScore: 7,
            turnFatigueZone: '🔴 Red',
            content:
              'Here are two different low-energy choices — gentle ankle mobility and a no-cook shake.',
            recommendations: [
              { kind: 'movement', id: '17' },
              { kind: 'recipe', id: '11' },
            ],
          },
          {
            id: 'rep-5',
            role: 'user',
            content: 'Something else please, still one of each.',
          },
          {
            id: 'rep-6',
            role: 'model',
            turnFatigueScore: 7,
            turnFatigueZone: '🔴 Red',
            content:
              'Here are two fresh options — seated shoulder shrugs and a one-minute yoghurt snack.',
            recommendations: [
              { kind: 'movement', id: '18' },
              { kind: 'recipe', id: '12' },
            ],
          },
        ],
      };

    case 'changed-fatigue':
      return {
        score: 4,
        zone: '🟡 Yellow',
        isStale: false,
        staleLabel: null,
        hasStartedConversation: true,
        draft: '',
        pendingRequest: null,
        energyHistory: [
          { id: 1733570000001, date: new Date().toISOString(), score: 7, note: '' },
          { id: 1733570300002, date: new Date().toISOString(), score: 4, note: '' },
        ],
        messages: [
          {
            id: 'chg-1',
            role: 'user',
            content: 'Something gentle to eat and one movement please.',
          },
          {
            id: 'chg-2',
            role: 'model',
            turnFatigueScore: 7,
            turnFatigueZone: '🔴 Red',
            content:
              'At 7/10, here are two low-battery options to keep things very gentle.',
            recommendations: [
              { kind: 'movement', id: '16' },
              { kind: 'recipe', id: '10' },
            ],
          },
          {
            id: 'chg-3',
            role: 'model',
            content:
              'Got it — I have updated your fatigue to 4/10 (Yellow) for what comes next. Earlier cards stay attached to 7/10.',
          },
          {
            id: 'chg-4',
            role: 'user',
            content: 'What could I try now at 4/10?',
          },
          {
            id: 'chg-5',
            role: 'model',
            turnFatigueScore: 4,
            turnFatigueZone: '🟡 Yellow',
            content:
              'At 4/10 in the Yellow band, a short easy walk and a berry smoothie may feel manageable.',
            recommendations: [
              { kind: 'movement', id: '14' },
              { kind: 'recipe', id: '1' },
            ],
          },
        ],
      };

    case 'interrupted-reply':
      return {
        score: 7,
        zone: '🔴 Red',
        isStale: false,
        staleLabel: null,
        hasStartedConversation: true,
        draft: 'Also no nuts if possible',
        pendingRequest: null,
        energyHistory: [
          { id: 1733580000001, date: new Date().toISOString(), score: 7, note: '' },
        ],
        messages: [
          {
            id: 'int-1',
            role: 'user',
            content: 'Something to eat and one gentle movement please.',
          },
          {
            id: 'int-2',
            role: 'model',
            isInterrupted: true,
            interruptedUserPrompt: 'Something to eat and one gentle movement please.',
            turnFatigueScore: 7,
            turnFatigueZone: '🔴 Red',
            content:
              'The reply was interrupted before Athena finished. Your message is safe — tap Retry when you are ready.',
          },
        ],
      };
  }
};

export const isTopicPivotToPlainChat = (text: string): boolean =>
  /\b(?:forget\s+(?:food|eating|recipes?|movement|exercise|recommendations?)|just\s+(?:want\s+to\s+)?(?:talk|chat)|actually,?\s+i\s+just\s+want\s+to\s+talk|never\s*mind\s+(?:food|eating|movement)|skip\s+(?:the\s+)?(?:food|movement|cards?))\b/i.test(
    text,
  );

const isHistoricalOrHypotheticalScoreMention = (text: string): boolean =>
  /\b(?:yesterday|last\s+(?:night|week|month|time)|earlier|previously|used\s+to|days?\s+ago|tomorrow|next\s+week|if\s+i\s+(?:hit|get|reach|feel|drop)|might\s+be|could\s+be|would\s+be|was\s+(?:at\s+|about\s+|around\s+)?(?:10|[0-9]))\b/i.test(
    text,
  );

export const extractIntentionalCurrentFatigueScore = (
  text: string,
  isPendingScoreReply: boolean,
): number | null => {
  if (!text.trim() || isHistoricalOrHypotheticalScoreMention(text)) {
    return null;
  }

  const standard = detectFatigueScore(text);
  if (standard !== null) return standard;

  if (isPendingScoreReply && !isTopicPivotToPlainChat(text)) {
    const conversationalMatch =
      text.match(
        /^(?:it\s+is\s+|i\s+am\s+|i'm\s+|feeling\s+|maybe\s+|probably\s+|roughly\s+|about\s+|around\s+|say\s+|like\s+|a\s+|an\s+)*(10|[0-9])\b/i,
      ) ??
      text.match(
        /\b(?:it(?:'s|\s+is)|i(?:'m|\s+am)|feeling|about|around|roughly|at)\s+(?:a\s+|an\s+)?(10|[0-9])\b/i,
      );
    if (conversationalMatch) {
      const value = Number.parseInt(conversationalMatch[1], 10);
      if (value >= 0 && value <= 10) return value;
    }
  }

  const explicitUpdateMatch = text.match(
    /\b(?:change|update|set)\s+(?:my\s+)?(?:fatigue|score|energy)\s*(?:to|at)?\s*(10|[0-9])\b/i,
  );
  if (explicitUpdateMatch) {
    const value = Number.parseInt(explicitUpdateMatch[1], 10);
    if (value >= 0 && value <= 10) return value;
  }

  return null;
};

export interface ParsedRequestIntent {
  wantsMovement: boolean;
  wantsRecipe: boolean;
  movementCount: number;
  recipeCount: number;
  isSwap: boolean;
}

export const parseStage1RequestIntent = (text: string): ParsedRequestIntent => {
  const lower = text.toLowerCase();
  if (isTopicPivotToPlainChat(text)) {
    return {
      wantsMovement: false,
      wantsRecipe: false,
      movementCount: 0,
      recipeCount: 0,
      isSwap: false,
    };
  }

  const isEach = /\b(?:one of each|both|each)\b/.test(lower);
  const wantsMovement =
    isEach ||
    /\b(?:movement|exercise|walk|stretch|activity|move|breathing|mobility|strength|balance)\b/.test(
      lower,
    );
  const wantsRecipe =
    isEach ||
    /\b(?:eat|food|recipe|recipes|meal|meals|snack|snacks|drink|smoothie|soup|breakfast|lunch|dinner|nausea|protein)\b/.test(
      lower,
    );

  const isSwap =
    /\b(?:another|different|something else|other|new|already suggested|swap)\b/.test(lower);

  const countFromMatch = (pattern: RegExp, fallback: number): number => {
    const match = lower.match(pattern);
    if (!match) return fallback;
    const raw = match[1];
    if (raw === 'one' || raw === '1') return 1;
    if (raw === 'two' || raw === '2') return 2;
    if (raw === 'three' || raw === '3') return 3;
    return fallback;
  };

  const movementCount = wantsMovement
    ? isEach
      ? 1
      : countFromMatch(/\b(one|two|three|1|2|3)\s+(?:gentle\s+)?(?:movement|exercise|activity)/, 1)
    : 0;
  const recipeCount = wantsRecipe
    ? isEach
      ? 1
      : countFromMatch(/\b(one|two|three|1|2|3)\s+(?:gentle\s+)?(?:recipe|meal|snack|drink|thing to eat)/, 1)
    : 0;

  return { wantsMovement, wantsRecipe, movementCount, recipeCount, isSwap };
};

export const deriveExcludedIdsFromHistory = (messages: readonly PreviewTurnMessage[]) => {
  const excludedMovementIds = new Set<string>();
  const excludedRecipeIds = new Set<string>();

  for (const msg of messages) {
    if (msg.role !== 'model' || msg.isInterrupted || !msg.recommendations) continue;
    for (const ref of msg.recommendations) {
      if (ref.kind === 'movement') excludedMovementIds.add(ref.id);
      if (ref.kind === 'recipe') excludedRecipeIds.add(ref.id);
    }
  }

  return {
    excludedMovementIds: [...excludedMovementIds],
    excludedRecipeIds: [...excludedRecipeIds],
  };
};

export const buildDeterministicPreviewReply = ({
  prompt,
  score,
  history,
  forceSwap = false,
  overrideIntent,
}: {
  prompt: string;
  score: number | null;
  history: readonly PreviewTurnMessage[];
  forceSwap?: boolean;
  overrideIntent?: {
    wantsMovement: boolean;
    wantsRecipe: boolean;
    movementCount: number;
    recipeCount: number;
  };
}): {
  content: string;
  recommendations: AthenaRecommendationRef[];
} => {
  const lower = prompt.toLowerCase();

  if (/\b(?:name|called athena|who is athena)\b/i.test(lower)) {
    return {
      content:
        'Athena is named after the figure in Greek mythology linked with practical wisdom and calm strategy — Fit for Cancer’s companion for manageable choices on lower-energy days.',
      recommendations: [],
    };
  }

  if (/\b(?:thanks|thank you|bye|head off|goodnight|goodbye)\b/i.test(lower)) {
    return {
      content: 'Take good care today. I am right here whenever you want to check back in.',
      recommendations: [],
    };
  }

  if (/\b(?:diary|journal)\b/i.test(lower)) {
    return {
      content:
        'A brief note of fatigue, appetite, or side effects between appointments can make clinic visits easier to recall — though there is no pressure to log more than helps you.',
      recommendations: [],
    };
  }

  if (/\b(?:words|say back|what can i say|how do i tell)\b/i.test(lower)) {
    return {
      content: [
        'Here are three short lines you could borrow in your own words:',
        '',
        '- **Warm:** “Good to catch up — I look alright today, even though treatment still drains my battery quickly.”',
        '- **Direct:** “Having an easier hour does not mean I am back to full strength yet, so I am pacing myself.”',
        '- **Light:** “Steady afternoon on the outside, low battery underneath.”',
      ].join('\n'),
      recommendations: [],
    };
  }

  if (isTopicPivotToPlainChat(prompt)) {
    return {
      content:
        'Of course — no food or movement cards right now. What is on your mind today?',
      recommendations: [],
    };
  }

  const intent = overrideIntent
    ? { ...overrideIntent, isSwap: forceSwap }
    : parseStage1RequestIntent(prompt);

  if (!intent.wantsMovement && !intent.wantsRecipe) {
    return {
      content:
        'I hear you. Treatment days can carry a lot at once. Tell me as much or as little as you want, or let me know if food or gentle movement would help later.',
      recommendations: [],
    };
  }

  if (score === null) {
    return {
      content:
        'How is your fatigue today on a 0–10 scale (where 0 is no fatigue and 10 is the worst fatigue)? You can tap a number, tell me in your message, or skip and browse the libraries.',
      recommendations: [],
    };
  }

  const zone = getFatigueZone(score);
  const { excludedMovementIds, excludedRecipeIds } = deriveExcludedIdsFromHistory(history);
  const movementExclusions =
    intent.wantsMovement && (intent.isSwap || forceSwap) ? excludedMovementIds : [];
  const recipeExclusions =
    intent.wantsRecipe && (intent.isSwap || forceSwap) ? excludedRecipeIds : [];

  const userHistory = [...history.filter((m) => m.role === 'user').map((m) => ({ role: 'user', content: m.content })), { role: 'user', content: prompt }];
  const constraints = deriveRecipeConstraints(userHistory);

  const recommendations: AthenaRecommendationRef[] = [];
  const parts: string[] = [];

  if (intent.wantsMovement) {
    const movResult = recommendMovements(zone, 'any', intent.movementCount || 1, movementExclusions);
    if (movResult.status === 'ok' && movResult.items.length > 0) {
      for (const item of movResult.items) {
        recommendations.push({ kind: 'movement', id: item.id });
      }
      parts.push(
        movResult.items.map((item) => `**${item.title}** (${item.duration})`).join(', '),
      );
    } else if (movResult.status === 'no_new_results') {
      parts.push('all movement options in this energy band have already been shown in this chat');
    }
  }

  if (intent.wantsRecipe) {
    const recResult = recommendRecipes(zone, 'any', intent.recipeCount || 1, recipeExclusions, constraints);
    if (recResult.status === 'ok' && recResult.items.length > 0) {
      for (const item of recResult.items) {
        recommendations.push({ kind: 'recipe', id: item.id });
      }
      parts.push(
        recResult.items.map((item) => `**${item.title}** (${item.prepTime} prep)`).join(', '),
      );
    } else if (recResult.status === 'no_new_results') {
      parts.push('all matching recipes in this energy band have already been suggested');
    } else if (recResult.status === 'no_suitable_results') {
      parts.push('no recipe in this energy band fits those food constraints cleanly');
    }
  }

  const constraintNote =
    constraints.excludedAllergens && constraints.excludedAllergens.length > 0
      ? ` (keeping clear of ${constraints.excludedAllergens.map((a) => (a === 'milk' ? 'dairy' : a)).join(', ')})`
      : '';

  if (recommendations.length === 0) {
    return {
      content: `At ${score}/10${constraintNote}: ${parts.join(' and ')}. You can open Food or Movement to browse the full catalogue, or ask to revisit an earlier option.`,
      recommendations: [],
    };
  }

  return {
    content: `At ${score}/10${constraintNote}, here is what fits best from Fit for Cancer right now: ${parts.join(' and ')}. Open either card to read the steps and safety notes.`,
    recommendations,
  };
};
