import { config } from "dotenv"

config()

export interface AppConfig {
  port: number
  nodeEnv: string
  databaseUrl: string | undefined
  adminApiKey: string | undefined
  corsOrigins: string[]
  enableSwagger: boolean
}

const rawOrigins = process.env.CORS_ORIGINS ?? ""
const corsOrigins = rawOrigins
  ? rawOrigins.split(",").map((o) => o.trim()).filter(Boolean)
  : ["https://go-robo.vercel.app", "http://localhost:3000", "http://localhost:3301"]

const adminApiKey = process.env.ADMIN_API_KEY?.trim()
const retiredAdminApiKey = "gorobo-admin-secret-2026"

export const appConfig: AppConfig = {
  port: Number(process.env.PORT) || 3301,
  nodeEnv: process.env.NODE_ENV || "development",
  databaseUrl: process.env.DATABASE_URL?.trim() || undefined,
  adminApiKey: adminApiKey && adminApiKey !== retiredAdminApiKey ? adminApiKey : undefined,
  corsOrigins,
  enableSwagger: process.env.ENABLE_SWAGGER !== "false",
}
