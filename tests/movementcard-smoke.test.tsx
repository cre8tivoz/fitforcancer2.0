import { describe, it, expect, afterEach } from "vitest";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import MovementCard from "../components/MovementCard";
import { MOVEMENTS } from "../constants";

const movement = MOVEMENTS.find((m) => m.citation && m.sourceUrl) ?? MOVEMENTS[0];
const EMOJI = /[\u{1F300}-\u{1FAFF}☀-➿]/u;

describe("MovementCard.tsx", () => {
  afterEach(cleanup);

  it("shows the image, title and one quiet meta line", () => {
    render(<MovementCard movement={movement} />);
    expect(
      screen.getByRole("heading", { level: 3, name: movement.title })
    ).toBeInTheDocument();
    const img = screen.getByAltText(movement.title);
    expect(img).toHaveClass("object-cover");
    expect(img).toHaveAttribute("referrerpolicy", "no-referrer");
    expect(screen.getByText(movement.intensity)).toBeInTheDocument();
    expect(screen.getByText(movement.benefit)).toBeInTheDocument();
    expect(screen.getByText(movement.duration)).toBeInTheDocument();
  });

  it("has no emoji, pills, safety box, CTA button or citation link on the card", () => {
    const { container } = render(<MovementCard movement={movement} />);
    expect(container.textContent ?? "").not.toMatch(EMOJI);
    expect(screen.queryByText(/Things to watch/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Before you start/i)).not.toBeInTheDocument();
    expect(screen.queryByText(movement.safetyNote)).not.toBeInTheDocument();
    expect(screen.queryByText(/Why it may help/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/More Energy|Take It Easier|Low Battery/)).not.toBeInTheDocument();
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
    expect(screen.getAllByRole("button")).toHaveLength(1);
  });

  it("opens the detail dialog from the card and returns focus on close", async () => {
    const user = userEvent.setup();
    render(<MovementCard movement={movement} />);
    const trigger = screen.getByRole("button", { name: `Open movement: ${movement.title}` });
    expect(trigger).toHaveAttribute("aria-haspopup", "dialog");

    await user.click(trigger);
    const dialog = await screen.findByRole("dialog", { name: movement.title });
    expect(within(dialog).getByText("How to do it")).toBeInTheDocument();
    expect(within(dialog).getByText("Why it may help")).toBeInTheDocument();

    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(trigger).toHaveFocus();
  });

  it("closes with the close button", async () => {
    const user = userEvent.setup();
    render(<MovementCard movement={movement} />);
    await user.click(screen.getByRole("button", { name: /^Open movement:/ }));
    await user.click(await screen.findByRole("button", { name: "Close movement" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  describe("detail view", () => {
    const openDetail = async () => {
      const user = userEvent.setup();
      render(<MovementCard movement={movement} />);
      await user.click(screen.getByRole("button", { name: /^Open movement:/ }));
      const dialog = await screen.findByRole("dialog");
      return { user, dialog };
    };

    it("keeps 'Before you start' collapsed by default and opens it on click", async () => {
      const { user, dialog } = await openDetail();
      const trigger = within(dialog).getByRole("button", { name: "Before you start" });
      expect(trigger).toHaveAttribute("aria-expanded", "false");
      expect(within(dialog).queryByText(movement.safetyNote)).not.toBeInTheDocument();

      await user.click(trigger);
      expect(trigger).toHaveAttribute("aria-expanded", "true");
      expect(within(dialog).getByText(movement.safetyNote)).toBeVisible();
    });

    it("opens 'Before you start' from the keyboard", async () => {
      const { user, dialog } = await openDetail();
      const trigger = within(dialog).getByRole("button", { name: "Before you start" });
      trigger.focus();
      await user.keyboard("{Enter}");
      expect(trigger).toHaveAttribute("aria-expanded", "true");
      expect(within(dialog).getByText(movement.safetyNote)).toBeVisible();
      await user.keyboard(" ");
      expect(trigger).toHaveAttribute("aria-expanded", "false");
      await user.keyboard(" ");
      expect(trigger).toHaveAttribute("aria-expanded", "true");
    });

    it("uses no warning colours or emoji for the safety note", async () => {
      const { user, dialog } = await openDetail();
      await user.click(within(dialog).getByRole("button", { name: "Before you start" }));
      expect(dialog.innerHTML).not.toMatch(/amber|rose|red-\d|yellow-\d/);
      expect(dialog.textContent ?? "").not.toMatch(EMOJI);
      expect(screen.queryByText(/Things to watch/i)).not.toBeInTheDocument();
    });

    it("keeps the source behind a Source popover", async () => {
      const { user, dialog } = await openDetail();
      expect(screen.queryByText(movement.citation!)).not.toBeInTheDocument();

      await user.click(within(dialog).getByRole("button", { name: /^Source/ }));
      expect(await screen.findByText(movement.citation!)).toBeInTheDocument();
      const link = screen.getByRole("link", { name: /opens in new tab/i });
      expect(link).toHaveAttribute("href", movement.sourceUrl);
      expect(link).toHaveAttribute("target", "_blank");
      expect(link).toHaveAttribute("rel", expect.stringContaining("noopener"));
    });
  });
});
