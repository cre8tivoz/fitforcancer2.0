import { afterEach, describe, it, expect, vi } from "vitest";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";

import App from "../App";

const renderWithRouter = (initialRoute = "/") => {
  window.history.pushState({}, "", initialRoute);
  return render(
    <MemoryRouter initialEntries={[initialRoute]}>
      <App />
    </MemoryRouter>
  );
};

const nav = () => document.querySelector("nav")!;

describe("App.tsx — smoke", () => {
  afterEach(() => {
    cleanup();
    window.localStorage.clear();
    window.sessionStorage.clear();
    vi.unstubAllGlobals();
  });

  it("renders without crashing", () => {
    renderWithRouter("/");
    expect(screen.getByRole("heading", { name: /Hello — I’m Athena/ })).toBeInTheDocument();
  });

  it("renders the desktop navigation links on secondary pages, with ATHENA pointing home", () => {
    renderWithRouter("/exercise");
    const n = nav() as HTMLElement;
    expect(n).toBeTruthy();
    expect(within(n).queryByText("Home")).not.toBeInTheDocument();
    expect(within(n).getByText("Exercise")).toBeInTheDocument();
    expect(within(n).getByText("Nutrition")).toBeInTheDocument();
    expect(within(n).getByText("Energy Bank")).toBeInTheDocument();
    expect(within(n).getByText("Resources")).toBeInTheDocument();
    expect(within(n).getByText("ATHENA").closest("a")).toHaveAttribute("href", "/");
  });

  it("opens the mobile navigation menu", async () => {
    const user = userEvent.setup();
    renderWithRouter("/exercise");

    await user.click(screen.getByRole("button", { name: /open navigation menu/i }));
    const menu = document.querySelector("#mobile-navigation-menu") as HTMLElement;
    expect(menu).toBeTruthy();
    expect(within(menu).getByRole("link", { name: /movement/i })).toBeInTheDocument();
    expect(within(menu).getByRole("link", { name: /nutrition/i })).toBeInTheDocument();
    expect(within(menu).getByRole("link", { name: /energy bank/i })).toBeInTheDocument();
    expect(within(menu).getByRole("link", { name: /athena/i })).toBeInTheDocument();
  });

  it("renders the movement page without error", () => {
    renderWithRouter("/exercise");
    expect(screen.getByRole("heading", { name: "Movement" })).toBeInTheDocument();
    expect(screen.getByText(/effort guide, not a medical severity rating/i)).toBeInTheDocument();
  });

  it("updates the exercise zone filter", async () => {
    const user = userEvent.setup();
    renderWithRouter("/exercise");

    expect(screen.getByText("Brisk Walking")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /^Energy: / }));
    await user.click(await screen.findByRole("menuitemradio", { name: "Red" }));

    expect(screen.queryByText("Brisk Walking")).not.toBeInTheDocument();
    expect(screen.getByText("Diaphragmatic Breathing")).toBeInTheDocument();
    expect(screen.getByText("Seated Hamstring Stretch")).toBeInTheDocument();
  });

  it("shows the new supported balance option in Yellow", async () => {
    const user = userEvent.setup();
    renderWithRouter("/exercise");

    await user.click(screen.getByRole("button", { name: /^Energy: / }));
    await user.click(await screen.findByRole("menuitemradio", { name: "Yellow" }));
    expect(screen.getByText("Supported Balance Practice")).toBeInTheDocument();
    expect(screen.getByText("Short Easy Walk")).toBeInTheDocument();
  });

  it("does not present movement cards as clinical protocols or DVT prevention", () => {
    renderWithRouter("/exercise");
    expect(screen.queryByText(/Clinical Safety Protocol/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/DVT Prevention/i)).not.toBeInTheDocument();
  });

  it("updates the nutrition search filter", async () => {
    const user = userEvent.setup();
    renderWithRouter("/nutrition");

    expect(screen.getByText("Protein-Packed Berry Smoothie")).toBeInTheDocument();
    await user.type(screen.getByLabelText(/search recipes/i), "watermelon");

    expect(screen.queryByText("Protein-Packed Berry Smoothie")).not.toBeInTheDocument();
    expect(screen.getByText("Hydrating Watermelon & Mint Cooler")).toBeInTheDocument();
  });

  it("records an Athena check-in without calling Gemini and shares it with the app", async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    renderWithRouter("/assistant");

    await user.click(screen.getByRole("button", { name: /^Energy Bank/ }));
    await user.click(screen.getByRole("button", { name: /set fatigue score to 8/i }));

    expect(fetchMock).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Energy Bank, currently 8 out of 10" })).toBeInTheDocument();
    const history = JSON.parse(window.localStorage.getItem("energy_history") || "[]");
    expect(history).toHaveLength(1);
    expect(history[0]).toMatchObject({ score: 8, note: "" });
    expect(Number(window.localStorage.getItem("fit-for-cancer-fatigue-recorded-at"))).toBeGreaterThan(0);

    await user.click(screen.getByRole("button", { name: /open fit for cancer menu/i }));
    await user.click(screen.getByRole("menuitem", { name: /browse movement/i }));
    await user.click(within(nav()).getByText("ATHENA"));
    expect(screen.getByRole("button", { name: "Energy Bank, currently 8 out of 10" })).toBeInTheDocument();
  });

  it("re-tapping today's current score does not add a duplicate Energy Bank entry", async () => {
    const user = userEvent.setup();
    renderWithRouter("/assistant");

    await user.click(screen.getByRole("button", { name: /^Energy Bank/ }));
    await user.click(screen.getByRole("button", { name: /set fatigue score to 8/i }));
    await user.click(screen.getByRole("button", { name: /^Energy Bank/ }));
    await user.click(screen.getByRole("button", { name: /set fatigue score to 8/i }));

    const history = JSON.parse(window.localStorage.getItem("energy_history") || "[]");
    expect(history).toHaveLength(1);
  });

  it("sends a real Athena message with the fresh fatigue context", async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ text: "That sounds like a rough day. Let's keep this manageable." }),
    });
    vi.stubGlobal("fetch", fetchMock);

    renderWithRouter("/assistant");

    await user.click(screen.getByRole("button", { name: /^Energy Bank/ }));
    await user.click(screen.getByRole("button", { name: /set fatigue score to 8/i }));
    expect(fetchMock).not.toHaveBeenCalled();

    await user.type(screen.getByRole("textbox", { name: /message athena/i }), "Post chemo fatigue");
    await user.click(screen.getByRole("button", { name: /send message to ATHENA/i }));

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(await screen.findByText(/rough day/i)).toBeInTheDocument();

    const requestBody = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(requestBody.context.fatigueScore).toBe(8);
    expect(requestBody.context.fatigueZone).toBe("🔴 Red");

    const history = JSON.parse(window.localStorage.getItem("energy_history") || "[]");
    expect(history).toHaveLength(1);
  });

  it("renders /assistant on its own with the three-element Athena header, outside the six-tab layout", () => {
    renderWithRouter("/assistant");

    expect(screen.getByRole("heading", { name: "Athena" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /open fit for cancer menu/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^Energy Bank/ })).toBeInTheDocument();
    // Not double-wrapped inside the old Layout navigation and footer.
    expect(document.querySelector("nav.sticky")).toBeNull();
    expect(screen.queryByText("Evidence & Resources")).not.toBeInTheDocument();
  });

  it("clears saved browser data from Resources", async () => {
    const user = userEvent.setup();
    window.localStorage.setItem("fit-for-cancer-fatigue-score", "8");
    window.localStorage.setItem("fit-for-cancer-fatigue-zone", "🔴 Red");
    window.localStorage.setItem("fit-for-cancer-daily-checkin-logged", "true");
    window.localStorage.setItem(
      "fit-for-cancer-patient-context",
      JSON.stringify({ timestamp: Date.now(), context: { cancerType: "breast" } }),
    );
    window.localStorage.setItem(
      "energy_history",
      JSON.stringify([{ id: 1, date: "2026-08-12", score: 8, note: "Post treatment" }]),
    );

    renderWithRouter("/resources");

    await user.click(await screen.findByRole("button", { name: /Privacy & Sensitive Data Handling/i }));
    await user.click(screen.getByRole("button", { name: /Clear Saved Browser Data/i }));

    expect(window.localStorage.getItem("fit-for-cancer-fatigue-score")).toBeNull();
    expect(window.localStorage.getItem("fit-for-cancer-fatigue-zone")).toBeNull();
    expect(window.localStorage.getItem("fit-for-cancer-daily-checkin-logged")).toBeNull();
    expect(window.localStorage.getItem("fit-for-cancer-patient-context")).toBeNull();
    expect(window.localStorage.getItem("energy_history")).toBeNull();
    expect(screen.getByText(/Saved browser data cleared/i)).toBeInTheDocument();
  });
});
