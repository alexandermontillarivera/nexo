import type { APIRoute } from "astro"
import { body, endpoint, json } from "@/server/http"
import { object } from "@/server/validation"
import { HttpError } from "@/server/errors"
import {
	changePassword,
	sessionCookie,
	sessionSeconds,
	secureCookie,
} from "@/server/auth/service"
export const POST: APIRoute = (context) =>
	endpoint(async () => {
		if (!context.locals.user)
			throw new HttpError(401, "Inicia sesión para continuar.")
		const input = object(await body(context.request)),
			session = await changePassword(
				context.locals.user,
				input.currentPassword,
				input.newPassword,
			)
		context.cookies.set(sessionCookie, session.token, {
			path: "/",
			httpOnly: true,
			sameSite: "lax",
			secure: secureCookie(context.url),
			maxAge: sessionSeconds,
			expires: session.expiresAt,
		})
		return json({ redirect: "/" })
	})
