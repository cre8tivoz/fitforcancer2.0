import type { Movement } from '../types';
import supportedBalancePracticeImage from '../media/exercises/supported-balance-practice.webp';
import seatedHamstringStretchImage from '../media/exercises/seated-hamstring-stretch.webp';

const movementImageOverrides: Record<string, string> = {
  '15': supportedBalancePracticeImage,
  '21': seatedHamstringStretchImage,
};

export const getMovementImage = (movement: Movement): string | undefined =>
  movement.imageUrl ?? movementImageOverrides[movement.id];

// These images are step-by-step strips (3–4 frames side by side). Show them
// whole rather than cropped, so no frame is cut in half.
const sequenceImageMovementIds = new Set(['2', '7', '15', '21']);

export const isSequenceImage = (movement: Movement): boolean =>
  sequenceImageMovementIds.has(movement.id);
