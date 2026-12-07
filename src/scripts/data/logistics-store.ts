import { redirectToLogin } from "@/scripts/auth/session"
import { isLogisticsData } from "@/types/validation"
import type { LogisticsData } from "@/types/logistics"
import { emptyLogistics } from "@/types/logistics"
let data: LogisticsData = emptyLogistics()
export function getData(): LogisticsData {
	return data
}
export function hydrateData(): void {
	const element = document.getElementById("logistics-data")
	const parsed: unknown = JSON.parse(element?.textContent || "null")
	data = isLogisticsData(parsed) ? parsed : emptyLogistics()
}
export class ApiError extends Error {
	constructor(
		public status: number,
		message: string,
	) {
		super(message)
	}
}
export async function requestData(
	url: string,
	method = "GET",
	body?: unknown,
	signal?: AbortSignal,
): Promise<LogisticsData> {
	const response = await fetch(url, {
		method,
		headers:
			body === undefined ? undefined : { "Content-Type": "application/json" },
		body: body === undefined ? undefined : JSON.stringify(body),
		signal,
		cache: "no-store",
	})
	const result: unknown = await response.json()
	if (!response.ok) {
		if (response.status === 401) redirectToLogin()
		const message =
			typeof result === "object" &&
			result !== null &&
			"error" in result &&
			typeof result.error === "string"
				? result.error
				: "No se pudo completar la operación."
		throw new ApiError(response.status, message)
	}
	if (signal?.aborted)
		throw new DOMException("Solicitud cancelada", "AbortError")
	if (!isLogisticsData(result))
		throw new Error("La respuesta del servidor no es válida.")
	data = result
	return data
}
export const errorMessage = (error: unknown): string =>
	error instanceof Error ? error.message : "No se pudo completar la operación."
