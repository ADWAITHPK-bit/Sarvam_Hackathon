import { test, expect } from "@playwright/test";

// Real rendered UI checks without fake API responses or injected sessions.
// These checks do not satisfy the authenticated, real-provider sender gate.
test("honest empty state, protected recording, and keyboard-accessible dialog", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "A little of your day. A lot closer to home." })).toBeVisible();
  await expect(page.getByRole("button", { name: "Translate & review" })).toBeDisabled();
  await expect(page.getByText("Original transcript", { exact: true })).not.toBeVisible();
  await page.getByRole("button", { name: "Start recording", exact: true }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).not.toBeVisible();
});

test("mobile layout stays within viewport", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await expect(page.getByRole("button", { name: "Start recording", exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.screenshot({ path: "test-results/sender-mobile.png", fullPage: true });
});
