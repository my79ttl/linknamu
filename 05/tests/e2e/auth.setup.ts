import { expect, test } from "@playwright/test";
import { AUTH_FILE, signIn } from "./auth";

test("sign in as alice for the other specs", async ({ page }) => {
  await signIn(page, "alice");
  await expect(page.getByRole("group", { name: "내 계정" })).toContainText("alice");
  await page.context().storageState({ path: AUTH_FILE });
});
