import { existsSync } from "node:fs"
if (existsSync(".env")) process.loadEnvFile(".env")
import type { config } from "mssql"
function positiveInteger(value: string | undefined, fallback: number): number {
	const number = value === undefined || value === "" ? fallback : Number(value)
	if (!Number.isInteger(number) || number < 1)
		throw new Error("Configuración numérica de SQL Server inválida.")
	return number
}
function flag(value: string | undefined, fallback: boolean): boolean {
	if (value === undefined || value === "") return fallback
	if (value !== "true" && value !== "false")
		throw new Error("Las opciones de SQL Server deben usar true o false.")
	return value === "true"
}
export function databaseConfig(migration = false): config {
	const env = process.env
	const user =
		migration && env.DB_MIGRATION_USER ? env.DB_MIGRATION_USER : env.DB_USER
	const password =
		migration && env.DB_MIGRATION_USER
			? env.DB_MIGRATION_PASSWORD
			: env.DB_PASSWORD
	if (!env.DB_SERVER || !env.DB_NAME || !user || !password)
		throw new Error(
			"Configura DB_SERVER, DB_NAME, DB_USER y DB_PASSWORD en el servidor.",
		)
	const port = positiveInteger(env.DB_PORT, 1433)
	if (port > 65535) throw new Error("DB_PORT no es válido.")
	return {
		server: env.DB_SERVER,
		port,
		database: env.DB_NAME,
		user,
		password,
		connectionTimeout: positiveInteger(env.DB_CONNECTION_TIMEOUT_MS, 10000),
		requestTimeout: positiveInteger(env.DB_REQUEST_TIMEOUT_MS, 15000),
		pool: { min: 0, max: 10, idleTimeoutMillis: 30000 },
		options: {
			encrypt: flag(env.DB_ENCRYPT, true),
			trustServerCertificate: flag(env.DB_TRUST_SERVER_CERTIFICATE, false),
			useUTC: true,
			abortTransactionOnError: true,
		},
	}
}
