import { afterEach, expect, it, vi } from "vitest"

// Exercise process configuration without a developer's local .env file.
vi.mock("dotenv", () => ({ config: () => undefined }))

const retiredKey = "gorobo-admin-secret-2026"

afterEach(() => {
  vi.unstubAllEnvs()
})

it.each([
  ["missing", undefined],
  ["empty", ""],
  ["whitespace only", "  "],
  ["retired", retiredKey],
  ["retired with whitespace", ` ${retiredKey} `],
])("disables admin access in production when the key is %s", async (_, configuredKey) => {
  vi.resetModules()
  vi.stubEnv("NODE_ENV", "production")
  vi.stubEnv("ADMIN_API_KEY", configuredKey)
  const { createApp } = await import("../app.js")
  const app = createApp()

  expect((await app.request("/health")).status).toBe(200)
  expect((await app.request("/api/admin/gorobo/orders", {
    headers: { Authorization: `Bearer ${retiredKey}` },
  })).status).toBe(401)
  expect((await app.request("/api/admin/gorobo/items", {
    method: "POST",
    headers: { "X-Admin-Key": retiredKey },
  })).status).toBe(401)
  expect((await app.request(`/api/admin/gorobo/wallet?key=${retiredKey}`)).status).toBe(401)
})
