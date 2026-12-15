import { expect, test } from "@playwright/test";

/**
 * Browser-boundary smoke tests. Run against a local/staging build:
 *   E2E_FRONT_URL=http://localhost:3000 npm run test:security
 * They change no data (the same-origin BFF case sends an invalid body).
 */
test.describe("@security storefront browser boundaries", () => {
  test("public pages send the enforced framing/transport headers", async ({ request }) => {
    for (const path of ["/login", "/register"]) {
      const response = await request.get(path, { maxRedirects: 0 });
      const headers = response.headers();
      expect(headers["x-content-type-options"], path).toBe("nosniff");
      expect(headers["referrer-policy"], path).toBe("strict-origin-when-cross-origin");
      expect(headers["strict-transport-security"], path).toContain("max-age=63072000");
      expect(headers["permissions-policy"], path).toContain("camera=(self)");
      expect(headers["content-security-policy"], path).toContain("frame-ancestors 'none'");
      expect(headers["x-frame-options"], path).toBe("DENY");
    }
  });

  test("the admin preview is the only intentional cross-origin framing surface", async ({ request }) => {
    const response = await request.get("/preview/product", { maxRedirects: 0 });
    const csp = response.headers()["content-security-policy"] ?? "";
    expect(csp).toContain("frame-ancestors 'self'");
    expect(csp).toContain("https://admin.emasteryacademy.com");
    expect(csp).toContain("object-src 'none'");
    expect(response.headers()["x-frame-options"]).toBeUndefined();
  });

  test("auth BFF rejects cross-site unsafe requests before reading the body", async ({ request }) => {
    const crossSite = await request.post("/api/auth/login", {
      headers: { "sec-fetch-site": "cross-site", Origin: "https://evil.example" },
      data: {},
    });
    expect(crossSite.status()).toBe(403);

    const badOrigin = await request.post("/api/auth/login", {
      headers: { Origin: "https://evil.example" },
      data: {},
    });
    expect(badOrigin.status()).toBe(403);
  });

  test("auth BFF accepts a same-origin request (and still validates its body)", async ({ request, baseURL }) => {
    const origin = new URL(baseURL ?? "http://localhost:3000").origin;
    const response = await request.post("/api/auth/login", {
      headers: {
        "sec-fetch-site": "same-origin",
        Origin: origin,
      },
      data: {},
    });
    expect(response.status()).not.toBe(403);
  });
});
