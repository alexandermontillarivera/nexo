import type { APIRoute } from "astro"
import { getPool } from "@/server/db/pool"
import { endpoint, json } from "@/server/http"
export const GET: APIRoute = () =>
	endpoint(async () => {
		await (await getPool()).request().query("SELECT 1 AS ok")
		return json({ status: "ok", database: "connected" })
	})
