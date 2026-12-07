import sql from "mssql"
import { databaseConfig } from "@/server/db/config"
let connecting: Promise<sql.ConnectionPool> | undefined
export function getPool(): Promise<sql.ConnectionPool> {
	if (!connecting) {
		const pool = new sql.ConnectionPool(databaseConfig())
		pool.on("error", () => {
			connecting = undefined
			void pool.close().catch(() => {})
		})
		connecting = pool.connect().catch((error) => {
			connecting = undefined
			throw error
		})
	}
	return connecting
}
export async function closePool(): Promise<void> {
	const current = connecting
	connecting = undefined
	if (current) await (await current).close()
}
export { sql }
