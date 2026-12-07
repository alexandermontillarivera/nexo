import type { APIRoute } from "astro"
import { endpoint, json, body } from "@/server/http"
import { getLogistics, advanceShipment } from "@/server/repository"
import { HttpError } from "@/server/errors"
export const PATCH: APIRoute = ({ params, request }) =>
	endpoint(async () => {
		const id = Number(params.id)
		if (!Number.isInteger(id) || id <= 0)
			throw new HttpError(400, "Identificador no válido.")
		await advanceShipment(id, await body(request))
		return json(await getLogistics())
	})
