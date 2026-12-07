import type { LogisticsData } from "@/types/logistics"
import { time, date, route } from "@/scripts/utils/format"
import { escapeHTML } from "@/scripts/utils/dom"
export function metrics(data: LogisticsData) {
	const busy = new Set(
		data.shipments
			.filter((s) => s.status === "En tránsito")
			.map((s) => s.truckId),
	)
	return {
		active: data.shipments.filter((s) => s.status !== "Entregado").length,
		delivered: data.shipments.filter((s) => s.status === "Entregado").length,
		available: data.trucks.filter((t) => !busy.has(t.id)).length,
		total: data.trucks.length,
		transit: busy.size,
		distance: data.shipments
			.filter((s) => s.status === "Entregado")
			.reduce(
				(sum, s) =>
					sum + (data.routes.find((r) => r.id === s.routeId)?.distance || 0),
				0,
			),
	}
}
export function departures(data: LogisticsData): string {
	const rows = data.shipments
		.filter((s) => s.status === "Programado")
		.sort((a, b) => a.departure.localeCompare(b.departure))
		.slice(0, 3)
	return rows.length
		? rows
				.map(
					(s) =>
						`<div class="departure"><div class="departure-time">${time(s.departure)}<small>${date(s.departure)}</small></div><div class="departure-route"><strong>${route(s)}</strong><small>${escapeHTML(s.id)} · ${escapeHTML(s.driverName)}</small></div><button data-detail="${escapeHTML(s.id)}" aria-label="Ver envío ${escapeHTML(s.id)}">↗</button></div>`,
				)
				.join("")
		: '<p class="empty">No hay salidas pendientes.</p>'
}
