import type { MiddlewareHandler } from "hono"
import { appConfig } from "../../config.js"

export const adminAuthMiddleware: MiddlewareHandler = async (c, next) => {
  const authHeader = c.req.header("Authorization")
  const xApiKey = c.req.header("X-Admin-Key")
  const queryKey = c.req.query("key")

  let providedToken: string | undefined

  if (authHeader && authHeader.startsWith("Bearer ")) {
    providedToken = authHeader.slice(7).trim()
  } else if (xApiKey) {
    providedToken = xApiKey.trim()
  } else if (queryKey) {
    providedToken = queryKey.trim()
  }

  if (!appConfig.adminApiKey || !providedToken || providedToken !== appConfig.adminApiKey) {
    return c.json(
      {
        success: false,
        error: "Unauthorized: Invalid or missing admin credentials. Provide header 'Authorization: Bearer <ADMIN_API_KEY>' or 'X-Admin-Key'.",
      },
      401
    )
  }

  await next()
}
