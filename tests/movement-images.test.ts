import { describe, expect, it } from 'vitest';
import { MOVEMENTS } from '../movements';
import { getMovementImage, isSequenceImage } from '../utils/movementImages';

describe('movement step-strip images', () => {
  it('flags only movements that exist and have an image', () => {
    const flagged = MOVEMENTS.filter(isSequenceImage);
    expect(flagged.map((m) => m.id).sort()).toEqual(['15', '2', '21', '7']);
    flagged.forEach((m) => expect(getMovementImage(m)).toBeTruthy());
  });
});
