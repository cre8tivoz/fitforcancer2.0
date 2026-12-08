import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import NutritionCard from "../components/NutritionCard";
import { RECIPES } from "../constants";
import { trackNutritionRecipeOpened } from "../utils/analytics";

vi.mock("../utils/analytics", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../utils/analytics")>()),
  trackNutritionRecipeOpened: vi.fn(),
}));

const recipe = RECIPES.find((r) => r.citation && r.sourceUrl) ?? RECIPES[0];
const EMOJI = /[\u{1F300}-\u{1FAFF}\u2600-\u27BF]/u;

describe("NutritionCard.tsx", () => {
  beforeEach(() => vi.clearAllMocks());
  afterEach(cleanup);

  it("shows the image, title and one quiet meta line", () => {
    render(<NutritionCard recipe={recipe} />);
    expect(screen.getByRole("heading", { level: 3, name: recipe.title })).toBeInTheDocument();
    const img = screen.getByAltText(recipe.title);
    expect(img).toHaveClass("object-cover");
    expect(img).toHaveAttribute("referrerpolicy", "no-referrer");
    expect(screen.getByText(recipe.category)).toBeInTheDocument();
    expect(screen.getByText(recipe.prepTime, { exact: false })).toBeInTheDocument();
  });

  it("has no emoji, extra blocks, CTA button or citation link on the card", () => {
    const { container } = render(<NutritionCard recipe={recipe} />);
    expect(container.textContent ?? "").not.toMatch(EMOJI);
    expect(screen.queryByText(/View Recipe/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Why it may help/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Key Ingredients/i)).not.toBeInTheDocument();
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
    expect(screen.getAllByRole("button")).toHaveLength(1);
  });

  it("opens the detail dialog from the card, tracks it, and returns focus on close", async () => {
    const user = userEvent.setup();
    render(<NutritionCard recipe={recipe} />);
    const trigger = screen.getByRole("button", { name: `Open recipe: ${recipe.title}` });
    expect(trigger).toHaveAttribute("aria-haspopup", "dialog");

    await user.click(trigger);
    const dialog = await screen.findByRole("dialog", { name: recipe.title });
    expect(trackNutritionRecipeOpened).toHaveBeenCalledWith(recipe.id);
    expect(within(dialog).getByText("Why it may help")).toBeInTheDocument();
    expect(within(dialog).getByText("Ingredients")).toBeInTheDocument();

    await user.keyboard("{Escape}");
    await vi.waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(trigger).toHaveFocus();
  });

  it("closes with the close button", async () => {
    const user = userEvent.setup();
    render(<NutritionCard recipe={recipe} />);
    await user.click(screen.getByRole("button", { name: /^Open recipe:/ }));
    await user.click(await screen.findByRole("button", { name: "Close recipe" }));
    await vi.waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("keeps the source behind a Source popover in the detail view", async () => {
    const user = userEvent.setup();
    render(<NutritionCard recipe={recipe} />);
    await user.click(screen.getByRole("button", { name: /^Open recipe:/ }));
    const dialog = await screen.findByRole("dialog");
    expect(screen.queryByText(recipe.citation!)).not.toBeInTheDocument();

    await user.click(within(dialog).getByRole("button", { name: /^Source/ }));
    expect(await screen.findByText(recipe.citation!)).toBeInTheDocument();
    const link = screen.getByRole("link", { name: /opens in new tab/i });
    expect(link).toHaveAttribute("href", recipe.sourceUrl);
    expect(link).toHaveAttribute("target", "_blank");
    expect(link).toHaveAttribute("rel", expect.stringContaining("noopener"));
  });
});
