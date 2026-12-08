import type React from 'react';

/**
 * Keyboard behaviour for a row of pill buttons marked role="radiogroup":
 * arrow keys (and Home/End) move to the next option and select it, and the
 * whole group is a single Tab stop (see radioTabIndex).
 */
export const handleRadioGroupKeyDown = (event: React.KeyboardEvent<HTMLElement>) => {
  const step =
    event.key === 'ArrowRight' || event.key === 'ArrowDown'
      ? 1
      : event.key === 'ArrowLeft' || event.key === 'ArrowUp'
        ? -1
        : 0;
  if (!step && event.key !== 'Home' && event.key !== 'End') return;

  const radios = Array.from(event.currentTarget.querySelectorAll<HTMLElement>('[role="radio"]'));
  if (radios.length === 0) return;
  const current = radios.indexOf(document.activeElement as HTMLElement);

  let next: number;
  if (event.key === 'Home') next = 0;
  else if (event.key === 'End') next = radios.length - 1;
  else if (current === -1) next = 0;
  else next = (current + step + radios.length) % radios.length;

  event.preventDefault();
  const target = radios[next];
  target.focus();
  // Select it unless it is already selected: clicking a selected option
  // toggles some filters back off.
  if (target.getAttribute('aria-checked') !== 'true') target.click();
};

/** Only the checked option (or the first, when none is checked) is a Tab stop. */
export const radioTabIndex = (isChecked: boolean, index: number, checkedIndex: number): 0 | -1 =>
  isChecked || (checkedIndex === -1 && index === 0) ? 0 : -1;
