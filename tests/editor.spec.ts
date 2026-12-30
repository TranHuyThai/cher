import { test, expect } from "@playwright/test";
test("edit, switch, render and reopen", async ({ page }) => {
  await page.goto("/");
  const answer = page.getByRole("textbox", { name: "Your working" });
  await expect(page.locator(".prompt .katex-display")).toHaveCount(1);
  const text = "**Cost** $n$\n\n$$\nx^2\n$$";
  await answer.fill(text);
  await page.getByRole("button", { name: "Q2", exact: true }).click();
  await expect(answer).toHaveValue("");
  await answer.fill("Second");
  await page.getByRole("button", { name: "Q1", exact: true }).click();
  await expect(answer).toHaveValue(text);
  await page.getByText("Preview").click();
  await expect(page.locator(".answer strong")).toHaveText("Cost");
  await expect(page.locator(".answer .katex")).toHaveCount(2);
  await page.keyboard.press("Control+s");
  await expect(page.getByRole("status")).toHaveText("Saved");
  await page.reload();
  await expect(answer).toHaveValue(text);
  await page.getByRole("button", { name: "Q2", exact: true }).click();
  await expect(answer).toHaveValue("Second");
});
test("narrow drawer, manual prompt, autosave and wide math", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page.getByLabel("Open questions").click();
  await page.getByRole("dialog").getByLabel("Add question").click();
  await page.getByLabel("Question prompt").fill("New prompt");
  await page.getByText("Done").click();
  await page
    .getByLabel("Your working")
    .fill("$$\n" + "x+".repeat(100) + "1\n$$");
  await expect(page.getByRole("status")).toHaveText("Saved");
  await page.reload();
  await page.getByLabel("Open questions").click();
  await page.getByRole("dialog").getByText("Q4").click();
  await expect(page.getByText("New prompt")).toBeVisible();
  await page.getByText("Preview").click();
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
  const answer = page.getByRole("textbox", { name: "Your working" });
  await answer.fill("Keep me");
  await page.evaluate(() => localStorage.setItem("cher.booklet.v1", "{"));
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("status")).toHaveText("Save failed");
  await expect(answer).toHaveValue("Keep me");
  await page.evaluate(() => localStorage.removeItem("cher.booklet.v1"));
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("status")).toHaveText("Saved");
  await page.reload();
  await expect(answer).toHaveValue("Keep me");
});

test("correct a prompt, collapse, drag and reopen with the same answer", async ({
  page,
}) => {
  await page.goto("/");
  const question = (name: string) =>
    page.getByRole("button", { name, exact: true });
  await question("Edit question").click();
  await page.getByLabel("Question prompt").fill("Corrected $x$");
  await question("Done").click();
  await expect(page.locator(".prompt .katex")).toHaveCount(1);
  await page.getByLabel("Your working").fill("Solution");
  await question("Hide sidebar").click();
  await expect(question("Q1")).toBeHidden();
  await question("Show sidebar").click();
  await question("Q1").dragTo(question("Q3"));
  await expect(question("Q3")).toHaveAttribute("aria-current", "page");
  await expect(page.getByText("Page 1")).toBeVisible();
  await expect(page.getByRole("status")).toHaveText("Saved");
  await page.reload();
  await question("Q3").click();
  await expect(page.locator(".prompt")).toContainText("Corrected");
  await expect(page.getByLabel("Your working")).toHaveValue("Solution");
  await question("Q3").press("Alt+ArrowUp");
  await expect(question("Q2")).toHaveAttribute("aria-current", "page");
});

test("cancel and confirm deletion through to an empty booklet", async ({
  page,
}) => {
  await page.goto("/");
  const first = page.getByRole("button", { name: "Q1", exact: true });
  async function remove() {
    await first.hover();
    await page.getByRole("button", { name: "Delete Q1" }).click();
  }
  await remove();
  await page.getByRole("button", { name: "Cancel" }).click();
  await expect(page.getByText("Page 1")).toBeVisible();
  for (let i = 0; i < 3; i++) {
    await remove();
    await page.getByRole("button", { name: "Delete", exact: true }).click();
  }
  await expect(page.getByRole("status")).toHaveText("Saved");
  await page.reload();
  await page.getByText("Add your first question").click();
  await expect(first).toHaveAttribute("aria-current", "page");
});
