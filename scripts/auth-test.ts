import assert from "node:assert/strict"
import { randomBytes, randomUUID } from "node:crypto"
import { createUser, tokenHash } from "@/server/auth/service"
import { getPool, closePool, sql } from "@/server/db/pool"
const base = process.env.TEST_BASE_URL || "http://127.0.0.1:4333",
	tag = "auth-" + randomUUID(),
	email = tag + "@example.invalid",
	password = randomBytes(24).toString("base64url"),
	newPassword = randomBytes(24).toString("base64url")
let userId: number | undefined
async function call(
	path: string,
	method = "GET",
	body?: unknown,
	cookie?: string,
	origin = new URL(base).origin,
) {
	return fetch(base + path, {
		method,
		redirect: "manual",
		headers: {
			"Content-Type": "application/json",
			Origin: origin,
			...(cookie ? { Cookie: cookie } : {}),
		},
		body: body === undefined ? undefined : JSON.stringify(body),
	})
}
function cookieOf(response: Response): string {
	const value = response.headers.get("set-cookie")?.split(";")[0]
	assert.ok(value)
	assert.ok(value.startsWith("nexo_session="))
	return value
}
try {
	assert.equal((await call("/")).status, 302)
	assert.equal((await call("/api/logistics")).status, 401)
	const loginPage = await call("/login")
	assert.equal(loginPage.status, 200)
	assert.ok(!(await loginPage.text()).includes("logistics-data"))
	const user = await createUser(email, "Usuario de pruebas", password, false)
	userId = user.id
	assert.equal(
		(
			await call("/api/auth/login", "POST", {
				email,
				password: "Incorrect.Password.123",
			})
		).status,
		401,
	)
	const response = await call("/api/auth/login", "POST", {
		email,
		password,
		next: "https://evil.test",
	})
	assert.equal(response.status, 200)
	const firstCookie = cookieOf(response),
		attributes = response.headers.get("set-cookie") || ""
	assert.match(attributes, /HttpOnly/i)
	assert.match(attributes, /SameSite=Lax/i)
	assert.equal(((await response.json()) as { redirect: string }).redirect, "/")
	assert.equal(
		(await call("/cuenta", "GET", undefined, firstCookie)).status,
		404,
	)
	const sessions = await (
		await getPool()
	)
		.request()
		.input("id", sql.Int, userId)
		.query<{ TokenHash: string }>(
			"SELECT TokenHash FROM dbo.AuthSessions WHERE UserId=@id",
		)
	assert.ok(
		sessions.recordset.some(
			(row) => row.TokenHash === tokenHash(firstCookie.split("=")[1]),
		),
	)
	assert.equal(
		(await call("/api/logistics", "GET", undefined, firstCookie)).status,
		200,
	)
	assert.equal(
		(
			await call(
				"/api/auth/password",
				"POST",
				{ newPassword: "short" },
				firstCookie,
			)
		).status,
		400,
	)
	const change = await call(
		"/api/auth/password",
		"POST",
		{ currentPassword: password, newPassword },
		firstCookie,
	)
	assert.equal(change.status, 200)
	const secondCookie = cookieOf(change)
	assert.notEqual(firstCookie, secondCookie)
	assert.equal(
		(await call("/api/auth/me", "GET", undefined, firstCookie)).status,
		401,
	)
	assert.equal(
		(await call("/api/logistics", "GET", undefined, secondCookie)).status,
		200,
	)
	assert.equal(
		(
			await call(
				"/api/auth/logout",
				"POST",
				{},
				secondCookie,
				"https://evil.test",
			)
		).status,
		403,
	)
	assert.equal(
		(await call("/api/auth/logout", "POST", {}, secondCookie)).status,
		200,
	)
	assert.equal(
		(await call("/api/logistics", "GET", undefined, secondCookie)).status,
		401,
	)
	assert.equal(
		(await call("/api/auth/login", "POST", { email, password })).status,
		401,
	)
	const relogin = await call("/api/auth/login", "POST", {
		email,
		password: newPassword,
		next: "//evil.test",
	})
	assert.equal(relogin.status, 200)
	const lastCookie = cookieOf(relogin)
	assert.equal(((await relogin.json()) as { redirect: string }).redirect, "/")
	await (
		await getPool()
	)
		.request()
		.input("id", sql.Int, userId)
		.query(
			"UPDATE dbo.AuthSessions SET ExpiresAt=DATEADD(second,-1,SYSUTCDATETIME()) WHERE UserId=@id",
		)
	assert.equal(
		(await call("/api/auth/me", "GET", undefined, lastCookie)).status,
		401,
	)
	for (let i = 0; i < 5; i++)
		assert.equal(
			(
				await call("/api/auth/login", "POST", {
					email,
					password: "Incorrect.Password.123",
				})
			).status,
			401,
		)
	assert.equal(
		(await call("/api/auth/login", "POST", { email, password: newPassword }))
			.status,
		429,
	)
	console.log(
		"Autenticación: acceso protegido, cookies, cambio de contraseña, rotación, expiración, logout, origen e intentos verificados.",
	)
} finally {
	try {
		if (userId)
			await (
				await getPool()
			)
				.request()
				.input("id", sql.Int, userId)
				.query("DELETE dbo.AuthUsers WHERE Id=@id")
	} finally {
		await closePool()
	}
}
