import { test, expect } from "@playwright/test";
test("edit, switch, render and reopen", async ({ page }) => {
  await page.goto("/");
  await page
    .getByRole("button", { name: "Computer science practice", exact: true })
    .click();
  const answer = page.getByRole("textbox", { name: "Your working" });
  await expect(page.locator(".prompt .katex-display")).toHaveCount(1);
  const text = "**Cost** $n$\n\n$$\nx^2\n$$";
  await page.getByRole("region", { name: "Answer preview" }).dblclick();
  await expect(answer).toBeFocused();
  await answer.fill(text);
  await page.getByRole("button", { name: "Q2", exact: true }).click();
  await page.getByRole("button", { name: "Edit", exact: true }).click();
  await expect(answer).toHaveValue("");
  await answer.fill("Second");
  await page.getByRole("button", { name: "Q1", exact: true }).click();
  await page.getByRole("region", { name: "Answer preview" }).dblclick();
  await expect(answer).toBeFocused();
  await expect(answer).toHaveValue(text);
  await page.getByText("Preview").click();
  await expect(page.locator(".answer strong")).toHaveText("Cost");
  await expect(page.locator(".answer .katex")).toHaveCount(2);
  await page.keyboard.press("Control+s");
  await expect(page.getByRole("status")).toHaveText(/^Saved .*:[0-9]{2}/);
  await page.reload();
  await page
    .getByRole("button", { name: "Computer science practice", exact: true })
    .click();
  await page.getByRole("button", { name: "Edit", exact: true }).click();
  await expect(answer).toHaveValue(text);
  await page.getByRole("button", { name: "Q2", exact: true }).click();
  await page.getByRole("button", { name: "Edit", exact: true }).click();
  await expect(answer).toHaveValue("Second");
});
test("narrow drawer, manual prompt, autosave and wide math", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page
    .getByRole("button", { name: "Computer science practice", exact: true })
    .click();
  await page.getByLabel("Open questions").click();
  await page.getByRole("dialog").getByLabel("Add question").click();
  await page.getByLabel("Question prompt").fill("New prompt");
  await page.getByText("Done").click();
  await page.getByRole("button", { name: "Edit", exact: true }).click();
  await page
    .getByLabel("Your working")
    .fill("$$\n" + "x+".repeat(100) + "1\n$$");
  await expect(page.getByRole("status")).toHaveText(/^Saved .*:[0-9]{2}/);
  await page.reload();
  await page
    .getByRole("button", { name: "Computer science practice", exact: true })
    .click();
  await page.getByLabel("Open questions").click();
  await page.getByRole("dialog").getByText("Q4").click();
  await expect(page.locator(".prompt").getByText("New prompt")).toBeVisible();
  await expect(page.locator(".answer .katex-display")).toBeVisible();
  for (const selector of ["body", "article"])
    expect(
      await page
        .locator(selector)
        .evaluate((el) => el.scrollWidth <= el.clientWidth),
    ).toBeTruthy();
});
test("invalid storage stays untouched", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("cher.booklet.v1", "{"));
  await page.goto("/");
  await expect(page.getByRole("alert")).toContainText("Could not load");
  await expect(page.getByRole("textbox")).toHaveCount(0);
  expect(
    await page.evaluate(() => localStorage.getItem("cher.booklet.v1")),
  ).toBe("{");
});

test("failed save keeps the draft available for retry", async ({ page }) => {
  await page.goto("/");
  await page
    .getByRole("button", { name: "Computer science practice", exact: true })
    .click();
  const answer = page.getByRole("textbox", { name: "Your working" });
  await page.getByRole("button", { name: "Edit", exact: true }).click();
  await answer.fill("Keep me");
  const original = await page.evaluate(() =>
    localStorage.getItem("cher.library.v1")!,
  );
  await page.evaluate(() => localStorage.setItem("cher.library.v1", "{"));
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("status")).toHaveText("Save failed");
  await expect(answer).toHaveValue("Keep me");
  await page.evaluate(
    (value) => localStorage.setItem("cher.library.v1", value),
    original,
  );
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("status")).toHaveText(/^Saved .*:[0-9]{2}/);
  await page.reload();
  await page
    .getByRole("button", { name: "Computer science practice", exact: true })
    .click();
  await page.getByRole("button", { name: "Edit", exact: true }).click();
  await expect(answer).toHaveValue("Keep me");
});

test("correct a prompt, collapse, drag and reopen with the same answer", async ({
  page,
}) => {
  await page.goto("/");
  await page
    .getByRole("button", { name: "Computer science practice", exact: true })
    .click();
  const question = (name: string) =>
    page.getByRole("button", { name, exact: true });
  await question("Edit question").click();
  await page.getByLabel("Question prompt").fill("Corrected $x$");
  await question("Done").click();
  await expect(page.locator(".prompt .katex")).toHaveCount(1);
  await page.getByRole("button", { name: "Edit", exact: true }).click();
  await page.getByLabel("Your working").fill("Solution");
  await question("Hide sidebar").click();
  await expect(question("Q1")).toBeHidden();
  await question("Show sidebar").click();
  await question("Q1").dragTo(question("Q3"));
  await expect(question("Q3")).toHaveAttribute("aria-current", "page");
  await expect(page.getByText("Page 1", { exact: true })).toBeVisible();
  await expect(page.getByRole("status")).toHaveText(/^Saved .*:[0-9]{2}/);
  await page.reload();
  await page
    .getByRole("button", { name: "Computer science practice", exact: true })
    .click();
  await question("Q3").click();
  await expect(page.locator(".prompt")).toContainText("Corrected");
  await page.getByRole("button", { name: "Edit", exact: true }).click();
  await expect(page.getByLabel("Your working")).toHaveValue("Solution");
  await question("Q3").press("Alt+ArrowUp");
  await expect(question("Q2")).toHaveAttribute("aria-current", "page");
});

test("cancel and confirm deletion through to an empty booklet", async ({
  page,
}) => {
  await page.goto("/");
  await page
    .getByRole("button", { name: "Computer science practice", exact: true })
    .click();
  const first = page.getByRole("button", { name: "Q1", exact: true });
  async function remove() {
    await first.hover();
    await page.getByRole("button", { name: "Delete Q1" }).click();
  }
  await remove();
  await page.getByRole("button", { name: "Cancel" }).click();
  await expect(page.getByText("Page 1", { exact: true })).toBeVisible();
  for (let i = 0; i < 3; i++) {
    await remove();
    await page.getByRole("button", { name: "Delete", exact: true }).click();
  }
  await expect(page.getByRole("status")).toHaveText(/^Saved .*:[0-9]{2}/);
  await page.reload();
  await page
    .getByRole("button", { name: "Computer science practice", exact: true })
    .click();
  await page.getByText("Add your first question").click();
  await expect(first).toHaveAttribute("aria-current", "page");
});

test("drop below the last row and back in a gap", async ({ page }) => {
  await page.goto("/");
  await page
    .getByRole("button", { name: "Computer science practice", exact: true })
    .click();
  const rows = page.locator("aside .question-row");
  async function drag(from: number, to: number, offset: number) {
    await expect
      .poll(() =>
        rows.evaluateAll((items) =>
          items.every((row) => !row.getAnimations().length),
        ),
      )
      .toBe(true);
    const start = await rows.nth(from).boundingBox();
    const end = await rows.nth(to).boundingBox();
    await page.mouse.move(start!.x + 20, start!.y + 24);
    await page.mouse.down();
    await page.mouse.move(end!.x + 20, end!.y + end!.height + offset, {
      steps: 12,
    });
    await page.mouse.up();
  }
  await drag(0, 2, 4);
  await expect(rows.last()).toContainText("recurrence");
  await drag(2, 1, 2);
  await expect(rows.nth(1)).toContainText("recurrence");
  await expect(page.getByText("Page 1", { exact: true })).toBeVisible();
});

test("long answers grow the document in edit and preview modes", async ({
  page,
}) => {
  await page.goto("/");
  await page
    .getByRole("button", { name: "Computer science practice", exact: true })
    .click();
  const article = page.locator("article");
  await page.getByRole("button", { name: "Edit", exact: true }).click();
  const editor = page.getByLabel("Your working");
  await editor.fill(
    "A long paragraph with $n$.\n\n".repeat(80) + "Last paragraph",
  );
  await editor.press("Control+Home");
  await editor.press("Control+End");
  await expect
    .poll(() => article.evaluate((el) => el.scrollTop))
    .toBeGreaterThan(0);
  expect(
    await editor.evaluate((el) => el.scrollHeight - el.clientHeight),
  ).toBeLessThanOrEqual(1);
  await page.getByText("Preview").click();
  const preview = page.getByRole("region", { name: "Answer preview" });
  await preview.focus();
  await preview.press("End");
  await expect(page.getByText("Last paragraph")).toBeInViewport();
  expect(
    await preview.evaluate((el) => el.scrollHeight - el.clientHeight),
  ).toBe(0);
  expect(await article.evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
});

test("drag, scroll and remember the question height separately", async ({
  page,
}) => {
  await page.goto("/");
  await page
    .getByRole("button", { name: "Computer science practice", exact: true })
    .click();
  const divider = page.getByRole("separator", { name: "Question height" });
  const prompt = page.locator(".prompt");
  const initial = await prompt.evaluate((el) => el.clientHeight);
  const box = (await divider.boundingBox())!;
  const x = box.x + box.width / 2,
    y = box.y + box.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x, y - initial + 70, { steps: 8 });
  await page.mouse.up();
  await expect.poll(() => prompt.evaluate((el) => el.clientHeight)).toBe(70);
  await prompt.hover();
  await page.mouse.wheel(0, 55);
  await expect
    .poll(() => prompt.evaluate((el) => el.scrollTop))
    .toBeGreaterThan(0);
  expect(await page.locator("article").evaluate((el) => el.scrollTop)).toBe(0);
  await page.getByRole("button", { name: "Q2", exact: true }).click();
  await divider.press("Home");
  await expect(prompt).toHaveCSS("max-height", "0px");
  await page.getByRole("button", { name: "Q1", exact: true }).click();
  await expect(prompt).toHaveCSS("max-height", "70px");
  await expect(page.getByRole("status")).toContainText("Saved");
  await page.reload();
  await page
    .getByRole("button", { name: "Computer science practice", exact: true })
    .click();
  await expect(prompt).toHaveCSS("max-height", "70px");
  await divider.press("End");
  await expect(prompt).toHaveCSS("max-height", "none");
  await page.getByRole("button", { name: "Q2", exact: true }).click();
  await expect(prompt).toHaveCSS("max-height", "0px");
  await divider.press("Enter");
  await expect(prompt).toHaveCSS("max-height", "none");
});

test("autosave during continuous typing and preserve the save time on reload", async ({
  page,
}) => {
  await page.clock.install();
  await page.goto("/");
  await page
    .getByRole("button", { name: "Computer science practice", exact: true })
    .click();
  const answer = page.getByLabel("Your working");
  const time = page.locator("header time");
  await page.getByRole("button", { name: "Edit", exact: true }).click();
  await expect(answer).toBeVisible();
  await page.clock.pauseAt(
    new Date(await page.evaluate(() => Date.now() + 2000)),
  );
  for (let n = 0; n < 13; n++) {
    await answer.fill("draft " + n);
    await page.clock.runFor(400);
  }
  await expect(time).toBeVisible();
  const saved = await time.getAttribute("datetime");
  await page.reload();
  await page
    .getByRole("button", { name: "Computer science practice", exact: true })
    .click();
  await page.getByRole("button", { name: "Edit", exact: true }).click();
  await expect(answer).toHaveValue("draft 12");
  await expect(time).toHaveAttribute("datetime", saved!);
});

test("dragging moves adjacent rows before releasing the pointer", async ({
  page,
}) => {
  await page.goto("/");
  await page
    .getByRole("button", { name: "Computer science practice", exact: true })
    .click();
  const rows = page.locator("aside .question-row");
  const first = (await rows.first().boundingBox())!;
  const second = rows.nth(1);
  const next = (await second.boundingBox())!;
  const x = first.x + 20;
  await page.mouse.move(x, first.y + 24);
  await page.mouse.down();
  await page.mouse.move(x, next.y + 24, { steps: 6 });
  await expect
    .poll(async () => Math.round((await second.boundingBox())!.y))
    .toBe(Math.round(first.y));
  await page.mouse.up();
  await expect(rows.nth(1)).toContainText("recurrence");
});

test("working preview preserves single, leading, repeated and trailing lines", async ({
  page,
}) => {
  await page.goto("/");
  await page
    .getByRole("button", { name: "Computer science practice", exact: true })
    .click();
  const source = "\nFirst\nSecond\n\n\n\nThird\n\n";
  await page.getByRole("button", { name: "Edit", exact: true }).click();
  await page.getByLabel("Your working").fill(source);
  await page.getByText("Preview").click();
  const preview = page.locator(".answer");
  await expect(preview.locator("br")).toHaveCount(1);
  const measures = await preview.evaluate((el) => {
    const line = parseFloat(getComputedStyle(el).lineHeight);
    return Array.from(
      el.children,
      (child) => child.getBoundingClientRect().height / line,
    );
  });
  expect(measures.map(Math.round)).toEqual([1, 2, 3, 1, 2]);
  await expect(page.getByRole("status")).toContainText("Saved");
  await page.reload();
  await page
    .getByRole("button", { name: "Computer science practice", exact: true })
    .click();
  await page.getByRole("button", { name: "Edit", exact: true }).click();
  await expect(page.getByLabel("Your working")).toHaveValue(source);
});

test("answer spacing respects code, lists, math and ordinary question rendering", async ({
  page,
}) => {
  await page.goto("/");
  await page
    .getByRole("button", { name: "Computer science practice", exact: true })
    .click();
  await page.getByRole("button", { name: "Edit question" }).click();
  await page.getByLabel("Question prompt").fill("one\ntwo\n\n\nthree");
  await page.getByText("Done").click();
  await expect(
    page.locator(".prompt br, .prompt [aria-hidden=true]"),
  ).toHaveCount(0);
  await page.getByRole("button", { name: "Edit", exact: true }).click();
  const source = [
    "### Step 1",
    "",
    "$$",
    "x^2 +",
    "y^2",
    "$$",
    "",
    "",
    "",
    "1. First",
    "",
    "",
    "2. Second",
    "",
    "~~~",
    "line one",
    "",
    "line two",
    "~~~",
  ].join("\n");
  await page.getByLabel("Your working").fill(source);
  await page.getByText("Preview").click();
  await expect(page.locator(".answer .katex-display")).toHaveCount(1);
  const items = page.locator(".answer ol li");
  await expect(items).toHaveCount(2);
  expect(
    await items
      .last()
      .evaluate((el) =>
        Math.round(
          parseFloat(getComputedStyle(el).marginTop) /
            parseFloat(getComputedStyle(el).lineHeight),
        ),
      ),
  ).toBe(2);
  await expect(page.locator(".answer pre code")).toHaveText(
    /line one\n\nline two/,
  );
  await expect(page.locator(".answer br")).toHaveCount(0);
});

test("working pages save separately, navigate and delete with confirmation", async ({
  page,
}) => {
  await page.goto("/");
  await page
    .getByRole("button", { name: "Computer science practice", exact: true })
    .click();
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  const preview = page.getByRole("region", { name: "Answer preview" });
  await expect(button("Delete page")).toBeDisabled();
  await button("Edit").click();
  await page.getByLabel("Your working").fill("Original");
  await button("Add page").click();
  await expect(page.getByText("2 / 2")).toBeVisible();
  await preview.dblclick();
  await page.getByLabel("Your working").fill("Part **two** $x$");
  await button("Previous page").click();
  await expect(preview).toHaveText("Original");
  await button("Q2").click();
  await expect(page.getByText("1 / 1")).toBeVisible();
  await expect(page.getByRole("status")).toContainText("Saved");
  await page.reload();
  await page
    .getByRole("button", { name: "Computer science practice", exact: true })
    .click();
  await button("Next page").click();
  await expect(preview.locator("strong")).toHaveText("two");
  await expect(preview.locator(".katex")).toHaveCount(1);
  await button("Delete page").click();
  await button("Cancel").click();
  await expect(page.getByText("2 / 2")).toBeVisible();
  await button("Previous page").click();
  await button("Delete page").click();
  await button("Delete").click();
  await expect(button("Delete page")).toBeDisabled();
  await expect(page.getByRole("status")).toContainText("Saved");
  await page.reload();
  await page
    .getByRole("button", { name: "Computer science practice", exact: true })
    .click();
  await expect(preview.locator("strong")).toHaveText("two");
  await expect(button("Next page")).toBeDisabled();
});

test("sidebar drag, keyboard, reset and remembered width", async ({ page }) => {
  await page.goto("/");
  await page
    .getByRole("button", { name: "Computer science practice", exact: true })
    .click();
  const handle = page.getByRole("separator", {
    name: "Questions sidebar width",
  });
  const start = (await handle.boundingBox())!;
  const x = start.x + 8,
    y = start.y + 100;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 90, y, { steps: 8 });
  await page.mouse.up();
  await expect
    .poll(async () => (await handle.boundingBox())?.x)
    .toBe(start.x + 90);
  await page.reload();
  await page
    .getByRole("button", { name: "Computer science practice", exact: true })
    .click();
  await expect(handle).toBeVisible();
  expect((await handle.boundingBox())!.x).toBe(start.x + 90);
  await handle.press("ArrowLeft");
  expect((await handle.boundingBox())!.x).toBe(start.x + 74);
  await handle.dblclick();
  expect((await handle.boundingBox())!.x).toBe(start.x);
  await page.setViewportSize({ width: 375, height: 812 });
  await expect(handle).toBeHidden();
  await page.getByLabel("Add page").click();
  await expect(page.getByText("2 / 2")).toBeVisible();
  expect(
    await page
      .locator("article")
      .evaluate((el) => el.scrollWidth <= el.clientWidth),
  ).toBe(true);
});
