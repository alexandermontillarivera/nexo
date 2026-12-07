import { existsSync } from "node:fs"
import { defineConfig } from "astro/config"
import node from "@astrojs/node"

if (existsSync(".env")) process.loadEnvFile(".env")
const allowedHosts = (process.env.APP_ALLOWED_HOSTS || "localhost,127.0.0.1")
	.split(",")
	.map((host) => host.trim())
	.filter(Boolean)
if (
	allowedHosts.some((host) => !/^([a-zA-Z0-9-]+\.)*[a-zA-Z0-9-]+$/.test(host))
)
	throw new Error(
		"APP_ALLOWED_HOSTS debe contener nombres de host separados por comas, sin protocolo ni puerto.",
	)
export default defineConfig({
	security: { allowedDomains: allowedHosts.map((hostname) => ({ hostname })) },
	output: "server",
	adapter: node({ mode: "standalone" }),
})
