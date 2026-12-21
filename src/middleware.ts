import { defineMiddleware } from "astro:middleware"
import { getLogistics } from "@/server/repository"
import {
	findSession,
	sessionCookie,
	safeDestination,
} from "@/server/auth/service"
import { json } from "@/server/http"
export const onRequest = defineMiddleware(async (context, next) => {
	const path = context.url.pathname.replace(/\/$/, "") || "/"
	// Health checks from the hosting platform carry no session cookie.
	if (path === "/api/health") return next()
	const api = path.startsWith("/api/"),
		publicRoute = path === "/login" || path === "/api/auth/login"
	context.locals.user = null
	context.locals.logistics = null
	context.locals.databaseError = null
	try {
		context.locals.user = await findSession(
			context.cookies.get(sessionCookie)?.value,
		)
	} catch {
		return api
			? json(
					{ error: "No se pudo validar la sesión. Vuelve a intentarlo." },
					503,
				)
			: new Response("No se pudo validar la sesión. Vuelve a intentarlo.", {
					status: 503,
					headers: {
						"Content-Type": "text/plain; charset=utf-8",
						"Cache-Control": "no-store",
					},
				})
	}
	if (!publicRoute && !context.locals.user) {
		if (context.cookies.has(sessionCookie))
			context.cookies.delete(sessionCookie, { path: "/" })
		return api
			? json({ error: "Inicia sesión para continuar." }, 401)
			: context.redirect(
					"/login?next=" +
						encodeURIComponent(safeDestination(path + context.url.search)),
					302,
				)
	}
	if (path === "/login" && context.locals.user)
		return context.redirect("/", 302)
	if (
		["/", "/envios", "/flota", "/choferes", "/rutas", "/mercancias"].includes(
			path,
		)
	) {
		try {
			context.locals.logistics = await getLogistics()
		} catch {
			context.locals.databaseError =
				"No se pudo cargar la operación. Revisa la conexión con SQL Server y vuelve a intentarlo."
		}
	}
	const response = await next()
	const headers = new Headers(response.headers)
	headers.set("Cache-Control", "no-store, private")
	headers.set("X-Content-Type-Options", "nosniff")
	headers.set("X-Frame-Options", "DENY")
	headers.set("Referrer-Policy", "same-origin")
	headers.append("Vary", "Cookie")
	return new Response(response.body, {
		status: context.locals.databaseError ? 503 : response.status,
		statusText: response.statusText,
		headers,
	})
})
