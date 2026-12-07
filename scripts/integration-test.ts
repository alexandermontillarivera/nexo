import { createUser } from "@/server/auth/service"
import assert from "node:assert/strict"
import { randomUUID } from "node:crypto"
import { getPool, closePool, sql } from "@/server/db/pool"
import type { LogisticsData } from "@/types/logistics"
const base = process.env.TEST_BASE_URL || "http://127.0.0.1:4333"
const tag = "QA-" + randomUUID().slice(0, 8),
	unit = "NX-" + String(Date.now()).slice(-12),
	license = (tag + "-LIC").toUpperCase(),
	client = tag + " Cliente"
let authCookie = ""
let authUserId: number | undefined
async function call(path: string, method = "GET", data?: unknown) {
	return fetch(base + path, {
		method,
		headers: {
			"Content-Type": "application/json",
			Origin: new URL(base).origin,
			Cookie: authCookie,
		},
		body: data === undefined ? undefined : JSON.stringify(data),
	})
}
async function create(view: string, data: unknown): Promise<LogisticsData> {
	const response = await call("/api/catalogs/" + view, "POST", data)
	assert.equal(response.status, 201, await response.clone().text())
	return response.json() as Promise<LogisticsData>
}
let routeId: number | undefined,
	goodsId: number | undefined,
	driverId: number | undefined,
	truckId: number | undefined
try {
	const password = randomUUID() + randomUUID()
	const actor = await createUser(tag + "@example.invalid", tag, password, false)
	authUserId = actor.id
	const auth = await call("/api/auth/login", "POST", {
		email: actor.email,
		password,
	})
	assert.equal(auth.status, 200)
	authCookie = auth.headers.get("set-cookie")?.split(";")[0] || ""
	assert.equal((await call("/api/health")).status, 200)
	let state = await create("fleet", { unit, model: tag, capacity: 5000 })
	truckId = state.trucks.find((t) => t.unit === unit)!.id
	assert.ok(truckId)
	assert.equal(
		(
			await call("/api/catalogs/fleet", "POST", {
				unit,
				model: tag,
				capacity: 5000,
			})
		).status,
		409,
	)
	state = await create("drivers", { name: tag, license, unit })
	driverId = state.drivers.find((d) => d.license === license)!.id
	state = await create("routes", {
		origin: tag + " Origen",
		destination: tag + " Destino",
		distance: 85,
		duration: 90,
	})
	routeId = state.routes.find((r) => r.origin === tag + " Origen")!.id
	state = await create("goods", {
		name: tag + " Mercancía",
		type: "Carga general",
		handling: "Estándar",
	})
	goodsId = state.goods.find((g) => g.name === tag + " Mercancía")!.id
	const payload = {
		client,
		driver: driverId,
		routeId,
		goodsId,
		weight: 1000,
		departure: new Date(Date.now() + 7200000).toISOString(),
		arrival: new Date(Date.now() + 14400000).toISOString(),
	}
	assert.equal(
		(await call("/api/shipments", "POST", { ...payload, weight: 6000 })).status,
		409,
	)
	assert.equal(
		(await call("/api/shipments", "POST", { ...payload, routeId: 2147483647 }))
			.status,
		400,
	)
	const concurrent = await Promise.all([
		call("/api/shipments", "POST", payload),
		call("/api/shipments", "POST", payload),
	])
	assert.deepEqual(concurrent.map((r) => r.status).sort(), [201, 409])
	state = (await (await call("/api/logistics")).json()) as LogisticsData
	const shipment = state.shipments.find((s) => s.client === client)!
	assert.ok(shipment)
	assert.equal(
		(
			await call(`/api/shipments/${shipment.shipmentId}`, "PATCH", {
				expectedStatus: "Programado",
				status: "Entregado",
			})
		).status,
		400,
	)
	assert.equal(
		(
			await call(`/api/shipments/${shipment.shipmentId}`, "PATCH", {
				expectedStatus: "Programado",
				status: "En tránsito",
			})
		).status,
		200,
	)
	assert.equal(
		(
			await call(`/api/shipments/${shipment.shipmentId}`, "PATCH", {
				expectedStatus: "Programado",
				status: "En tránsito",
			})
		).status,
		409,
	)
	assert.equal(
		(
			await call(`/api/shipments/${shipment.shipmentId}`, "PATCH", {
				expectedStatus: "En tránsito",
				status: "Entregado",
			})
		).status,
		200,
	)
	state = (await (await call("/api/logistics")).json()) as LogisticsData
	assert.ok(
		state.shipments.find((s) => s.shipmentId === shipment.shipmentId)
			?.deliveredAt,
	)
	const ssr = await (await call("/envios")).text()
	assert.ok(ssr.includes(client))
	const blocked = await fetch(base + "/api/catalogs/fleet", {
		method: "POST",
		headers: {
			Origin: "https://external.invalid",
			Cookie: authCookie,
			"Content-Type": "application/json",
		},
		body: JSON.stringify({
			unit: "NX-999999999999",
			model: "Blocked",
			capacity: 1000,
		}),
	})
	assert.equal(blocked.status, 403)
	console.log(
		"Integración SQL Server: altas, relaciones, capacidad, concurrencia, persistencia, estados, SSR y origen verificados.",
	)
} finally {
	const pool = await getPool()
	try {
		await pool
			.request()
			.input("client", sql.NVarChar(70), client)
			.input("tag", sql.NVarChar(80), tag)
			.input("license", sql.NVarChar(40), license)
			.input("unit", sql.NVarChar(20), unit)
			.input("origin", sql.NVarChar(60), tag + " Origen")
			.input("destination", sql.NVarChar(60), tag + " Destino")
			.input("goods", sql.NVarChar(80), tag + " Mercancía").query(`
 DELETE dbo.Shipments WHERE ClientId IN(SELECT Id FROM dbo.Clients WHERE Name=@client);
 DELETE dbo.Clients WHERE Name=@client;
 DELETE dbo.Drivers WHERE License=@license AND Name=@tag;
 DELETE dbo.Trucks WHERE Unit=@unit AND Model=@tag;
 DELETE dbo.Routes WHERE Origin=@origin AND Destination=@destination;
 DELETE dbo.Goods WHERE Name=@goods;
 `)
	} finally {
		if (authUserId)
			await pool
				.request()
				.input("userId", sql.Int, authUserId)
				.query("DELETE dbo.AuthUsers WHERE Id=@userId")
		await closePool()
	}
}
