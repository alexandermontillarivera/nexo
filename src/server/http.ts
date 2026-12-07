import { databaseError, HttpError } from "@/server/errors"
export function json(data: unknown, status = 200): Response {
	return new Response(JSON.stringify(data), {
		status,
		headers: {
			"Content-Type": "application/json; charset=utf-8",
			"Cache-Control": "no-store",
		},
	})
}
export async function body(request: Request): Promise<unknown> {
	const origin = request.headers.get("origin")
	if (
		(origin && origin !== new URL(request.url).origin) ||
		request.headers.get("sec-fetch-site") === "cross-site"
	)
		throw new HttpError(403, "Origen de solicitud no permitido.")
	if (
		!request.headers
			.get("content-type")
			?.toLowerCase()
			.startsWith("application/json")
	)
		throw new HttpError(415, "Envía los datos como application/json.")
	const reader = request.body?.getReader()
	if (!reader) throw new HttpError(400, "Falta el cuerpo de la solicitud.")
	const chunks: Uint8Array[] = []
	let length = 0
	while (true) {
		const part = await reader.read()
		if (part.done) break
		length += part.value.length
		if (length > 16384) {
			await reader.cancel()
			throw new HttpError(413, "La solicitud es demasiado grande.")
		}
		chunks.push(part.value)
	}
	const bytes = new Uint8Array(length)
	let offset = 0
	for (const chunk of chunks) {
		bytes.set(chunk, offset)
		offset += chunk.length
	}
	try {
		return JSON.parse(new TextDecoder().decode(bytes)) as unknown
	} catch {
		throw new HttpError(400, "El JSON no es válido.")
	}
}
export async function endpoint(
	action: () => Promise<Response>,
): Promise<Response> {
	try {
		return await action()
	} catch (error) {
		const problem = databaseError(error)
		if (problem.status === 503)
			console.error(
				"[database]",
				error instanceof Error ? error.name : "UnknownError",
			)
		return json({ error: problem.message }, problem.status)
	}
}
