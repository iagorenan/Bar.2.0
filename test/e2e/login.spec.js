import { test, expect } from "@playwright/test";

test.describe("Login", () => {
  test("página de login carrega", async ({ page }) => {
    await page.goto("/login");
    await expect(page.getByLabel("Email")).toBeVisible();
    await expect(page.getByLabel("Password")).toBeVisible();
    await expect(page.getByRole("button", { name: "Log in" })).toBeVisible();
  });

  test("login com credenciais inválidas mostra erro", async ({ page }) => {
    await page.goto("/login");
    await page.getByLabel("Email").fill("naoexiste@example.com");
    await page.getByLabel("Password").fill("senha-errada-123");
    await page.getByRole("button", { name: "Log in" }).click();
    await expect(page.getByText(/incorrect|incorret|erro|invalid/i)).toBeVisible({ timeout: 10000 });
  });

  test("link de registro está presente", async ({ page }) => {
    await page.goto("/login");
    await expect(page.getByRole("link", { name: "Create one" })).toBeVisible();
  });
});