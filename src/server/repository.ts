import { getPool, sql } from "@/server/db/pool"
import { HttpError } from "@/server/errors"
import { object, text, number, id, instant } from "@/server/validation"
import type {
	CatalogView,
	LogisticsData,
	Shipment,
	Truck,
	Driver,
	Route,
	Goods,
	ShipmentStatus,
} from "@/types/logistics"
interface ShipmentRecord extends Omit<
	Shipment,
	"departure" | "arrival" | "startedAt" | "deliveredAt"
> {
	departure: Date
	arrival: Date
	startedAt: Date | null
	deliveredAt: Date | null
}
const selectShipments = `SELECT s.Id AS shipmentId, CONCAT('NX-',s.Id) AS id,c.Name AS client,r.Origin AS origin,r.Destination AS destination,g.Name AS goods,s.Weight AS weight,s.DriverId AS driver,d.Name AS driverName,s.TruckId AS truckId,t.Unit AS truckUnit,s.RouteId AS routeId,s.GoodsId AS goodsId,s.Status AS status,s.Departure AS departure,s.Arrival AS arrival,s.StartedAt AS startedAt,s.DeliveredAt AS deliveredAt FROM dbo.Shipments s JOIN dbo.Clients c ON c.Id=s.ClientId JOIN dbo.Routes r ON r.Id=s.RouteId JOIN dbo.Goods g ON g.Id=s.GoodsId JOIN dbo.Drivers d ON d.Id=s.DriverId JOIN dbo.Trucks t ON t.Id=s.TruckId`
export async function getLogistics(): Promise<LogisticsData> {
	const pool = await getPool()
	// Short committed reads do not hold locks while reading unrelated catalogs.

	const trucks = (
		await pool
			.request()
			.query<Truck>(
				`SELECT Id AS id,Unit AS unit,Model AS model,Capacity AS capacity FROM dbo.Trucks ORDER BY Id`,
			)
	).recordset
	const drivers = (
		await pool
			.request()
			.query<Driver>(
				`SELECT d.Id AS id,d.Name AS name,d.License AS license,d.TruckId AS truckId,t.Unit AS truckUnit FROM dbo.Drivers d LEFT JOIN dbo.Trucks t ON t.Id=d.TruckId ORDER BY d.Id`,
			)
	).recordset
	const routes = (
		await pool
			.request()
			.query<Route>(
				`SELECT Id AS id,Origin AS origin,Destination AS destination,Distance AS distance,Duration AS duration FROM dbo.Routes ORDER BY Id`,
			)
	).recordset
	const goods = (
		await pool
			.request()
			.query<Goods>(
				`SELECT Id AS id,CONCAT('MC-',RIGHT(CONCAT('000',Id),CASE WHEN Id<1000 THEN 3 ELSE LEN(CONVERT(varchar,Id)) END)) AS code,Name AS name,CargoType AS type,Handling AS handling FROM dbo.Goods ORDER BY Id`,
			)
	).recordset
	const records = (
		await pool
			.request()
			.query<ShipmentRecord>(selectShipments + " ORDER BY s.Id DESC")
	).recordset
	return {
		trucks,
		drivers,
		routes,
		goods,
		shipments: records.map((row) => ({
			...row,
			departure: row.departure.toISOString(),
			arrival: row.arrival.toISOString(),
			startedAt: row.startedAt?.toISOString() ?? null,
			deliveredAt: row.deliveredAt?.toISOString() ?? null,
		})),
	}
}
export async function createCatalog(
	view: CatalogView,
	input: unknown,
): Promise<void> {
	const data = object(input),
		pool = await getPool(),
		request = pool.request()
	if (view === "fleet") {
		const unit = text(data, "unit", 20).toUpperCase()
		if (!/^NX-\d{3,}$/.test(unit))
			throw new HttpError(400, "Usa un código de unidad como NX-009.")
		await request
			.input("unit", sql.NVarChar(20), unit)
			.input("model", sql.NVarChar(60), text(data, "model", 60))
			.input("capacity", sql.Decimal(12, 2), number(data, "capacity", 50000))
			.query(
				"INSERT dbo.Trucks(Unit,Model,Capacity) VALUES(@unit,@model,@capacity)",
			)
		return
	}
	if (view === "drivers") {
		const unit =
			typeof data.unit === "string" ? data.unit.trim().toUpperCase() : ""
		const result = await request
			.input("unit", sql.NVarChar(20), unit)
			.input("name", sql.NVarChar(80), text(data, "name", 80))
			.input(
				"license",
				sql.NVarChar(40),
				text(data, "license", 40).toUpperCase(),
			)
			.query(
				`DECLARE @truck int=(SELECT Id FROM dbo.Trucks WHERE Unit=@unit); IF @unit<>'' AND @truck IS NULL THROW 51001,'TRUCK_NOT_FOUND',1; INSERT dbo.Drivers(Name,License,TruckId) VALUES(@name,@license,@truck);`,
			)
		void result
		return
	}
	if (view === "routes") {
		const origin = text(data, "origin", 60),
			destination = text(data, "destination", 60)
		if (
			origin.localeCompare(destination, undefined, { sensitivity: "base" }) ===
			0
		)
			throw new HttpError(400, "El origen y el destino deben ser diferentes.")
		const distance = number(data, "distance", 10000),
			duration = number(data, "duration", 10080)
		if (!Number.isInteger(distance) || !Number.isInteger(duration))
			throw new HttpError(
				400,
				"La distancia y duración deben ser números enteros.",
			)
		await request
			.input("origin", sql.NVarChar(60), origin)
			.input("destination", sql.NVarChar(60), destination)
			.input("distance", sql.Int, distance)
			.input("duration", sql.Int, duration)
			.query(
				"INSERT dbo.Routes(Origin,Destination,Distance,Duration) VALUES(@origin,@destination,@distance,@duration)",
			)
		return
	}
	const cargo = text(data, "type", 30)
	if (
		![
			"Carga general",
			"Carga pesada",
			"Carga frágil",
			"Cadena de frío",
		].includes(cargo)
	)
		throw new HttpError(400, "El tipo de carga no es válido.")
	await request
		.input("name", sql.NVarChar(80), text(data, "name", 80))
		.input("type", sql.NVarChar(30), cargo)
		.input("handling", sql.NVarChar(100), text(data, "handling", 100))
		.query(
			"INSERT dbo.Goods(Name,CargoType,Handling) VALUES(@name,@type,@handling)",
		)
}
interface Assignment {
	truckId: number | null
	capacity: number | null
}
export async function createShipment(input: unknown): Promise<void> {
	const data = object(input),
		client = text(data, "client", 70),
		driver = id(data, "driver"),
		route = id(data, "routeId"),
		goods = id(data, "goodsId"),
		weight = number(data, "weight", 50000),
		departure = instant(data, "departure"),
		arrival = instant(data, "arrival")
	if (departure.getTime() <= Date.now())
		throw new HttpError(400, "Selecciona una salida futura.")
	if (arrival <= departure)
		throw new HttpError(400, "La llegada debe ser posterior a la salida.")
	const pool = await getPool(),
		tx = new sql.Transaction(pool)
	await tx.begin(sql.ISOLATION_LEVEL.SERIALIZABLE)
	try {
		// Lock the driver then truck before checking schedules; concurrent requests use the same order.
		const assignment = (
			await new sql.Request(tx)
				.input("driver", sql.Int, driver)
				.query<Assignment>(
					`SELECT d.TruckId AS truckId,t.Capacity AS capacity FROM dbo.Drivers d WITH(UPDLOCK,HOLDLOCK) LEFT JOIN dbo.Trucks t WITH(UPDLOCK,HOLDLOCK) ON t.Id=d.TruckId WHERE d.Id=@driver`,
				)
		).recordset[0]
		if (!assignment?.truckId || !assignment.capacity)
			throw new HttpError(409, "Selecciona un chofer con camión asignado.")
		if (weight > assignment.capacity)
			throw new HttpError(
				409,
				"El peso supera la capacidad del camión asignado.",
			)
		const refs = (
			await new sql.Request(tx)
				.input("route", sql.Int, route)
				.input("goods", sql.Int, goods)
				.query<{ valid: number }>(
					`SELECT CASE WHEN EXISTS(SELECT 1 FROM dbo.Routes WHERE Id=@route) AND EXISTS(SELECT 1 FROM dbo.Goods WHERE Id=@goods) THEN 1 ELSE 0 END AS valid`,
				)
		).recordset[0]
		if (!refs?.valid)
			throw new HttpError(400, "La ruta o la mercancía no existe.")
		const conflict = (
			await new sql.Request(tx)
				.input("driver", sql.Int, driver)
				.input("truck", sql.Int, assignment.truckId)
				.input("departure", sql.DateTime2(0), departure)
				.input("arrival", sql.DateTime2(0), arrival)
				.query(
					`SELECT TOP(1) Id FROM dbo.Shipments WITH(UPDLOCK,HOLDLOCK) WHERE Status<>N'Entregado' AND (DriverId=@driver OR TruckId=@truck) AND Departure<@arrival AND Arrival>@departure`,
				)
		).recordset.length
		if (conflict)
			throw new HttpError(
				409,
				"El chofer o camión ya tiene un envío en ese horario.",
			)
		await new sql.Request(tx)
			.input("client", sql.NVarChar(70), client)
			.input("route", sql.Int, route)
			.input("goods", sql.Int, goods)
			.input("driver", sql.Int, driver)
			.input("truck", sql.Int, assignment.truckId)
			.input("weight", sql.Decimal(12, 2), weight)
			.input("departure", sql.DateTime2(0), departure)
			.input("arrival", sql.DateTime2(0), arrival)
			.query(
				`DECLARE @clientId int=(SELECT Id FROM dbo.Clients WITH(UPDLOCK,HOLDLOCK) WHERE Name=@client); IF @clientId IS NULL BEGIN INSERT dbo.Clients(Name) VALUES(@client); SET @clientId=CONVERT(int,SCOPE_IDENTITY()); END; INSERT dbo.Shipments(ClientId,RouteId,GoodsId,DriverId,TruckId,Weight,Departure,Arrival) VALUES(@clientId,@route,@goods,@driver,@truck,@weight,@departure,@arrival);`,
			)
		await tx.commit()
	} catch (error) {
		await tx.rollback().catch(() => {})
		throw error
	}
}
export async function advanceShipment(
	shipmentId: number,
	input: unknown,
): Promise<void> {
	const data = object(input),
		expected = text(data, "expectedStatus", 20),
		next = text(data, "status", 20)
	const transitions: Partial<Record<ShipmentStatus, ShipmentStatus>> = {
		Programado: "En tránsito",
		"En tránsito": "Entregado",
	}
	if (transitions[expected as ShipmentStatus] !== next)
		throw new HttpError(400, "La transición de estado no está permitida.")
	const tx = new sql.Transaction(await getPool())
	await tx.begin(sql.ISOLATION_LEVEL.SERIALIZABLE)
	try {
		// Acquire assignment locks in the same order as scheduling.
		const initial = (
			await new sql.Request(tx)
				.input("id", sql.Int, shipmentId)
				.query<{ driver: number; truckId: number }>(
					`SELECT DriverId AS driver,TruckId AS truckId FROM dbo.Shipments WHERE Id=@id`,
				)
		).recordset[0]
		if (!initial) throw new HttpError(404, "El envío no existe.")
		await new sql.Request(tx)
			.input("driver", sql.Int, initial.driver)
			.query(
				"SELECT Id FROM dbo.Drivers WITH(UPDLOCK,HOLDLOCK) WHERE Id=@driver",
			)
		await new sql.Request(tx)
			.input("truck", sql.Int, initial.truckId)
			.query("SELECT Id FROM dbo.Trucks WITH(UPDLOCK,HOLDLOCK) WHERE Id=@truck")
		const request = new sql.Request(tx)
			.input("id", sql.Int, shipmentId)
			.input("expected", sql.NVarChar(20), expected)
			.input("next", sql.NVarChar(20), next)
			.input("driver", sql.Int, initial.driver)
			.input("truck", sql.Int, initial.truckId)
		const result = await request.query(
			`IF @next=N'En tránsito' AND EXISTS(SELECT 1 FROM dbo.Shipments WITH(UPDLOCK,HOLDLOCK) WHERE Id<>@id AND Status=N'En tránsito' AND (DriverId=@driver OR TruckId=@truck)) THROW 51002,'ASSIGNMENT_BUSY',1; UPDATE dbo.Shipments SET Status=@next,StartedAt=CASE WHEN @next=N'En tránsito' THEN SYSUTCDATETIME() ELSE StartedAt END,DeliveredAt=CASE WHEN @next=N'Entregado' THEN SYSUTCDATETIME() ELSE DeliveredAt END WHERE Id=@id AND Status=@expected;`,
		)
		if (result.rowsAffected.reduce((a, b) => a + b, 0) !== 1)
			throw new HttpError(
				409,
				"El envío cambió en otra sesión. Actualiza su estado antes de continuar.",
			)
		await tx.commit()
	} catch (error) {
		await tx.rollback().catch(() => {})
		throw error
	}
}
