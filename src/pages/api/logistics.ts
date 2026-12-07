import type { APIRoute } from "astro"
import { endpoint, json } from "@/server/http"
import { getLogistics } from "@/server/repository"
export const GET: APIRoute = () =>
	endpoint(async () => json(await getLogistics()))
