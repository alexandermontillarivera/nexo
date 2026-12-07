import test from "node:test"
import assert from "node:assert/strict"
import { object, text, number, id, instant } from "@/server/validation"
import { HttpError, databaseError } from "@/server/errors"
import { body } from "@/server/http"
import { databaseConfig } from "@/server/db/config"

test("rejects invalid JSON shapes, blank text and excessive lengths", () => {
	for (const value of [null, [], true, "input"])
		assert.throws(() => object(value), HttpError)
	assert.throws(() => text({ name: " " }, "name", 10), HttpError)
	assert.throws(() => text({ name: "x".repeat(11) }, "name", 10), HttpError)
	assert.equal(
		text({ name: "  Cliente O'Connor  " }, "name", 70),
		"Cliente O'Connor",
	)
})
test("rejects nonnumeric, unsafe identifiers, negative and over-capacity values", () => {
	for (const value of ["", null, -1, 0, Infinity, "abc", 50001])
		assert.throws(() => number({ weight: value }, "weight", 50000), HttpError)
	assert.throws(() => id({ id: 1.5 }, "id"), HttpError)
	assert.equal(number({ weight: "2500.50" }, "weight", 50000), 2500.5)
})
test("requires valid timestamps with explicit timezone", () => {
	assert.throws(() => instant({ date: "2026-12-08T12:00" }, "date"), HttpError)
	assert.throws(() => instant({ date: "badZ" }, "date"), HttpError)
	assert.equal(
		instant({ date: "2026-12-08T12:00:00-04:00" }, "date").toISOString(),
		"2026-12-08T16:00:00.000Z",
	)
})
test("database errors do not expose SQL credentials or queries", () => {
	const result = databaseError(
		new Error("password=secret SELECT * FROM private"),
	)
	assert.equal(result.status, 503)
	assert.ok(!result.message.includes("secret"))
	assert.equal(databaseError({ number: 2627 }).status, 409)
	assert.equal(databaseError({ number: 547 }).status, 409)
})
test("JSON mutation endpoints reject cross-origin and oversized bodies", async () => {
	await assert.rejects(
		body(
			new Request("https://nexo.test/api", {
				method: "POST",
				headers: {
					origin: "https://foreign.test",
					"content-type": "application/json",
				},
				body: "{}",
			}),
		),
		(error: unknown) => error instanceof HttpError && error.status === 403,
	)
	await assert.rejects(
		body(
			new Request("https://nexo.test/api", {
				method: "POST",
				headers: { "content-type": "text/plain" },
				body: "{}",
			}),
		),
		(error: unknown) => error instanceof HttpError && error.status === 415,
	)
	await assert.rejects(
		body(
			new Request("https://nexo.test/api", {
				method: "POST",
				headers: { "content-type": "application/json" },
				body: "x".repeat(17000),
			}),
		),
		(error: unknown) => error instanceof HttpError && error.status === 413,
	)
	assert.deepEqual(
		await body(
			new Request("https://nexo.test/api", {
				method: "POST",
				headers: { "content-type": "application/json" },
				body: '{"client":"Cliente"}',
			}),
		),
		{ client: "Cliente" },
	)
})
test("SQL configuration uses separate variables and rejects invalid booleans", () => {
	const original = { ...process.env }
	try {
		Object.assign(process.env, {
			DB_SERVER: "localhost",
			DB_PORT: "1433",
			DB_NAME: "NexoTest",
			DB_USER: "test",
			DB_PASSWORD: "secret",
			DB_ENCRYPT: "true",
			DB_TRUST_SERVER_CERTIFICATE: "false",
		})
		const config = databaseConfig()
		assert.equal(config.server, "localhost")
		assert.equal(config.port, 1433)
		assert.equal(config.options?.trustServerCertificate, false)
		process.env.DB_ENCRYPT = "yes"
		assert.throws(() => databaseConfig())
	} finally {
		for (const key of Object.keys(process.env))
			if (!(key in original)) delete process.env[key]
		Object.assign(process.env, original)
	}
})

test("invalid server payloads are not accepted as logistics state", async () => {
	const { isLogisticsData } = await import("@/types/validation")
	assert.equal(isLogisticsData(null), false)
	assert.equal(
		isLogisticsData({
			trucks: [],
			drivers: [],
			routes: [],
			goods: [],
			shipments: [],
		}),
		true,
	)
	assert.equal(
		isLogisticsData({
			trucks: [{ id: 1, unit: "NX-001", model: "Volvo", capacity: "invalid" }],
			drivers: [],
			routes: [],
			goods: [],
			shipments: [],
		}),
		false,
	)
})
