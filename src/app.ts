import { Hono } from "hono"
import { cors } from "hono/cors"
import { logger } from "hono/logger"
import { swaggerUI } from "@hono/swagger-ui"
import { appConfig } from "./config.js"
import { openApiSpec } from "./openapi.js"
import { healthRoutes } from "./routes/public/health.js"
import { itemsPublicRoutes } from "./routes/public/items.js"
import { versionPublicRoutes } from "./routes/public/version.js"
import { ordersPublicRoutes } from "./routes/public/orders.js"
import { seedPublicRoutes } from "./routes/public/seed.js"
import { adminAuthMiddleware } from "./routes/admin/auth-middleware.js"
import { itemsAdminRoutes } from "./routes/admin/items.js"
import { ordersAdminRoutes } from "./routes/admin/orders.js"
import { walletAdminRoutes } from "./routes/admin/wallet.js"

export function createApp(): Hono {
  const app = new Hono()

  // Request logger
  app.use("*", logger())

  // CORS configuration
  app.use(
    "*",
    cors({
      origin: (origin) => {
        if (!origin) return "*"
        if (appConfig.corsOrigins.includes("*")) return "*"
        if (appConfig.corsOrigins.includes(origin)) return origin
        // Allow localhost and vercel preview domains dynamically
        if (origin.startsWith("http://localhost:") || origin.endsWith(".vercel.app")) {
          return origin
        }
        return appConfig.corsOrigins[0] || "*"
      },
      allowMethods: ["GET", "POST", "PUT", "DELETE", "PATCH", "OPTIONS"],
      allowHeaders: ["Content-Type", "Authorization", "X-Admin-Key", "Accept"],
      exposeHeaders: ["Content-Length", "X-Request-Id"],
      maxAge: 86400,
      credentials: true,
    })
  )

  // Root welcome / info
  app.get("/", (c) => {
    return c.json({
      name: "Go RoBo Services API",
      version: "1.0.0",
      description: "Backend for GoRoBo robotics and DIY electronics platform",
      docs: "/docs",
      health: "/health",
      storefrontCatalog: "/api/gorobo/items",
    })
  })

  // Health checks
  app.route("/health", healthRoutes)
  app.route("/api/gorobo/health", healthRoutes)

  // Public Storefront Endpoints
  app.route("/api/gorobo/items", itemsPublicRoutes)
  app.route("/api/gorobo/version", versionPublicRoutes)
  app.route("/api/gorobo/orders", ordersPublicRoutes)
  app.route("/api/gorobo/seed", seedPublicRoutes)

  // OpenAPI schema endpoint
  app.get("/api/openapi.json", (c) => c.json(openApiSpec))

  // Swagger UI
  if (appConfig.enableSwagger) {
    app.get(
      "/docs",
      swaggerUI({
        url: "/api/openapi.json",
      })
    )
  }

  // Admin & Ops Endpoints (secured by adminAuthMiddleware)
  app.use("/api/admin/gorobo/*", adminAuthMiddleware)
  app.route("/api/admin/gorobo/items", itemsAdminRoutes)
  app.route("/api/admin/gorobo/orders", ordersAdminRoutes)
  app.route("/api/admin/gorobo/wallet", walletAdminRoutes)

  // 404 handler
  app.notFound((c) => {
    return c.json(
      {
        success: false,
        error: `Route not found: ${c.req.method} ${c.req.path}`,
        hint: "See /docs for available API endpoints",
      },
      404
    )
  })

  // Global Error Handler
  app.onError((err, c) => {
    console.error("[App Error]", err)
    return c.json(
      {
        success: false,
        error: err.message || "Internal Server Error",
      },
      500
    )
  })

  return app
}
