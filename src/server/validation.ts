import { HttpError } from "@/server/errors"
export function object(value: unknown): Record<string, unknown> {
	if (typeof value !== "object" || value === null || Array.isArray(value))
		throw new HttpError(400, "Se esperaba un objeto JSON.")
	return value as Record<string, unknown>
}
export function text(
	data: Record<string, unknown>,
	key: string,
	max: number,
): string {
	const value = data[key]
	if (typeof value !== "string" || !value.trim() || value.trim().length > max)
		throw new HttpError(
			400,
			`El campo ${key} es obligatorio y admite hasta ${max} caracteres.`,
		)
	return value.trim()
}
export function number(
	data: Record<string, unknown>,
	key: string,
	max = 2147483647,
): number {
	const value = data[key]
	const parsed =
		typeof value === "number"
			? value
			: typeof value === "string" && value.trim() !== ""
				? Number(value)
				: NaN
	if (!Number.isFinite(parsed) || parsed <= 0 || parsed > max)
		throw new HttpError(
			400,
			`El campo ${key} debe ser un número positivo menor o igual a ${max}.`,
		)
	return parsed
}
export function id(data: Record<string, unknown>, key: string): number {
	const value = number(data, key)
	if (!Number.isSafeInteger(value))
		throw new HttpError(400, `El identificador ${key} no es válido.`)
	return value
}
export function instant(data: Record<string, unknown>, key: string): Date {
	const value = text(data, key, 40)
	if (!/(Z|[+-]\d{2}:\d{2})$/.test(value))
		throw new HttpError(400, "Las fechas deben incluir la zona horaria.")
	const date = new Date(value)
	if (!Number.isFinite(date.getTime()))
		throw new HttpError(400, "La fecha no es válida.")
	return date
}
