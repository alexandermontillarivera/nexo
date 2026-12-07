import type { APIRoute } from "astro"
import { isCatalogView } from "@/types/logistics"
import { HttpError } from "@/server/errors"
import { endpoint, json, body } from "@/server/http"
import { getLogistics, createCatalog } from "@/server/repository"
const keys = {
	fleet: "trucks",
	drivers: "drivers",
	routes: "routes",
	goods: "goods",
} as const
export const GET: APIRoute = ({ params }) =>
	endpoint(async () => {
		if (!isCatalogView(params.view))
			throw new HttpError(404, "Catálogo no encontrado.")
		return json((await getLogistics())[keys[params.view]])
	})
export const POST: APIRoute = ({ params, request }) =>
	endpoint(async () => {
		if (!isCatalogView(params.view))
			throw new HttpError(404, "Catálogo no encontrado.")
		await createCatalog(params.view, await body(request))
		return json(await getLogistics(), 201)
	})
