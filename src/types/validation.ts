import type { LogisticsData } from "@/types/logistics"
const record = (value: unknown): value is Record<string, unknown> =>
	typeof value === "object" && value !== null && !Array.isArray(value)
const strings = (value: Record<string, unknown>, keys: string[]) =>
	keys.every((key) => typeof value[key] === "string")
const numbers = (value: Record<string, unknown>, keys: string[]) =>
	keys.every(
		(key) => typeof value[key] === "number" && Number.isFinite(value[key]),
	)
const nullableNumber = (value: unknown) =>
	value === null || (typeof value === "number" && Number.isFinite(value))
const nullableString = (value: unknown) =>
	value === null || typeof value === "string"
export function isLogisticsData(value: unknown): value is LogisticsData {
	if (!record(value)) return false
	return (
		Array.isArray(value.trucks) &&
		value.trucks.every(
			(row) =>
				record(row) &&
				numbers(row, ["id", "capacity"]) &&
				strings(row, ["unit", "model"]),
		) &&
		Array.isArray(value.drivers) &&
		value.drivers.every(
			(row) =>
				record(row) &&
				numbers(row, ["id"]) &&
				strings(row, ["name", "license"]) &&
				nullableNumber(row.truckId) &&
				nullableString(row.truckUnit),
		) &&
		Array.isArray(value.routes) &&
		value.routes.every(
			(row) =>
				record(row) &&
				numbers(row, ["id", "distance", "duration"]) &&
				strings(row, ["origin", "destination"]),
		) &&
		Array.isArray(value.goods) &&
		value.goods.every(
			(row) =>
				record(row) &&
				numbers(row, ["id"]) &&
				strings(row, ["code", "name", "type", "handling"]),
		) &&
		Array.isArray(value.shipments) &&
		value.shipments.every(
			(row) =>
				record(row) &&
				numbers(row, [
					"shipmentId",
					"routeId",
					"goodsId",
					"truckId",
					"driver",
					"weight",
				]) &&
				strings(row, [
					"id",
					"client",
					"origin",
					"destination",
					"goods",
					"driverName",
					"truckUnit",
					"departure",
					"arrival",
				]) &&
				["Programado", "En tránsito", "Entregado"].includes(
					String(row.status),
				) &&
				nullableString(row.startedAt) &&
				nullableString(row.deliveredAt),
		)
	)
}
