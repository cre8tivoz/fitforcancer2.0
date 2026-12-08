import type { KeyboardEvent } from 'react';

export function handleRadioGroupKeyDown(event: KeyboardEvent<HTMLDivElement>) {
  const forward = event.key === 'ArrowRight' || event.key === 'ArrowDown';
  const backward = event.key === 'ArrowLeft' || event.key === 'ArrowUp';
  if (!forward && !backward) return;

  const radios = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('button[role="radio"]'));
  const index = radios.findIndex((radio) => radio === event.target);
  if (index < 0) return;

  event.preventDefault();
  const next = radios[(index + (forward ? 1 : -1) + radios.length) % radios.length];
  next.focus();
  if (next.getAttribute('aria-checked') !== 'true') next.click();
}
