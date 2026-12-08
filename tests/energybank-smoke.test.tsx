import { afterEach, describe, it, expect } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

import EnergyBank from "../components/EnergyBank";
import { athenaPathFor, HOME_ENTRY } from "../utils/homeEntry";

const renderBank = (props: React.ComponentProps<typeof EnergyBank> = {}) =>
  render(
    <MemoryRouter>
      <EnergyBank {...props} />
    </MemoryRouter>,
  );

const seedHistory = () =>
  window.localStorage.setItem(
    "energy_history",
    JSON.stringify([
      { id: 1, date: "2026-08-01T08:00:00.000Z", score: 2, note: "Good morning walk" },
      { id: 2, date: "2026-08-05T08:00:00.000Z", score: 5, note: "" },
      { id: 3, date: "2026-08-11T08:00:00.000Z", score: 8, note: "Rest day" },
    ]),
  );

describe("EnergyBank.tsx — smoke", () => {
  afterEach(() => {
    cleanup();
    window.localStorage.clear();
  });

  it("renders without crashing", () => {
    renderBank();
    expect(screen.getAllByText(/Energy Bank/i).length).toBeGreaterThan(0);
  });

  it("shows the Empty state with a link to Athena when history is empty", () => {
    const { container } = renderBank();

    expect(screen.getByText("No check-ins yet")).toBeInTheDocument();
    expect(screen.getByText(/starts filling up as soon as you choose a fatigue score in ATHENA/i)).toBeInTheDocument();
    expect(screen.getByText(/made with Athena's Energy Bank/i)).toBeInTheDocument();
    expect(container.querySelector('[data-slot="empty"]')).not.toBeNull();
    expect(screen.getByRole("link", { name: /check in with athena/i })).toHaveAttribute(
      "href",
      athenaPathFor(HOME_ENTRY),
    );
    expect(screen.queryByText(/Quick Note/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Health Assistant/i)).not.toBeInTheDocument();
    expect(container.querySelector('[data-slot="chart"]')).toBeNull();
  });

  it("labels saved scores as fatigue and discloses the 30-check-in retention cap", () => {
    window.localStorage.setItem(
      "energy_history",
      JSON.stringify([{ id: 1, date: "2026-08-12T08:00:00.000Z", score: 8, note: "" }]),
    );

    renderBank({ currentFatigueScore: 8 });

    expect(screen.getByRole("heading", { name: /30-Day Fatigue Trend/i })).toBeInTheDocument();
    expect(screen.getByText(/0 = no fatigue to 10 = worst fatigue/i)).toBeInTheDocument();
    expect(screen.getByText(/keeps your latest 30 fatigue check-ins/i)).toBeInTheDocument();
    expect(screen.getByText(/another check-in after that removes the oldest entry/i)).toBeInTheDocument();
    expect(screen.queryByText(/stays on this device until you clear/i)).not.toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: /30-Day Energy Trend/i })).not.toBeInTheDocument();
  });

  it("gives the chart an accessible name and a screen-reader summary", () => {
    seedHistory();
    const { container } = renderBank();

    const chart = screen.getByRole("img", { name: /fatigue check-in trend/i });
    expect(chart).toHaveAttribute("data-slot", "chart");
    const summaryId = chart.getAttribute("aria-describedby");
    expect(summaryId).toBeTruthy();
    const summary = container.querySelector(`[id="${summaryId}"]`) as HTMLElement;
    expect(summary).toHaveClass("sr-only");
    expect(summary).toHaveTextContent("3 check-ins over the last 10 days, latest 8/10.");
  });

  it("lists history rows with a ZoneDot word, muted dates and no emoji or warning colours", () => {
    seedHistory();
    const { container } = renderBank();

    const log = screen.getByRole("heading", { name: /History Log/i }).parentElement as HTMLElement;
    const rows = within(log).getAllByRole("listitem");
    expect(rows).toHaveLength(3);

    // Newest first: score 8 is Red, then 5 Yellow, then 2 Green.
    expect(rows.map((row) => row.querySelector('[data-slot="zone-dot"]')?.getAttribute("data-zone"))).toEqual([
      "red",
      "yellow",
      "green",
    ]);
    expect(within(rows[0]).getByText("Red")).toBeInTheDocument();
    expect(within(rows[1]).getByText("Yellow")).toBeInTheDocument();
    expect(within(rows[2]).getByText("Green")).toBeInTheDocument();
    expect(within(rows[0]).getByText("Rest day")).toBeInTheDocument();
    expect(within(rows[1]).getByText("No note saved.")).toBeInTheDocument();

    expect(log.textContent).not.toMatch(/\p{Extended_Pictographic}/u);
    expect(container.innerHTML).not.toMatch(/bg-(rose|amber|emerald)-|border-(rose|amber|emerald)-/);
    expect(container.innerHTML).not.toMatch(/text-brand-lime|text-lime-/);
  });

  it("keeps the Caregiver PDF export available when there is history", () => {
    seedHistory();
    renderBank({ currentFatigueScore: 5 });
    expect(screen.getByRole("button", { name: /export caregiver summary pdf/i })).toBeInTheDocument();
  });
});
