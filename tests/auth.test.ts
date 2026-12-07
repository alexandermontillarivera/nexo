import test from "node:test"
import assert from "node:assert/strict"
import {
	hashPassword,
	verifyPassword,
	validatePassword,
} from "@/server/auth/password"
import {
	normalizeEmail,
	safeDestination,
	tokenHash,
	secureCookie,
} from "@/server/auth/service"
test("password hashes use random salts and verify without storing plaintext", async () => {
	const password = "Testing.Passphrase.123",
		first = await hashPassword(password),
		second = await hashPassword(password)
	assert.notEqual(first, second)
	assert.ok(!first.includes(password))
	assert.equal(await verifyPassword(password, first), true)
	assert.equal(await verifyPassword("Incorrect.Password.123", first), false)
	assert.equal(await verifyPassword(password, "malformed"), false)
})
test("password length is bounded and no silent trimming occurs", async () => {
	assert.throws(() => validatePassword("short"))
	assert.throws(() => validatePassword("x".repeat(129)))
	const hash = await hashPassword("  Spaces.Stay.123  ")
	assert.equal(await verifyPassword("Spaces.Stay.123", hash), false)
})
test("login destinations cannot redirect outside the app", () => {
	for (const value of [
		"https://evil.test",
		"//evil.test",
		"/\\evil.test",
		"/api/logistics",
		"/login",
		"/not-found",
		"/cuenta",
	])
		assert.equal(safeDestination(value), "/")
	assert.equal(safeDestination("/envios?search=test"), "/envios?search=test")
	assert.equal(normalizeEmail(" USER@EXAMPLE.COM "), "user@example.com")
	assert.throws(() => normalizeEmail("invalid"))
})
test("session tokens are hashed and HTTPS cookies are secure", () => {
	assert.equal(tokenHash("sample").length, 64)
	assert.notEqual(tokenHash("sample"), tokenHash("different"))
	assert.equal(secureCookie(new URL("https://nexo.test")), true)
})
