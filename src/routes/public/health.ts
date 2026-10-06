import { Hono } from "hono"

export const healthRoutes = new Hono()

healthRoutes.get("/", (c) => {
  return c.json({
    status: "ok",
    service: "gorobo-backend",
    timestamp: new Date().toISOString(),
    uptimeSeconds: Math.floor(process.uptime()),
  })
})
