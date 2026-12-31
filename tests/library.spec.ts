import { expect, test } from "@playwright/test";
import sample from "../src/sample.json" with { type: "json" };

test("organize, edit, reopen and delete nested items", async ({ page }) => {
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  const open = (name: string) =>
    page.locator(".entry").getByRole("button", { name, exact: true }).click();
  const dialog = page.getByRole("dialog");
  async function create(kind: string, name: string) {
    await button("New " + kind).click();
    await dialog.getByRole("textbox").fill(name);
    await button("Create").click();
    await expect(dialog).toHaveCount(0);
  }
  async function manage(name: string, op: string, value?: string) {
    await button("Manage " + name).click();
    await dialog.getByRole("button", { name: op, exact: true }).click();
    if (op === "Rename") await dialog.getByRole("textbox").fill(value!);
    if (op === "Move")
      await dialog.getByRole("combobox").selectOption({ label: value! });
    await dialog.getByRole("button", { name: op, exact: true }).click();
    await expect(dialog).toHaveCount(0);
  }
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Library" })).toBeVisible();
  await create("folder", "Term");
  await create("folder", "Course");
  await manage("Term", "Rename", "Year");
  await manage("Course", "Move", "Year");
  await open("Year");
  await open("Course");
  await create("booklet", "Tutorial");
  await open("Tutorial");
  await button("Add your first question").click();
  await page.getByLabel("Question prompt").fill("Solve $x$");
  await button("Done").click();
  await button("Edit").click();
  await page.getByLabel("Your working").fill("Preserve this");
  await button("Back to Library").click();
  await manage("Tutorial", "Rename", "Practice");
  await manage("Practice", "Move", "Year");
  await page.reload();
  await open("Year");
  await open("Practice");
  await expect(page.locator(".answer")).toHaveText("Preserve this");
  await button("Back to Library").click();
  await manage("Practice", "Delete");
  await page.locator(".crumbs").getByText("Library").click();
  await manage("Year", "Delete");
  await page.reload();
  await expect(button("Computer science practice")).toBeVisible();
  await expect(button("Manage Year")).toHaveCount(0);
});

test("legacy migration, duplicate names and narrow sidebar", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page.evaluate((sample) => {
    localStorage.removeItem("cher.library.v1");
    sample.questions[0].answerMarkdown = "Old work";
    localStorage.setItem("cher.booklet.v1", JSON.stringify(sample));
  }, sample);
  await page.reload();
  await page.getByText(sample.title).click();
  await expect(page.locator(".answer")).toHaveText("Old work");
  await page.getByLabel("Back to Library").click();
  await page.getByLabel("Toggle folders").click();
  await page.getByText("Recently modified").click();
  await expect(
    page.getByRole("heading", { name: "Recently modified" }),
  ).toBeVisible();
  await page.locator(".crumbs").getByText("Library").click();
  await page.getByLabel("New booklet", { exact: true }).click();
  await page.getByRole("textbox").fill(sample.title);
  await page.getByRole("button", { name: "Create", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("already");
  await page.keyboard.press("Escape");
  expect(
    await page.evaluate(() => document.body.scrollWidth <= innerWidth),
  ).toBeTruthy();
});

test("drag booklets and folders into cards, the sidebar and breadcrumbs", async ({
  page,
}) => {
  await page.goto("/");
  const btn = (name: string) => page.getByRole("button", { name, exact: true });
  const entry = (name: string) =>
    page.locator(".entry").getByRole("button", { name, exact: true });
  for (const name of ["Year", "Course"]) {
    await btn("New folder").click();
    await page.getByRole("textbox").fill(name);
    await btn("Create").click();
    await expect(entry(name)).toBeVisible();
  }
  await entry(sample.title).dragTo(entry("Course"));
  await expect(entry(sample.title)).toHaveCount(0);
  await entry("Course").dragTo(page.locator("aside").getByText("Year"));
  await expect(entry("Course")).toHaveCount(0);
  await page.reload();
  await entry("Year").click();
  await entry("Course").click();
  await btn("Toggle folders").click();
  await expect(page.locator("aside")).toBeHidden();
  await entry(sample.title).dragTo(
    page.locator(".crumbs").getByText("Library"),
  );
  await expect(entry(sample.title)).toHaveCount(0);
  await page.locator(".crumbs").getByText("Library").click();
  await entry(sample.title).click();
  await expect(page.locator("header button").first()).toHaveAccessibleName(
    "Back to Library",
  );
  await btn("Back to Library").click();
  await expect(entry(sample.title)).toBeVisible();
});
