import { randomBytes, createHash } from "node:crypto"
import { getPool, sql } from "@/server/db/pool"
import { HttpError } from "@/server/errors"
import {
	hashPassword,
	verifyPassword,
	validatePassword,
	dummyPasswordHash,
	needsRehash,
} from "@/server/auth/password"
import type { AuthUser, AuthResult } from "@/types/auth"
interface UserRecord extends AuthUser {
	passwordHash: string
	active: boolean
	lockedUntil: Date | null
}
const userColumns =
	"Id AS id,Email AS email,Name AS name,MustChangePassword AS mustChangePassword"
export const sessionCookie = "nexo_session"
export const sessionSeconds = 8 * 60 * 60
export const tokenHash = (value: string): string =>
	createHash("sha256").update(value).digest("hex")
export function normalizeEmail(value: unknown): string {
	if (
		typeof value !== "string" ||
		value.trim().length > 254 ||
		!/^([^\s@]+)@([^\s@]+)\.([^\s@]+)$/.test(value.trim())
	)
		throw new HttpError(400, "Introduce un correo válido.")
	return value.trim().toLowerCase()
}
export function safeDestination(value: unknown): string {
	if (
		typeof value !== "string" ||
		!value.startsWith("/") ||
		value.startsWith("//") ||
		value.includes("\\")
	)
		return "/"
	const pathname = value.split("?")[0]
	return [
		"/",
		"/envios",
		"/flota",
		"/choferes",
		"/rutas",
		"/mercancias",
	].includes(pathname)
		? value
		: "/"
}
export function secureCookie(url: URL): boolean {
	return process.env.AUTH_COOKIE_SECURE === "true" || url.protocol === "https:"
}
function result(user: AuthUser): AuthResult {
	return {
		user,
		token: randomBytes(32).toString("base64url"),
		expiresAt: new Date(Date.now() + sessionSeconds * 1000),
	}
}
export async function createUser(
	email: string,
	name: string,
	password: string,
	mustChangePassword = false,
): Promise<AuthUser> {
	const normalized = normalizeEmail(email)
	validatePassword(password)
	if (!name.trim() || name.trim().length > 80)
		throw new Error("El nombre debe tener entre 1 y 80 caracteres.")
	const hash = await hashPassword(password)
	const created = await (
		await getPool()
	)
		.request()
		.input("email", sql.NVarChar(254), normalized)
		.input("name", sql.NVarChar(80), name.trim())
		.input("hash", sql.VarChar(256), hash)
		.input("change", sql.Bit, mustChangePassword)
		.query<AuthUser>(
			`INSERT dbo.AuthUsers(Email,Name,PasswordHash,MustChangePassword) OUTPUT inserted.Id AS id,inserted.Email AS email,inserted.Name AS name,inserted.MustChangePassword AS mustChangePassword VALUES(@email,@name,@hash,@change)`,
		)
	return created.recordset[0]
}
export async function findSession(
	token: string | undefined,
): Promise<AuthUser | null> {
	if (!token || !/^[-_A-Za-z0-9]{43}$/.test(token)) return null
	const records = await (
		await getPool()
	)
		.request()
		.input("hash", sql.Char(64), tokenHash(token))
		.query<AuthUser>(
			`SELECT u.Id AS id,u.Email AS email,u.Name AS name,u.MustChangePassword AS mustChangePassword FROM dbo.AuthSessions s JOIN dbo.AuthUsers u ON u.Id=s.UserId WHERE s.TokenHash=@hash AND s.ExpiresAt>SYSUTCDATETIME() AND u.IsActive=1`,
		)
	return records.recordset[0] ?? null
}
export async function revokeSession(token: string | undefined): Promise<void> {
	if (token && /^[-_A-Za-z0-9]{43}$/.test(token))
		await (
			await getPool()
		)
			.request()
			.input("hash", sql.Char(64), tokenHash(token))
			.query("DELETE dbo.AuthSessions WHERE TokenHash=@hash")
}
async function checkRateLimit(address: string): Promise<void> {
	const tx = new sql.Transaction(await getPool())
	await tx.begin(sql.ISOLATION_LEVEL.SERIALIZABLE)
	try {
		const response = await new sql.Request(tx)
			.input("key", sql.Char(64), tokenHash("login:" + address))
			.query<{ attempts: number }>(
				`DECLARE @now datetime2=SYSUTCDATETIME(); UPDATE dbo.AuthLoginThrottle WITH(UPDLOCK,HOLDLOCK) SET Attempts=CASE WHEN WindowStart<DATEADD(minute,-15,@now) THEN 1 ELSE Attempts+1 END,WindowStart=CASE WHEN WindowStart<DATEADD(minute,-15,@now) THEN @now ELSE WindowStart END WHERE KeyHash=@key; IF @@ROWCOUNT=0 INSERT dbo.AuthLoginThrottle(KeyHash,Attempts,WindowStart) VALUES(@key,1,@now); SELECT Attempts AS attempts FROM dbo.AuthLoginThrottle WHERE KeyHash=@key;`,
			)
		await tx.commit()
		if (response.recordset[0].attempts > 20)
			throw new HttpError(
				429,
				"Demasiados intentos. Vuelve a intentarlo en 15 minutos.",
			)
	} catch (error) {
		await tx.rollback().catch(() => {})
		throw error
	}
}
export async function login(
	emailInput: unknown,
	passwordInput: unknown,
	address: string,
	oldToken?: string,
): Promise<AuthResult> {
	const email = normalizeEmail(emailInput)
	if (
		typeof passwordInput !== "string" ||
		!passwordInput ||
		passwordInput.length > 128
	)
		throw new HttpError(400, "Introduce una contraseña válida.")
	await checkRateLimit(address)
	const pool = await getPool(),
		found = (
			await pool
				.request()
				.input("email", sql.NVarChar(254), email)
				.query<UserRecord>(
					`SELECT ${userColumns},PasswordHash AS passwordHash,IsActive AS active,LockedUntil AS lockedUntil FROM dbo.AuthUsers WHERE Email=@email`,
				)
		).recordset[0]
	const valid = await verifyPassword(
		passwordInput,
		found?.passwordHash ?? dummyPasswordHash,
	)
	if (found?.lockedUntil && found.lockedUntil.getTime() > Date.now())
		throw new HttpError(
			429,
			"Demasiados intentos. Vuelve a intentarlo en 15 minutos.",
		)
	if (!found || !found.active || !valid) {
		if (found)
			await pool
				.request()
				.input("id", sql.Int, found.id)
				.query(
					`UPDATE dbo.AuthUsers SET FailedAttempts=CASE WHEN LockedUntil<=SYSUTCDATETIME() THEN 1 ELSE FailedAttempts+1 END,LockedUntil=CASE WHEN LockedUntil<=SYSUTCDATETIME() THEN NULL WHEN FailedAttempts>=4 THEN DATEADD(minute,15,SYSUTCDATETIME()) ELSE LockedUntil END WHERE Id=@id`,
				)
		throw new HttpError(401, "Correo o contraseña incorrectos.")
	}
	const user: AuthUser = {
			id: found.id,
			email: found.email,
			name: found.name,
			mustChangePassword: found.mustChangePassword,
		},
		session = result(user)
	const upgradedHash = needsRehash(found.passwordHash)
		? await hashPassword(passwordInput)
		: found.passwordHash
	const tx = new sql.Transaction(pool)
	await tx.begin()
	try {
		const updated = await new sql.Request(tx)
			.input("id", sql.Int, user.id)
			.input("hash", sql.VarChar(256), found.passwordHash)
			.input("upgraded", sql.VarChar(256), upgradedHash)
			.query(
				`UPDATE dbo.AuthUsers WITH(UPDLOCK) SET PasswordHash=@upgraded,FailedAttempts=0,LockedUntil=NULL WHERE Id=@id AND IsActive=1 AND PasswordHash=@hash AND (LockedUntil IS NULL OR LockedUntil<=SYSUTCDATETIME())`,
			)
		if (updated.rowsAffected[0] !== 1)
			throw new HttpError(401, "Correo o contraseña incorrectos.")
		await new sql.Request(tx)
			.input("user", sql.Int, user.id)
			.input("token", sql.Char(64), tokenHash(session.token))
			.input("expires", sql.DateTime2(0), session.expiresAt)
			.input("old", sql.Char(64), oldToken ? tokenHash(oldToken) : "")
			.query(
				`DELETE dbo.AuthSessions WHERE ExpiresAt<=SYSUTCDATETIME() OR TokenHash=@old; DELETE dbo.AuthLoginThrottle WHERE WindowStart<DATEADD(day,-1,SYSUTCDATETIME()); INSERT dbo.AuthSessions(TokenHash,UserId,ExpiresAt) VALUES(@token,@user,@expires)`,
			)
		await tx.commit()
		return session
	} catch (error) {
		await tx.rollback().catch(() => {})
		throw error
	}
}
export async function changePassword(
	user: AuthUser,
	current: unknown,
	next: unknown,
): Promise<AuthResult> {
	try {
		validatePassword(next)
	} catch (error) {
		throw new HttpError(
			400,
			error instanceof Error ? error.message : "Contraseña no válida.",
		)
	}
	const tx = new sql.Transaction(await getPool())
	await tx.begin()
	try {
		const found = (
			await new sql.Request(tx)
				.input("id", sql.Int, user.id)
				.query<UserRecord>(
					`SELECT ${userColumns},PasswordHash AS passwordHash,IsActive AS active,LockedUntil AS lockedUntil FROM dbo.AuthUsers WITH(UPDLOCK,HOLDLOCK) WHERE Id=@id`,
				)
		).recordset[0]
		if (!found?.active) throw new HttpError(401, "La sesión ya no es válida.")
		if (
			!found.mustChangePassword &&
			(typeof current !== "string" ||
				!(await verifyPassword(current, found.passwordHash)))
		)
			throw new HttpError(400, "La contraseña actual no es correcta.")
		if (await verifyPassword(next, found.passwordHash))
			throw new HttpError(400, "Elige una contraseña diferente de la actual.")
		const hash = await hashPassword(next),
			session = result({ ...user, mustChangePassword: false })
		await new sql.Request(tx)
			.input("id", sql.Int, user.id)
			.input("hash", sql.VarChar(256), hash)
			.input("token", sql.Char(64), tokenHash(session.token))
			.input("expires", sql.DateTime2(0), session.expiresAt)
			.query(
				`UPDATE dbo.AuthUsers SET PasswordHash=@hash,MustChangePassword=0,FailedAttempts=0,LockedUntil=NULL WHERE Id=@id; DELETE dbo.AuthSessions WHERE UserId=@id; INSERT dbo.AuthSessions(TokenHash,UserId,ExpiresAt) VALUES(@token,@id,@expires)`,
			)
		await tx.commit()
		return session
	} catch (error) {
		await tx.rollback().catch(() => {})
		throw error
	}
}
