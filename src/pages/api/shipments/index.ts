import type { APIRoute } from "astro"
import { endpoint, json, body } from "@/server/http"
import { getLogistics, createShipment } from "@/server/repository"
export const GET: APIRoute = () =>
	endpoint(async () => json((await getLogistics()).shipments))
export const POST: APIRoute = ({ request }) =>
	endpoint(async () => {
		await createShipment(await body(request))
		return json(await getLogistics(), 201)
	})
