import type { CancerTypeOption } from '../types';

export const CANCER_TYPE_OPTIONS: ReadonlyArray<{ value: CancerTypeOption; label: string }> = [
  { value: 'bowel', label: 'Bowel' },
  { value: 'melanoma', label: 'Melanoma' },
  { value: 'breast', label: 'Breast' },
  { value: 'prostate', label: 'Prostate' },
  { value: 'lung', label: 'Lung' },
  { value: 'blood_myeloma', label: 'Blood/Myeloma' },
  { value: 'other', label: 'Other / Prefer not to say' },
];

export const CANCER_TYPE_LABELS: Record<CancerTypeOption, string> = {
  bowel: 'Bowel',
  melanoma: 'Melanoma',
  breast: 'Breast',
  prostate: 'Prostate',
  lung: 'Lung',
  blood_myeloma: 'Blood/Myeloma',
  other: 'Other / Prefer not to say',
};

/**
 * Picks up a cancer type mentioned in free-text chat so Athena can tailor
 * context automatically when no cancer type has been chosen yet.
 */
export const detectCancerTypeFromText = (text: string): CancerTypeOption | undefined => {
  const normalizedText = text.toLowerCase();

  if (normalizedText.includes('myeloma') || normalizedText.includes('blood cancer')) return 'blood_myeloma';
  if (
    normalizedText.includes('bowel cancer') ||
    normalizedText.includes('colorectal cancer') ||
    normalizedText.includes('colon cancer')
  ) {
    return 'bowel';
  }
  if (normalizedText.includes('melanoma')) return 'melanoma';
  if (normalizedText.includes('breast cancer')) return 'breast';
  if (normalizedText.includes('prostate cancer')) return 'prostate';
  if (normalizedText.includes('lung cancer')) return 'lung';

  return undefined;
};
