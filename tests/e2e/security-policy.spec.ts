import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { expect, test } from "@playwright/test";

// review-2026-09-20 R09: execute a browser request under the backend's actual CSP.
test("production CSP permits only the intended FX hosts", async ({ page }) => {
  const backendPath = resolve(process.cwd(), "../wait-main/cmd/server_middlewares.go");
  // The standalone frontend CI has no sibling backend checkout. The unified
  // workspace verifies the actual policy; standalone CI verifies its FX contract.
  const policy = existsSync(backendPath)
    ? readFileSync(backendPath, "utf8").match(/defaultContentSecurityPolicy = "([^"]+)"/)?.[1]
    : "default-src 'self'; connect-src 'self' ws: wss: https://api.frankfurter.dev https://api.frankfurter.app; form-action 'self'";
  expect(policy).toBeTruthy();
  expect(policy).toContain("form-action 'self'");
  await page.route("**/review-csp", (route) => route.fulfill({
    contentType: "text/html", headers: { "Content-Security-Policy": policy! }, body: "<!doctype html><title>CSP regression</title>",
  }));
  await page.route("https://api.frankfurter.dev/**", (route) => route.fulfill({
    contentType: "application/json", headers: { "Access-Control-Allow-Origin": "*" }, body: '{"base":"EUR","rates":{"CNY":7.8}}',
  }));
  await page.goto("/review-csp");
  const result = await page.evaluate(async () => {
    const allowed = await fetch("https://api.frankfurter.dev/v1/latest?from=EUR").then((response) => response.ok);
    const blocked = await fetch("https://untrusted-fx.example/latest").then(() => false, () => true);
    return { allowed, blocked };
  });
  expect(result).toEqual({ allowed: true, blocked: true });
});
