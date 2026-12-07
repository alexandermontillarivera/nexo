import type { APIRoute } from "astro"
import { body, endpoint, json } from "@/server/http"
import { object } from "@/server/validation"
import {
	login,
	safeDestination,
	sessionCookie,
	sessionSeconds,
	secureCookie,
} from "@/server/auth/service"
export const POST: APIRoute = (context) =>
	endpoint(async () => {
		const input = object(await body(context.request))
		const session = await login(
			input.email,
			input.password,
			context.clientAddress,
			context.cookies.get(sessionCookie)?.value,
		)
		context.cookies.set(sessionCookie, session.token, {
			path: "/",
			httpOnly: true,
			sameSite: "lax",
			secure: secureCookie(context.url),
			maxAge: sessionSeconds,
			expires: session.expiresAt,
		})
		return json({
			user: session.user,
			redirect: safeDestination(input.next),
		})
	})
