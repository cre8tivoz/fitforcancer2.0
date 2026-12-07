import { RECIPES } from '../constants';
import { MOVEMENTS } from '../movements';
import { AthenaRecommendationRef, ChatMessage } from '../types';

const formatDate = () =>
  new Intl.DateTimeFormat('en-AU', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' }).format(new Date());

const recommendationExportLines = (recommendation: AthenaRecommendationRef): string[] => {
  if (recommendation.kind === 'movement') {
    const movement = MOVEMENTS.find((item) => item.id === recommendation.id);
    if (!movement) return [];

    return [
      '  [ATHENA RECOMMENDATION — MOVEMENT]',
      `    ${movement.title}`,
      `    Energy zone: ${movement.intensity}`,
      `    Duration: ${movement.duration}`,
      `    Benefit: ${movement.benefit}`,
      `    Safety: ${movement.safetyNote}`,
    ];
  }

  const recipe = RECIPES.find((item) => item.id === recommendation.id);
  if (!recipe) return [];

  return [
    '  [ATHENA RECOMMENDATION — NUTRITION]',
    `    ${recipe.title}`,
    `    Energy zone: ${recipe.fatigueZone}`,
    `    Prep: ${recipe.prepTime}`,
    `    Category: ${recipe.category}`,
    ...(recipe.safetyNote ? [`    Safety: ${recipe.safetyNote}`] : []),
  ];
};

export interface ConversationExportOptions {
  /** Label the file as practice content from the /preview/athena design harness. */
  practice?: boolean;
}

export const PRACTICE_EXPORT_NOTICE = [
  'PRACTICE CONTENT — DESIGN PREVIEW',
  'This transcript comes from the Fit for Cancer design preview (/preview/athena).',
  'Its replies are scripted examples, not real Athena answers or health advice,',
  'and it does not reflect your Energy Bank or saved check-ins.',
];

export const buildConversationExportText = (
  messages: ChatMessage[],
  exportedAt = formatDate(),
  options: ConversationExportOptions = {},
): string => {
  const lines: string[] = [
    options.practice ? 'Fit For Cancer — PRACTICE Conversation Export (design preview)' : 'Fit For Cancer — Conversation Export',
    `Exported: ${exportedAt}`,
    ...(options.practice ? ['', ...PRACTICE_EXPORT_NOTICE] : []),
    '',
    '─'.repeat(60),
    '',
  ];

  for (const msg of messages) {
    const roleLabel = msg.role === 'user' ? 'YOU' : 'ASSISTANT';
    lines.push(`[${roleLabel}]`);
    lines.push('');
    const paragraphs = msg.content.split('\n').filter(Boolean);
    for (const para of paragraphs) lines.push(`  ${para}`);

    const recommendationLines = (msg.recommendations ?? []).flatMap(recommendationExportLines);
    if (recommendationLines.length > 0) {
      lines.push('');
      lines.push(...recommendationLines);
    }

    lines.push('');
    lines.push('─'.repeat(60));
    lines.push('');
  }

  if (options.practice) {
    lines.push('END OF PRACTICE CONTENT — scripted design preview, not health advice.');
  }

  return lines.join('\n');
};

export const exportConversationAsText = (messages: ChatMessage[], options: ConversationExportOptions = {}): void => {
  if (messages.length === 0) return;

  const blob = new Blob([buildConversationExportText(messages, undefined, options)], { type: 'text/plain' });
  const objectUrl = URL.createObjectURL(blob);
  const downloadLink = document.createElement('a');
  downloadLink.href = objectUrl;
  downloadLink.download = options.practice ? 'FitForCancer_PRACTICE_Preview_Conversation.txt' : 'FitForCancer_Conversation.txt';
  downloadLink.style.display = 'none';
  document.body.appendChild(downloadLink);
  downloadLink.click();
  document.body.removeChild(downloadLink);
  URL.revokeObjectURL(objectUrl);
};
