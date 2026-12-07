import type { APIRoute } from "astro"
import { body, endpoint, json } from "@/server/http"
import { revokeSession, sessionCookie } from "@/server/auth/service"
export const POST: APIRoute = (context) =>
	endpoint(async () => {
		await body(context.request)
		await revokeSession(context.cookies.get(sessionCookie)?.value)
		context.cookies.delete(sessionCookie, { path: "/" })
		return json({ redirect: "/login" })
	})
