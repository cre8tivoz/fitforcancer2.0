import { afterEach, describe, expect, it, vi } from "vitest";
import handler, { clientExclusionsFrom, executeBoundedRecommendationCalls, recipeConstraintsFor } from "../api/gemini";
import { executeAthenaRecommendationTool } from "../utils/athenaRecommendations";
import { getSystemInstruction } from "../api/_lib/athenaPrompt.js";

const sse = (payload: unknown) => new Response(`data: ${JSON.stringify(payload)}\n\n`, {
  status: 200,
  headers: { "Content-Type": "text/event-stream" },
});
const json = (payload: unknown) => new Response(JSON.stringify(payload), {
  status: 200,
  headers: { "Content-Type": "application/json" },
});
const candidate = (parts: unknown[], finishReason = "STOP") => ({
  candidates: [{ content: { role: "model", parts }, finishReason }],
});

const makeStreamingResponse = () => {
  const out: { status?: number; body?: any; chunks: string[] } = { chunks: [] };
  return {
    out,
    res: {
      status: (code: number) => ({ json: (body: unknown) => { out.status = code; out.body = body; } }),
      setHeader: () => undefined,
      write: (chunk: string) => { out.chunks.push(chunk); },
      end: () => undefined,
      flushHeaders: () => undefined,
    },
  };
};

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  delete process.env.GEMINI_API_KEY;
  delete process.env.ATHENA_TRANSPORT;
});

describe("deterministic swap exclusions", () => {
  it("excludes client-supplied movement IDs even when the model forgets avoid_previous", () => {
    const result = executeBoundedRecommendationCalls(
      [{ id: "move", name: "recommend_movement", args: { count: 1 } }],
      "🔴 Red",
      executeAthenaRecommendationTool,
      [],
      3,
      {},
      { movement: ["16", "17"], recipe: [] },
    );
    expect(result.recommendationRefs).toEqual([{ kind: "movement", id: "18" }]);
  });

  it("scopes exclusions to the requested domain and leaves the recipe choice alone", () => {
    const result = executeBoundedRecommendationCalls(
      [
        { id: "move", name: "recommend_movement", args: { count: 1 } },
        { id: "food", name: "recommend_recipe", args: { count: 1 } },
      ],
      "🔴 Red",
      executeAthenaRecommendationTool,
      [],
      3,
      {},
      { movement: ["16"], recipe: [] },
    );
    expect(result.recommendationRefs).toEqual([
      { kind: "movement", id: "17" },
      { kind: "recipe", id: "10" },
    ]);
  });

  it("reports an exhausted band instead of repeating an old card", () => {
    const red = ["16", "17", "18", "19", "20", "21"];
    const result = executeBoundedRecommendationCalls(
      [{ id: "move", name: "recommend_movement", args: { count: 1 } }],
      "🔴 Red",
      executeAthenaRecommendationTool,
      [],
      3,
      {},
      { movement: red, recipe: [] },
    );
    expect(result.recommendationRefs).toEqual([]);
    expect(result.functionResponseParts[0].functionResponse.response).toMatchObject({ status: "no_new_results" });
  });

  it("only accepts short numeric catalogue IDs from the client", () => {
    expect(clientExclusionsFrom({ fatigueScore: 7, fatigueZone: null, isMyelomaPatient: false, excludedRecipeIds: ["3", "3"] }))
      .toEqual({ movement: [], recipe: ["3"] });
  });

  it("adds client food restrictions to those read from the history, never removing any", () => {
    const constraints = recipeConstraintsFor({
      history: [{ role: "user", content: "No peanuts please. Something to eat?" }],
      context: { fatigueScore: 7, fatigueZone: null, isMyelomaPatient: false, dietaryRestrictions: { excludedAllergens: ["milk"], vegan: true } },
    });
    expect(constraints.excludedAllergens).toEqual(expect.arrayContaining(["peanut", "milk"]));
    expect(constraints.vegan).toBe(true);

    const historyOnly = recipeConstraintsFor({
      history: [{ role: "user", content: "No peanuts please." }],
      context: { fatigueScore: 7, fatigueZone: null, isMyelomaPatient: false, dietaryRestrictions: { excludedAllergens: [] } },
    });
    expect(historyOnly.excludedAllergens).toEqual(["peanut"]);
  });

  it.each([
    { excludedAllergens: ["arsenic"] },
    { excludedAllergens: "milk" },
    { vegan: "yes" },
    { extra: true },
    ["milk"],
  ])("rejects malformed food restrictions (%j) before any provider call", async (dietaryRestrictions) => {
    process.env.GEMINI_API_KEY = "synthetic-test-key";
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const output = makeStreamingResponse();
    await handler({
      method: "POST",
      headers: { "x-forwarded-for": "10.9.0.7" },
      body: {
        history: [{ role: "user", content: "Something to eat please" }],
        context: { fatigueScore: 7, dietaryRestrictions },
      },
    } as any, output.res as any);
    expect(output.out.status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("rejects malformed exclusion lists before any provider call", async () => {
    process.env.GEMINI_API_KEY = "synthetic-test-key";
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const output = makeStreamingResponse();
    await handler({
      method: "POST",
      headers: { "x-forwarded-for": "10.9.0.1" },
      body: {
        history: [{ role: "user", content: "Another movement please" }],
        context: { fatigueScore: 7, excludedMovementIds: ["<script>"] },
      },
    } as any, output.res as any);
    expect(output.out.status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each(["legacy", "sdk"] as const)("enforces client exclusions end to end on the %s transport", async (transport) => {
    process.env.GEMINI_API_KEY = "synthetic-test-key";
    if (transport === "sdk") process.env.ATHENA_TRANSPORT = "sdk";
    vi.spyOn(console, "info").mockImplementation(() => undefined);
    let call = 0;
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (new URL(url).hostname !== "generativelanguage.googleapis.com") throw new Error(`Unexpected route ${url}`);
      call += 1;
      const toolCall = candidate([{ functionCall: { id: "movement-call", name: "recommend_movement", args: { count: 1 } } }]);
      const text = candidate([{ text: "Here is a different gentle movement." }]);
      if (url.includes(":streamGenerateContent")) return sse(call === 1 ? toolCall : text);
      return json(call === 1 ? toolCall : text);
    });
    vi.stubGlobal("fetch", fetchMock);

    const output = makeStreamingResponse();
    await handler({
      method: "POST",
      headers: { accept: "text/event-stream", "x-forwarded-for": `10.9.1.${transport === "sdk" ? 2 : 3}` },
      body: {
        history: [
          { role: "user", content: "One gentle movement please" },
          { role: "model", content: "Try Diaphragmatic Breathing.", recommendations: [{ kind: "movement", id: "16" }] },
          { role: "user", content: "Another movement please" },
        ],
        context: { fatigueScore: 7, excludedMovementIds: ["16", "17"] },
      },
    } as any, output.res as any);

    const done = output.out.chunks.find((chunk) => chunk.startsWith("event: done"));
    expect(done).toBeDefined();
    expect(done).toContain('{"kind":"movement","id":"18"}');
    expect(done).not.toContain('"id":"16"');
    expect(done).not.toContain('"id":"17"');
  });

  it.each(["legacy", "sdk"] as const)("tells the final reply about restrictions kept only in context on the %s transport", async (transport) => {
    process.env.GEMINI_API_KEY = "synthetic-test-key";
    if (transport === "sdk") process.env.ATHENA_TRANSPORT = "sdk";
    vi.spyOn(console, "info").mockImplementation(() => undefined);
    let call = 0;
    const bodies: string[] = [];
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (new URL(url).hostname !== "generativelanguage.googleapis.com") throw new Error(`Unexpected route ${url}`);
      call += 1;
      bodies.push(String(init?.body ?? ""));
      const toolCall = candidate([{ functionCall: { id: "food-call", name: "recommend_recipe", args: { count: 1 } } }]);
      const text = candidate([{ text: "Nothing in the app fits, but here is a simple idea." }]);
      if (url.includes(":streamGenerateContent")) return sse(call === 1 ? toolCall : text);
      return json(call === 1 ? toolCall : text);
    });
    vi.stubGlobal("fetch", fetchMock);

    const output = makeStreamingResponse();
    await handler({
      method: "POST",
      headers: { accept: "text/event-stream", "x-forwarded-for": `10.9.2.${transport === "sdk" ? 2 : 3}` },
      body: {
        // The restriction was trimmed out of the history; only the context still carries it.
        history: [{ role: "user", content: "Something to eat please" }],
        context: { fatigueScore: 7, dietaryRestrictions: { excludedAllergens: ["milk", "tree_nut"], vegan: true } },
      },
    } as any, output.res as any);

    expect(output.out.chunks.find((chunk) => chunk.startsWith("event: done"))).toBeDefined();
    expect(bodies.length).toBeGreaterThanOrEqual(2);
    const finalRequest = bodies[bodies.length - 1];
    expect(finalRequest).toContain("FOOD RESTRICTIONS STATED EARLIER IN THIS CHAT");
    expect(finalRequest).toContain("vegan (no animal products)");
    expect(finalRequest).toContain("no milk");
    expect(finalRequest).toContain("no tree nut");
    expect(finalRequest).toContain("including any general idea you offer when no catalogue recipe fits");
  });
    it("keeps the gluten restriction when wheat is only in context", () => {
          const context = { fatigueScore: 7, fatigueZone: null, isMyelomaPatient: false, dietaryRestrictions: { excludedAllergens: ["wheat", "tree_nut", "milk"] } };
          const instruction = getSystemInstruction(context);    expect(instruction).toContain("FOOD RESTRICTIONS STATED EARLIER IN THIS CHAT");
          expect(instruction).toContain("no wheat or gluten (coeliac-safe)");
          expect(instruction).toContain("no tree nuts");
          expect(instruction).toContain("no milk or dairy");
          expect(instruction).not.toContain("must be: no wheat.");
    });

  it("adds no restrictions section when none were stated", () => {
    const context = { fatigueScore: 7, fatigueZone: null, isMyelomaPatient: false };
    expect(getSystemInstruction(context)).not.toContain("FOOD RESTRICTIONS STATED EARLIER");
    expect(getSystemInstruction({ ...context, dietaryRestrictions: { excludedAllergens: [] } })).not.toContain("FOOD RESTRICTIONS STATED EARLIER");
  });
});
