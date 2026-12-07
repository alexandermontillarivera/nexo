import { randomBytes, scrypt, timingSafeEqual } from "node:crypto"
const settings = { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 }
function derive(password: string, salt: Buffer, p = 3): Promise<Buffer> {
	return new Promise((resolve, reject) =>
		scrypt(password, salt, 64, { ...settings, p }, (error, key) =>
			error ? reject(error) : resolve(key),
		),
	)
}
export function validatePassword(
	password: unknown,
): asserts password is string {
	if (
		typeof password !== "string" ||
		password.length < 12 ||
		password.length > 128
	)
		throw new Error("La contraseña debe tener entre 12 y 128 caracteres.")
}
export async function hashPassword(password: string): Promise<string> {
	validatePassword(password)
	const salt = randomBytes(16),
		key = await derive(password, salt)
	return `scrypt$32768$8$3$${salt.toString("hex")}$${key.toString("hex")}`
}
export async function verifyPassword(
	password: string,
	encoded: string,
): Promise<boolean> {
	if (password.length > 128) return false
	const parts = encoded.split("$")
	if (
		parts.length !== 6 ||
		parts[0] !== "scrypt" ||
		parts[1] !== "32768" ||
		parts[2] !== "8" ||
		!["1", "3"].includes(parts[3]) ||
		!/^([a-f0-9]{32})$/.test(parts[4]) ||
		!/^([a-f0-9]{128})$/.test(parts[5])
	)
		return false
	const key = await derive(
			password,
			Buffer.from(parts[4], "hex"),
			Number(parts[3]),
		),
		expected = Buffer.from(parts[5], "hex")
	return timingSafeEqual(key, expected)
}
export const dummyPasswordHash =
	"scrypt$32768$8$3$" + "00".repeat(16) + "$" + "00".repeat(64)

export function needsRehash(encoded: string): boolean {
	return !encoded.startsWith("scrypt$32768$8$3$")
}
