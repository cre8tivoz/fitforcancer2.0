import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import { AspectRatio } from '@/components/ui/aspect-ratio';
import { Button } from '@/components/ui/button';
import { Item, ItemGroup } from '@/components/ui/item';
import { Menu, MenuItem, MenuPopup, MenuTrigger } from '@/components/ui/menu';
import { Sheet, SheetContent, SheetTitle } from '@/components/ui/sheet';
import { Toggle } from '@/components/ui/toggle';
import { EmptyDescription } from '@/components/ui/empty';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { ZoneDot, zoneFromLegacy } from '@/components/ui/zone-dot';

describe('ui foundation', () => {
  afterEach(cleanup);

  it('renders the default button', () => {
    render(<Button>Save</Button>);
    const button = screen.getByRole('button', { name: 'Save' });
    expect(button).toHaveAttribute('data-slot', 'button');
    expect(button.className).toContain('bg-primary');
  });

  it('never uses chartreuse (primary) as link text', () => {
    render(<Button variant="link">Read more</Button>);
    const link = screen.getByRole('button', { name: 'Read more' });
    expect(link.className).toContain('text-link');
    expect(link.className).not.toContain('text-primary');
  });

  it('moves focus with Up/Down in a vertical toggle group', async () => {
    const user = userEvent.setup();
    render(
      <ToggleGroup orientation="vertical" aria-label="Category">
        <ToggleGroupItem value="a">Soups</ToggleGroupItem>
        <ToggleGroupItem value="b">Snacks</ToggleGroupItem>
      </ToggleGroup>,
    );
    const soups = screen.getByRole('button', { name: 'Soups' });
    soups.focus();
    await user.keyboard('{ArrowDown}');
    expect(screen.getByRole('button', { name: 'Snacks' })).toHaveFocus();
  });

  it('opens a popover on click and closes it with Escape', async () => {
    const user = userEvent.setup();
    render(
      <Popover>
        <PopoverTrigger>Source</PopoverTrigger>
        <PopoverContent>Reference details</PopoverContent>
      </Popover>,
    );
    expect(screen.queryByText('Reference details')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Source' }));
    expect(await screen.findByText('Reference details')).toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(screen.queryByText('Reference details')).not.toBeInTheDocument();
  });

  it('layers popovers above full-screen dialogs (Athena sheet is z-[100])', async () => {
    const user = userEvent.setup();
    render(
      <Popover>
        <PopoverTrigger>Source</PopoverTrigger>
        <PopoverContent>Reference details</PopoverContent>
      </Popover>,
    );
    await user.click(screen.getByRole('button', { name: 'Source' }));
    await screen.findByText('Reference details');
    const positioner = document.querySelector('[data-slot="popover-positioner"]') as HTMLElement;
    expect(positioner.className).toContain('z-[110]');
  });

  it('toggle group selects one value and moves focus with arrow keys', async () => {
    const user = userEvent.setup();
    render(
      <ToggleGroup defaultValue={['green']} aria-label="Energy zone">
        <ToggleGroupItem value="green">Green</ToggleGroupItem>
        <ToggleGroupItem value="yellow">Yellow</ToggleGroupItem>
        <ToggleGroupItem value="red">Red</ToggleGroupItem>
      </ToggleGroup>,
    );
    const green = screen.getByRole('button', { name: 'Green' });
    const yellow = screen.getByRole('button', { name: 'Yellow' });
    expect(green).toHaveAttribute('aria-pressed', 'true');

    await user.click(yellow);
    expect(yellow).toHaveAttribute('aria-pressed', 'true');
    expect(green).toHaveAttribute('aria-pressed', 'false');

    green.focus();
    await user.keyboard('{ArrowRight}');
    expect(yellow).toHaveFocus();
  });

  it('accordion is collapsed by default and expands on click', async () => {
    const user = userEvent.setup();
    render(
      <Accordion>
        <AccordionItem value="before">
          <AccordionTrigger>Before you start</AccordionTrigger>
          <AccordionContent>Check in with your care team.</AccordionContent>
        </AccordionItem>
      </Accordion>,
    );
    const trigger = screen.getByRole('button', { name: 'Before you start' });
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    await user.click(trigger);
    expect(trigger).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText('Check in with your care team.')).toBeVisible();
  });

  it('zone dot shows a word and hides the dot from assistive tech', () => {
    const { container } = render(<ZoneDot zone="yellow" />);
    expect(screen.getByText('Yellow')).toBeInTheDocument();
    expect(container.querySelector('[aria-hidden="true"]')).toBeTruthy();
    cleanup();
    render(<ZoneDot zone="red" label="Rest" showLabel={false} />);
    expect(screen.getByText('Rest')).toHaveClass('sr-only');
  });

  it('maps legacy zone strings', () => {
    expect(zoneFromLegacy('🟢 Green')).toBe('green');
    expect(zoneFromLegacy('🟡 Yellow')).toBe('yellow');
    expect(zoneFromLegacy('🔴 Red')).toBe('red');
    expect(zoneFromLegacy('Green')).toBe('green');
    expect(zoneFromLegacy('Purple')).toBeNull();
  });

  it('keeps callback className on Button and Toggle', () => {
    render(
      <>
        <Button className={() => 'cb-button'}>Go</Button>
        <Toggle className={({ pressed }) => (pressed ? 'cb-on' : 'cb-off')}>Tog</Toggle>
      </>,
    );
    const button = screen.getByRole('button', { name: 'Go' });
    expect(button.className).toContain('cb-button');
    expect(button.className).toContain('bg-primary');
    expect(screen.getByRole('button', { name: 'Tog' }).className).toContain('cb-off');
  });

  it('keeps --ratio when the caller passes style', () => {
    const { container } = render(<AspectRatio ratio={2} style={{ width: 320 }} />);
    const el = container.firstElementChild as HTMLElement;
    expect(el.style.getPropertyValue('--ratio')).toBe('2');
    expect(el.style.width).toBe('320px');
  });

  it('uses the link token, not chartreuse, for description link hover', () => {
    render(<EmptyDescription>x</EmptyDescription>);
    expect(screen.getByText('x').className).toContain('[&>a:hover]:text-link');
    expect(screen.getByText('x').className).not.toContain('text-primary');
  });

  it('gives items list-item semantics only inside an ItemGroup', () => {
    render(
      <>
        <ItemGroup>
          <Item>One</Item>
          <Item role="presentation">Two</Item>
        </ItemGroup>
        <Item>Solo</Item>
      </>,
    );
    expect(screen.getByText('One')).toHaveAttribute('role', 'listitem');
    expect(screen.getByText('Two')).toHaveAttribute('role', 'presentation');
    expect(screen.getByText('Solo')).not.toHaveAttribute('role');
  });

  it('keeps link semantics for a grouped Item rendered as a link', () => {
    render(
      <ItemGroup>
        <Item render={<a href="/recipe" />}>Recipe</Item>
      </ItemGroup>,
    );
    const link = screen.getByRole('link', { name: 'Recipe' });
    expect(link).not.toHaveAttribute('role');
    expect(link.parentElement).toHaveAttribute('role', 'listitem');
  });

  it('sheet content is height-capped and scrollable', () => {
    render(
      <Sheet open>
        <SheetContent side="bottom">
          <SheetTitle>Details</SheetTitle>
        </SheetContent>
      </Sheet>,
    );
    const popup = document.querySelector('[data-slot="sheet-content"]') as HTMLElement;
    expect(popup.className).toContain('max-h-dvh');
    expect(popup.className).toContain('overflow-y-auto');
    expect(popup.className).toContain('motion-reduce:transition-opacity');
    expect(popup.className).toContain('motion-reduce:translate-none!');
  });

  it('menu items show a ring when highlighted', () => {
    render(
      <Menu open>
        <MenuTrigger>Open</MenuTrigger>
        <MenuPopup>
          <MenuItem>Item</MenuItem>
        </MenuPopup>
      </Menu>,
    );
    expect(screen.getByRole('menuitem', { name: 'Item' }).className).toContain(
      'data-highlighted:ring-ring',
    );
  });
});
