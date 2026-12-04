import { test, expect, type Page } from "@playwright/test";
/** Home's composer opens the full research form with the question filled in. */
async function openForm(page: Page, workflow?: string) {
  await expect(
    page.getByRole("heading", { name: "What do you want to find out?" }),
  ).toBeVisible();
  await page
    .getByLabel("Research question")
    .fill("How are EV charging operators priced in India today?");
  await page.getByRole("button", { name: "Research", exact: true }).click();
  if (workflow) await page.getByRole("button", { name: workflow }).click();
}
test("market research, notes, sources, and download work end to end in demo mode", async ({
  page,
}) => {
  await page.goto("/");
  await openForm(page, "Market intelligence");
  await page.getByRole("button", { name: "Use an example" }).click();
  const title = "E2E Market " + Date.now();
  await page.getByLabel("Research title").fill(title);
  await page.getByRole("combobox", { name: "Run mode", exact: true }).click();
  await page
    .getByRole("option", { name: "Demo · no API usage", exact: true })
    .click();
  // The depth chosen on Home carries into the form.
  await expect(
    page
      .getByRole("dialog", { name: "Configure your research" })
      .getByRole("radio", { name: /Quick scan/ }),
  ).toHaveAttribute("aria-checked", "true");
  await expect(page.getByLabel("Time limit (minutes)")).toHaveValue("5");
  await expect(page.getByLabel("Token limit (thousands)")).toHaveValue("400");
  // Custom limits: any whole number of minutes and tokens.
  await page.getByLabel("Time limit (minutes)").fill("3");
  await page.getByLabel("Token limit (thousands)").fill("60");
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await expect(page.getByText("Here is what I understood")).toBeVisible({
    timeout: 20000,
  });
  await page.getByRole("radio", { name: "An internal briefing" }).click();
  await page.getByRole("button", { name: "Start research" }).click();
  await expect(page.getByText("Report ready", { exact: false })).toBeVisible({
    timeout: 20000,
  });
  await page.getByRole("tab", { name: "Notes", exact: true }).click();
  await page
    .getByRole("textbox", { name: "Research notes" })
    .fill("Durable E2E note");
  await page.getByRole("button", { name: "Save notes" }).click();
  await expect(page.getByText("Notes saved", { exact: true })).toBeVisible();
  await page.reload();
  await page.getByRole("button", { name: title, exact: true }).last().click();
  await page.getByRole("tab", { name: "Notes", exact: true }).click();
  await expect(
    page.getByRole("textbox", { name: "Research notes" }),
  ).toHaveValue("Durable E2E note");
  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download PDF" }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toMatch(/\.pdf$/);
  await page.getByRole("button", { name: "Other download formats" }).click();
  const wordPromise = page.waitForEvent("download");
  await page.getByRole("menuitem", { name: "Word (.docx)" }).click();
  expect((await wordPromise).suggestedFilename()).toMatch(/\.docx$/);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
});
test("sales workflow produces clearly labelled sample records and blocks CRM export", async ({
  page,
}) => {
  await page.goto("/");
  await openForm(page, "Sales research");
  await page.getByRole("button", { name: "Use an example" }).click();
  await page.getByLabel("Research title").fill("E2E Sales " + Date.now());
  await page
    .getByRole("dialog", { name: "Configure your research" })
    .getByRole("radio", { name: /Standard/ })
    .click();
  await page.getByRole("combobox", { name: "Run mode", exact: true }).click();
  await page
    .getByRole("option", { name: "Demo · no API usage", exact: true })
    .click();
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await expect(page.getByText("Here is what I understood")).toBeVisible({
    timeout: 20000,
  });
  await page.getByRole("radio", { name: "An internal briefing" }).click();
  await page.getByRole("button", { name: "Start research" }).click();
  await expect(page.getByRole("tab", { name: "Companies (2)" })).toBeVisible({
    timeout: 20000,
  });
  await page.getByRole("tab", { name: "Companies (2)" }).click();
  await expect(
    page.getByRole("heading", { name: "Example Fleet Systems" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Review export" }),
  ).toBeDisabled();
  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "CSV", exact: true }).click();
  expect((await downloadPromise).suggestedFilename()).toMatch(/\.csv$/);
});
test("evidence check, grounded questions and versions work in demo mode", async ({
  page,
}) => {
  await page.goto("/");
  await openForm(page);
  const title = "E2E Evidence " + Date.now();
  await page.getByLabel("Research title").fill(title);
  await page
    .getByLabel("Research brief")
    .fill(
      "How are EV charging operators priced in India and which tariffs apply?",
    );
  await page.getByRole("combobox", { name: "Run mode", exact: true }).click();
  await page
    .getByRole("option", { name: "Demo · no API usage", exact: true })
    .click();
  await page
    .getByRole("dialog", { name: "Configure your research" })
    .getByRole("radio", { name: /Deep dive/ })
    .click();
  await page.getByText("Ask me questions before researching").click();
  await page.getByRole("button", { name: "Start demo", exact: true }).click();
  await expect(
    page.locator(".trust-strip").getByText(/backed by their source/),
  ).toBeVisible({
    timeout: 30000,
  });
  await page.getByRole("tab", { name: /Evidence/ }).click();
  await expect(page.getByText("No source cited").first()).toBeVisible();
  await page.getByRole("tab", { name: "Ask", exact: true }).click();
  await page
    .getByLabel("Ask a question about this research")
    .fill("Who regulates hydrogen fuel stations?");
  await page.getByRole("button", { name: "Ask", exact: true }).click();
  await expect(page.getByText("Not in this research")).toBeVisible();
  await page.getByRole("button", { name: "Research this" }).click();
  await expect(page.getByLabel("Keep the research going")).toHaveValue(
    /hydrogen/,
  );
  await page.getByRole("tab", { name: /Versions/ }).click();
  await page.getByRole("button", { name: "Refresh research" }).click();
  await expect(page.getByRole("tab", { name: "Versions (2)" })).toBeVisible({
    timeout: 30000,
  });
  await page.getByRole("tab", { name: "Versions (2)" }).click();
  await expect(page.getByText(/\+\d+ lines/)).toBeVisible();
});
test("the voice assistant button is always visible and opens the panel", async ({
  page,
}) => {
  await page.goto("/");
  const fab = page.getByRole("button", { name: "Talk to Octo" });
  await expect(fab).toBeVisible();
  const box = (await fab.boundingBox())!;
  expect(box.width).toBeGreaterThanOrEqual(48);
  await fab.click();
  await expect(
    page.getByRole("dialog", { name: "Octo voice assistant" }),
  ).toBeVisible();
  await expect(page.getByLabel("Type to Octo")).toBeVisible();
  await page.getByRole("button", { name: "Close voice assistant" }).click();
  await expect(
    page.getByRole("dialog", { name: "Octo voice assistant" }),
  ).toHaveCount(0);
});
test("the voice assistant can start research with a spoken time limit", async ({
  page,
}) => {
  const title = "Voice started " + Date.now();
  // Stand in for Gemini: the push-to-talk reply asks Octo to start research.
  await page.route("**/api/voice/turn", (route) =>
    route.fulfill({
      json: {
        transcript: "Research Pix merchant growth in 3 minutes and start it",
        reply: "Starting it now.",
        command: {
          name: "start_research",
          title,
          brief: "How fast is Pix growing among merchants in Brazil?",
          workflow: "general",
          depth: "quick",
          minutes: 3,
        },
        model: "test",
      },
    }),
  );
  await page.goto("/");
  await page.getByRole("button", { name: "Talk to Octo" }).click();
  await page
    .getByLabel("Type to Octo")
    .fill("Research Pix in 3 minutes, start it");
  await page.getByLabel("Type to Octo").press("Enter");
  await expect(page.getByText(/Started "Voice started/)).toBeVisible({
    timeout: 15000,
  });
  await page.getByRole("button", { name: "Close voice assistant" }).click();
  await expect(page.getByRole("heading", { name: title })).toBeVisible();
  await expect(page.getByText("Quick scan · 3 minute limit")).toBeVisible();
  // Let the demo run finish so later tests can start their own.
  await expect(page.getByText("Report ready", { exact: false })).toBeVisible({
    timeout: 30000,
  });
});
test("quick questions get a web answer with sources, not a research run", async ({
  page,
}) => {
  await page.route("**/api/voice/turn", (route) =>
    route.fulfill({
      json: {
        transcript: "Who won the Formula One championship last year?",
        reply: "Lando Norris won the 2025 Formula One drivers' title.",
        sources: [{ title: "formula1.com", url: "https://www.formula1.com/" }],
        model: "test",
      },
    }),
  );
  await page.goto("/");
  const before = await page.request.get("/api/runs").then((r) => r.json());
  await page.getByRole("button", { name: "Talk to Octo" }).click();
  await page
    .getByLabel("Type to Octo")
    .fill("Who won the Formula One championship last year?");
  await page.getByLabel("Type to Octo").press("Enter");
  await expect(page.getByText("Lando Norris won the 2025")).toBeVisible();
  await expect(
    page.getByRole("link", { name: "formula1.com" }),
  ).toHaveAttribute("href", "https://www.formula1.com/");
  const after = await page.request.get("/api/runs").then((r) => r.json());
  expect(after.length).toBe(before.length);
});
test("the voice assistant operates the interface: opens the form, fills it and starts research", async ({
  page,
}) => {
  const title = "Screen driven " + Date.now();
  const steps = [
    { name: "click", target: "New research" },
    { name: "type_text", target: "Research title", text: title },
    {
      name: "type_text",
      target: "Research brief",
      text: "How fast is Pix growing among small merchants in Brazil?",
    },
    { name: "choose_option", target: "Run mode", text: "Demo" },
    { name: "click", target: "Quick scan" },
    { name: "click", target: "Ask me questions before researching" },
    { name: "click", target: "Start demo" },
  ];
  const screens: string[] = [];
  await page.route("**/api/voice/turn", async (route) => {
    screens.push(String(route.request().postDataJSON()?.screen ?? ""));
    const command = steps.shift();
    await route.fulfill({
      json: { transcript: "next", reply: "Done.", command, model: "test" },
    });
  });
  await page.goto("/");
  await page.getByRole("button", { name: "Talk to Octo" }).click();
  const box = page.getByLabel("Type to Octo");
  const expected = [
    /Clicked "New research/,
    /Typed into "Research title"/,
    /Typed into "Research brief"/,
    /Chose "Demo/,
    /Clicked "Quick scan/,
    /Clicked "Ask me questions/,
    /Clicked "Start demo"/,
  ];
  for (const [i, text] of expected.entries()) {
    await box.fill(`step ${i + 1}`);
    await box.press("Enter");
    await expect(page.locator(".voice-notice")).toHaveText(text, {
      timeout: 10000,
    });
  }
  // Every request told the assistant what was on screen, with numbered controls.
  expect(screens[0]).toContain("Controls");
  expect(screens[1]).toMatch(/field "Research title"/);
  await page.getByRole("button", { name: "Close voice assistant" }).click();
  await expect(page.getByRole("heading", { name: title })).toBeVisible({
    timeout: 15000,
  });
  await expect(page.getByText(/Quick scan · \d+ minute limit/)).toBeVisible();
  await expect(page.getByText("Report ready", { exact: false })).toBeVisible({
    timeout: 30000,
  });
});
