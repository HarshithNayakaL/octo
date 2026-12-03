import { afterEach, beforeEach, expect, it, vi } from "vitest";
import request from "supertest";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { GoogleProvider } from "../server/google-provider";
import { Engine } from "../server/engine";
import { Store } from "../server/store";
import { createApp } from "../server/app";
import { seedRun } from "../server/demo";
import type { Run } from "../shared/types";
let directory: string;
let store: Store;
beforeEach(async () => {
  directory = mkdtempSync(join(tmpdir(), "google-research-"));
  store = new Store(directory);
});
afterEach(async () => {
  await store.close();
  rmSync(directory, { recursive: true, force: true });
});
const json = (data: unknown, status = 200, headers = {}) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json", ...headers },
  });
function run(overrides: Partial<Run> = {}): Run {
  return {
    ...seedRun(),
    id: "google-run",
    provider: "google",
    agentName: "pinned-agent",
    baseModel: "pinned-model",
    mode: "live",
    status: "running",
    sessionId: "int-1",
    startedAt: new Date().toISOString(),
    report: "",
    activities: [],
    attachments: [],
    artifacts: [],
    remainingChecks: 0,
    ...overrides,
  };
}
function setup(
  responses: Response[],
  crm = {
    url: undefined as string | undefined,
    token: undefined as string | undefined,
    tools: [] as string[],
  },
  // No model switching unless a test asks for it.
  fallbacks: string[] = [],
) {
  const fetcher = vi.fn<typeof fetch>();
  for (const response of responses) fetcher.mockResolvedValueOnce(response);
  return {
    fetcher,
    provider: new GoogleProvider(
      "test-secret",
      "default-agent",
      "default-model",
      join(directory, "cache"),
      crm,
      fetcher,
      undefined,
      undefined,
      fallbacks,
    ),
  };
}
it("creates background research with pinned models, native budget and binary context files", async () => {
  const file = join(directory, "input.pdf");
  writeFileSync(file, Buffer.from([0, 255, 3]));
  const { provider, fetcher } = setup([json({ id: "new" })]);
  await provider.create(
    run({
      attachments: [{ id: "file", name: "input.pdf", path: file, size: 3 }],
      maxTokens: 5000,
    }),
  );
  const options = fetcher.mock.calls[0][1]!;
  expect(options.headers).toMatchObject({ "x-goog-api-key": "test-secret" });
  const body = JSON.parse(options.body as string);
  expect(body).toMatchObject({
    agent: "pinned-agent",
    agent_config: { model: "pinned-model", max_total_tokens: "5000" },
    background: true,
    store: true,
  });
  expect(body.environment.sources[1]).toMatchObject({
    encoding: "base64",
    content: "AP8D",
    target: "/workspace/inputs/file-input.pdf",
  });
  expect(body.tools).toBeUndefined();
  expect(options.body).not.toContain("test-secret");
});
it("extracts final text from raw REST steps and preserves unknown usage", async () => {
  const { provider } = setup([
    json({
      status: "completed",
      steps: [
        { type: "model_output", content: [{ type: "text", text: "# Report" }] },
      ],
    }),
  ]);
  const snap = await provider.snapshot("int-1");
  expect(snap.turns[0].status).toBe("completed");
  expect(snap.items.at(-1)?.content[0].text).toBe("# Report");
  expect(snap.session.usage).toBeUndefined();
  expect(snap.agents).toEqual([]);
});
it("freezes completed files and rejects traversal paths", async () => {
  const interaction = {
    status: "completed",
    environment_id: "env-1",
    steps: [],
  };
  const listing = {
    files: [
      { type: "FILE", path: "workspace/outputs/report.md", size_bytes: "3" },
      { type: "FILE", path: "workspace/outputs/../secret", size_bytes: "3" },
    ],
  };
  const { provider, fetcher } = setup([
    json(interaction),
    json(listing),
    new Response("old"),
    json(interaction),
    json(listing),
  ]);
  const first = await provider.snapshot("int-1");
  const second = await provider.snapshot("int-1");
  expect(first.artifacts).toHaveLength(1);
  expect(second.artifacts).toEqual(first.artifacts);
  expect(
    (await provider.artifact("int-1", first.artifacts[0].id)).toString(),
  ).toBe("old");
  expect(fetcher).toHaveBeenCalledTimes(5);
  await expect(provider.artifact("int-1", "../secret")).rejects.toThrow(
    "Invalid",
  );
});
it("chains follow-ups into the saved environment with a fresh budget", async () => {
  const { provider, fetcher } = setup([
    json({ environment_id: "saved-env" }),
    json({ id: "int-2" }),
  ]);
  expect(
    await provider.message("int-1", "Continue research", "key", run()),
  ).toEqual({ id: "int-2" });
  expect(JSON.parse(fetcher.mock.calls[1][1]!.body as string)).toMatchObject({
    previous_interaction_id: "int-1",
    environment: "saved-env",
    agent: "pinned-agent",
    agent_config: { model: "pinned-model" },
  });
});
it("preserves partial output when native token limits stop research", async () => {
  const { provider } = setup([
    json({
      status: "incomplete",
      steps: [
        {
          type: "model_output",
          content: [{ type: "text", text: "# Partial results" }],
        },
      ],
    }),
  ]);
  await store.save(run());
  await new Engine(store, undefined, { google: provider }).process(
    "google-run",
  );
  expect(await store.get("google-run")).toMatchObject({
    status: "partial",
    report: "# Partial results",
  });
  const saved = (await store.get("google-run"))!;
  expect(saved.reportParts).toHaveLength(1);
  expect(saved.reportParts![0]).toMatchObject({
    report: "# Partial results",
    reason: expect.stringContaining("token budget"),
  });
});
it("backs off quota polling and redacts credentials in provider errors", async () => {
  const { provider, fetcher } = setup([
    json({ error: { message: "Quota test-secret" } }, 429, {
      "retry-after": "120",
    }),
  ]);
  await store.save(run());
  const engine = new Engine(store, undefined, { google: provider });
  await engine.process("google-run");
  expect((await store.get("google-run"))?.syncError).toBe("Quota [redacted]");
  expect(
    Date.parse((await store.get("google-run"))!.nextPollAt!) - Date.now(),
  ).toBeGreaterThan(110000);
  await engine.tick();
  expect(fetcher).toHaveBeenCalledTimes(1);
});
it("retries a create that Google rejected for quota instead of treating it as uncertain", async () => {
  const { provider, fetcher } = setup([
    json({ error: { message: "Quota exhausted" } }, 429, {
      "retry-after": "1",
    }),
    json({ id: "int-new" }),
    json({ status: "in_progress", steps: [] }),
  ]);
  await store.save(run({ sessionId: undefined, status: "starting" }));
  const engine = new Engine(store, undefined, { google: provider });
  await engine.process("google-run");
  expect(await store.get("google-run")).toMatchObject({ status: "starting" });
  expect((await store.get("google-run"))?.creationAttempted).toBeFalsy();
  await store.save({
    ...(await store.get("google-run"))!,
    nextPollAt: undefined,
  });
  await engine.process("google-run");
  expect(fetcher).toHaveBeenCalledTimes(3);
  expect(await store.get("google-run")).toMatchObject({
    status: "running",
    sessionId: "int-new",
  });
});
it("retries a follow-up that Google rejected for quota", async () => {
  const { provider, fetcher } = setup([
    json({ environment_id: "env" }),
    json({ error: { message: "Quota exhausted" } }, 429),
    json({ environment_id: "env" }),
    json({ id: "int-2" }),
    json({ status: "in_progress", steps: [] }),
  ]);
  await store.save(
    run({ pendingInput: { text: "Continue", key: "k", kind: "followup" } }),
  );
  const engine = new Engine(store, undefined, { google: provider });
  await engine.process("google-run");
  expect((await store.get("google-run"))?.pendingInput?.attempted).toBeFalsy();
  expect((await store.get("google-run"))?.status).toBe("running");
  await store.save({
    ...(await store.get("google-run"))!,
    nextPollAt: undefined,
  });
  await engine.process("google-run");
  expect(fetcher).toHaveBeenCalledTimes(5);
  expect((await store.get("google-run"))?.sessionId).toBe("int-2");
  expect((await store.get("google-run"))?.pendingInput).toBeUndefined();
});
it("never repeats an ambiguous create after restart", async () => {
  const { provider, fetcher } = setup([]);
  await store.save(
    run({ sessionId: undefined, status: "starting", creationAttempted: true }),
  );
  await new Engine(store, undefined, { google: provider }).process(
    "google-run",
  );
  expect(fetcher).not.toHaveBeenCalled();
  expect((await store.get("google-run"))?.status).toBe("failed");
});
it("stores the new interaction ID and never repeats uncertain follow-up submission", async () => {
  const { provider } = setup([
    json({ environment_id: "env" }),
    json({ id: "int-2" }),
    json({ status: "in_progress", steps: [] }),
  ]);
  await store.save(
    run({ pendingInput: { text: "Continue", key: "k", kind: "followup" } }),
  );
  await new Engine(store, undefined, { google: provider }).process(
    "google-run",
  );
  expect((await store.get("google-run"))?.sessionId).toBe("int-2");
  expect((await store.get("google-run"))?.pendingInput).toBeUndefined();
  const uncertain = setup([]);
  await store.save(
    run({
      pendingInput: {
        text: "Continue",
        key: "k",
        kind: "followup",
        attempted: true,
      },
    }),
  );
  await new Engine(store, undefined, { google: uncertain.provider }).process(
    "google-run",
  );
  expect(uncertain.fetcher).not.toHaveBeenCalled();
  expect((await store.get("google-run"))?.error).toContain("uncertain");
});
it("uses only explicitly allowed CRM tools in a separate export", async () => {
  const { provider, fetcher } = setup([json({ id: "crm" })], {
    url: "https://example.com/mcp",
    token: "crm-secret",
    tools: ["lookup", "upsert"],
  });
  await provider.exportCrm(run());
  const body = JSON.parse(fetcher.mock.calls[0][1]!.body as string);
  expect(body.tools).toEqual([
    {
      type: "mcp_server",
      name: "crm",
      url: "https://example.com/mcp",
      allowed_tools: ["lookup", "upsert"],
      headers: { Authorization: "Bearer crm-secret" },
    },
  ]);
  expect(body.previous_interaction_id).toBeUndefined();
});
it("defaults new runs to Google and blocks live requests without its key", async () => {
  const { app } = createApp({
    store,
    model: "openai-model",
    crmReady: false,
    defaultProvider: "google",
    origin: "http://127.0.0.1:5173",
    providerConfigurations: [
      {
        id: "google",
        name: "Google",
        model: "google-agent",
        baseModel: "google-model",
        agentName: "google-agent",
        ready: false,
        crmReady: false,
      },
      {
        id: "openai",
        name: "OpenAI",
        model: "openai-model",
        ready: false,
        crmReady: false,
      },
    ],
  });
  const payload = {
    title: "Market research",
    workflow: "market",
    brief: "Research the public Indian EV market.",
    mode: "demo",
  };
  const response = await request(app)
    .post("/api/runs")
    .send(payload)
    .expect(201);
  expect(response.body).toMatchObject({
    provider: "google",
    agentName: "google-agent",
    baseModel: "google-model",
  });
  await request(app)
    .post("/api/runs")
    .send({ ...payload, mode: "live" })
    .expect(409)
    .expect((r) => expect(r.body.error).toContain("GEMINI_API_KEY"));
});

const noCrm = { url: undefined, token: undefined, tools: [] as string[] };
const busy = () =>
  json(
    {
      error: {
        code: 503,
        status: "UNAVAILABLE",
        message:
          "The model is overloaded due to high demand. Please try again later.",
      },
    },
    503,
  );

it("starts research on a lighter model when the chosen one is busy", async () => {
  const { provider, fetcher } = setup(
    [
      busy(),
      json({ id: "int-lite" }),
      json({ status: "in_progress", steps: [] }),
    ],
    noCrm,
    ["lite-a", "lite-b"],
  );
  await store.save(run({ sessionId: undefined, status: "starting" }));
  await new Engine(store, undefined, { google: provider }).process(
    "google-run",
  );
  const saved = (await store.get("google-run"))!;
  expect(saved).toMatchObject({
    status: "running",
    sessionId: "int-lite",
    baseModel: "lite-a",
  });
  const sent = (n: number) =>
    JSON.parse(String(fetcher.mock.calls[n][1]?.body)).agent_config.model;
  expect([sent(0), sent(1)]).toEqual(["pinned-model", "lite-a"]);
  expect(saved.activities.at(-2)?.label).toBe("Switched to a lighter model");
});

it("skips a fallback model that is not available and uses the next", async () => {
  const { provider } = setup(
    [
      busy(),
      json({ error: { message: "models/lite-a is not found" } }, 404),
      json({ id: "int-b" }),
      json({ status: "in_progress", steps: [] }),
    ],
    noCrm,
    ["lite-a", "lite-b"],
  );
  await store.save(run({ sessionId: undefined, status: "starting" }));
  await new Engine(store, undefined, { google: provider }).process(
    "google-run",
  );
  expect(await store.get("google-run")).toMatchObject({
    sessionId: "int-b",
    baseModel: "lite-b",
  });
});

it("retries later instead of failing when every model is busy", async () => {
  const { provider } = setup([busy(), busy(), busy()], noCrm, [
    "lite-a",
    "lite-b",
  ]);
  await store.save(run({ sessionId: undefined, status: "starting" }));
  await new Engine(store, undefined, { google: provider }).process(
    "google-run",
  );
  const saved = (await store.get("google-run"))!;
  expect(saved.status).toBe("starting");
  expect(saved.creationAttempted).toBeFalsy();
  expect(saved.nextPollAt).toBeTruthy();
  expect(saved.activities.at(-1)?.label).toBe("Models busy");
});

it("continues on a lighter model when the research fails partway for high demand", async () => {
  const previous = process.env.GEMINI_FALLBACK_MODELS;
  process.env.GEMINI_FALLBACK_MODELS = "lite-a,lite-b";
  try {
    const { provider } = setup([
      json({
        status: "failed",
        error: { message: "The model is overloaded due to high demand." },
        steps: [
          {
            type: "model_output",
            content: [{ type: "text", text: "# Half a report" }],
          },
        ],
      }),
    ]);
    await store.save(run());
    await new Engine(store, undefined, { google: provider }).process(
      "google-run",
    );
    const saved = (await store.get("google-run"))!;
    expect(saved.baseModel).toBe("lite-a");
    expect(saved.status).toBe("running");
    expect(saved.report).toBe("# Half a report");
    expect(saved.pendingInput?.text).toBeTruthy();
    expect(saved.activities.at(-1)?.label).toBe("Switched to a lighter model");
  } finally {
    if (previous === undefined) delete process.env.GEMINI_FALLBACK_MODELS;
    else process.env.GEMINI_FALLBACK_MODELS = previous;
  }
});

it("restarts on a lighter model when the research fails for high demand before writing anything", async () => {
  const previous = process.env.GEMINI_FALLBACK_MODELS;
  process.env.GEMINI_FALLBACK_MODELS = "lite-a";
  try {
    const { provider } = setup([
      json({
        status: "failed",
        error: { message: "503 UNAVAILABLE: high demand" },
        steps: [],
      }),
    ]);
    await store.save(run());
    const engine = new Engine(store, undefined, { google: provider });
    await engine.process("google-run");
    const restarted = (await store.get("google-run"))!;
    expect(restarted).toMatchObject({
      status: "starting",
      baseModel: "lite-a",
      creationAttempted: false,
    });
    expect(restarted.sessionId).toBeUndefined();
    // With every fallback used, a further busy failure is reported normally.
    const again = setup([
      json({ status: "failed", error: { message: "high demand" }, steps: [] }),
    ]);
    await store.save(run({ baseModel: "lite-a" }));
    await new Engine(store, undefined, { google: again.provider }).process(
      "google-run",
    );
    expect((await store.get("google-run"))?.status).toBe("failed");
  } finally {
    if (previous === undefined) delete process.env.GEMINI_FALLBACK_MODELS;
    else process.env.GEMINI_FALLBACK_MODELS = previous;
  }
});
it("stops at the time limit through /cancel, and keeps the agent's draft report", async () => {
  const urls: string[] = [];
  const fetcher = vi.fn(async (url: unknown) => {
    const u = String(url);
    urls.push(u);
    if (u.endsWith("/cancel"))
      return json({ id: "int-1", status: "cancelled" });
    if (u.includes("/files") && u.includes("alt=media"))
      return new Response(
        "# Draft\n\nFindings so far, [source](https://example.gov/a).",
      );
    if (u.includes("/files"))
      return json({
        files: [
          {
            type: "FILE",
            path: "workspace/outputs/report.md",
            size_bytes: "60",
          },
        ],
      });
    // No final message: the agent was stopped mid-research.
    return json({ status: "cancelled", environment_id: "env-1", steps: [] });
  }) as unknown as typeof fetch;
  const provider = new GoogleProvider(
    "k",
    "agent",
    "model",
    join(directory, "cache"),
    { tools: [] },
    fetcher,
    undefined,
    undefined,
    [],
  );
  await store.save(
    run({
      maxMinutes: 3,
      startedAt: new Date(Date.now() - 4 * 60_000).toISOString(),
    }),
  );
  await new Engine(store, undefined, { google: provider }).process(
    "google-run",
  );
  const saved = (await store.get("google-run"))!;
  expect(urls.some((u) => u.endsWith("/interactions/int-1/cancel"))).toBe(true);
  expect(urls.some((u) => u.includes(":cancel"))).toBe(false);
  expect(saved.status).toBe("partial");
  expect(saved.error).toBeUndefined();
  expect(saved.report).toContain("Findings so far");
  expect(saved.reportParts![0].reason).toContain("time limit");
});
it("never fails a run because a stop request was refused", async () => {
  let cancels = 0;
  const fetcher = vi.fn(async (url: unknown) => {
    const u = String(url);
    if (u.endsWith("/cancel")) {
      cancels++;
      return json({ error: { message: "Method not found." } }, 404);
    }
    return json({ status: "in_progress", steps: [] });
  }) as unknown as typeof fetch;
  const provider = new GoogleProvider(
    "k",
    "agent",
    "model",
    join(directory, "cache"),
    { tools: [] },
    fetcher,
    undefined,
    undefined,
    [],
  );
  await store.save(
    run({
      startedAt: new Date(Date.now() - 60 * 60_000).toISOString(),
      maxMinutes: 5,
    }),
  );
  const engine = new Engine(store, undefined, { google: provider });
  await engine.process("google-run");
  await engine.process("google-run");
  const saved = (await store.get("google-run"))!;
  expect(saved.status).not.toBe("failed");
  expect(saved.error).toBeUndefined();
  // Sent once, not on every poll.
  expect(cancels).toBe(1);
});
it("leaves the token budget to Google, whose total includes cached tokens", async () => {
  const { provider, fetcher } = setup([
    json({
      status: "in_progress",
      steps: [],
      usage: { total_tokens: 900_000 },
    }),
  ]);
  await store.save(run({ maxTokens: 100_000 }));
  await new Engine(store, undefined, { google: provider }).process(
    "google-run",
  );
  const saved = (await store.get("google-run"))!;
  expect(saved.cancelRequested).toBeFalsy();
  expect(saved.status).toBe("running");
  expect(fetcher.mock.calls.some(([u]) => String(u).includes("cancel"))).toBe(
    false,
  );
});
it("explains a run stopped at its limit before the agent saved anything", async () => {
  const fetcher = vi.fn(async (url: unknown) => {
    const u = String(url);
    if (u.endsWith("/cancel"))
      return json({ id: "int-1", status: "cancelled" });
    if (u.includes("/files"))
      return json(
        { error: { message: "Path 'workspace/outputs' not found" } },
        404,
      );
    return json({ status: "cancelled", environment_id: "env-1", steps: [] });
  }) as unknown as typeof fetch;
  const provider = new GoogleProvider(
    "k",
    "agent",
    "model",
    join(directory, "cache"),
    { tools: [] },
    fetcher,
    undefined,
    undefined,
    [],
  );
  await store.save(
    run({
      maxMinutes: 1,
      startedAt: new Date(Date.now() - 2 * 60_000).toISOString(),
    }),
  );
  await new Engine(store, undefined, { google: provider }).process(
    "google-run",
  );
  const saved = (await store.get("google-run"))!;
  expect(saved.status).toBe("cancelled");
  expect(saved.error).toContain("time limit");
  expect(saved.error).toContain("Continue the research");
  expect(
    saved.activities.some((a) => /could not all be cached/.test(a.text ?? "")),
  ).toBe(false);
  // How Google ended the turn is on record.
  expect(
    saved.activities.some((a) =>
      /Google ended this turn as "cancelled"/.test(a.text ?? ""),
    ),
  ).toBe(true);
});
it("falls back to the :cancel form only when /cancel does not exist", async () => {
  const urls: string[] = [];
  const fetcher = vi.fn(async (url: unknown) => {
    const u = String(url);
    urls.push(u);
    if (u.endsWith("/cancel"))
      return json({ error: { message: "Method not found." } }, 404);
    return json({ id: "int-9", status: "cancelled" });
  }) as unknown as typeof fetch;
  const provider = new GoogleProvider(
    "k",
    "agent",
    "model",
    join(directory, "cache"),
    { tools: [] },
    fetcher,
    undefined,
    undefined,
    [],
  );
  await provider.cancel("int-9");
  expect(urls.map((u) => u.split("/v1beta")[1])).toEqual([
    "/interactions/int-9/cancel",
    "/interactions/int-9:cancel",
  ]);
  // An interaction that already finished is not an error.
  const done = vi.fn(async () =>
    json({ error: { message: "Interaction is not running." } }, 400),
  ) as unknown as typeof fetch;
  await expect(
    new GoogleProvider(
      "k",
      "a",
      "m",
      join(directory, "c2"),
      { tools: [] },
      done,
      undefined,
      undefined,
      [],
    ).cancel("x"),
  ).resolves.toBeUndefined();
});
