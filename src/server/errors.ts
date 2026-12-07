export class HttpError extends Error {
	constructor(
		public status: number,
		message: string,
	) {
		super(message)
	}
}
export function databaseError(error: unknown): HttpError {
	if (error instanceof HttpError) return error
	const number =
		typeof error === "object" && error !== null && "number" in error
			? error.number
			: undefined
	if (number === 2601 || number === 2627)
		return new HttpError(
			409,
			"Este registro ya existe. Revisa los códigos, la licencia o la unidad asignada.",
		)
	if (number === 51001)
		return new HttpError(400, "La unidad asignada no existe.")
	if (number === 51002)
		return new HttpError(409, "El chofer o camión ya está en tránsito.")
	if (number === 547)
		return new HttpError(
			409,
			"El registro está relacionado con otros datos o contiene valores no permitidos.",
		)
	if (number === 1205)
		return new HttpError(
			409,
			"La operación coincidió con otro cambio. Vuelve a intentarlo.",
		)
	return new HttpError(
		503,
		"No se pudo acceder a SQL Server. Revisa la conexión y vuelve a intentarlo.",
	)
}
