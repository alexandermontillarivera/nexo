import type {
	View,
	LogisticsData,
	TableOptions,
	OperationsTable,
} from "@/types/logistics"
import { badge, time, date, route } from "@/scripts/utils/format"
import { escapeHTML } from "@/scripts/utils/dom"
export function buildOperationsTable(
	view: View,
	data: LogisticsData,
	{ filter = "Todos", query = "" }: TableOptions = {},
): OperationsTable {
	const isShipments = view === "overview" || view === "shipments"
	const inTransit = (truckId: number) =>
		data.shipments.some(
			(s) => s.truckId === truckId && s.status === "En tránsito",
		)
	let heads: string[] = [],
		rows: string[] = []
	if (isShipments) {
		heads = [
			"Envío / Cliente",
			"Ruta",
			"Chofer",
			"Estado",
			"Llegada estimada",
			"",
		]
		rows = data.shipments
			.filter(
				(s) =>
					(filter === "Todos" || s.status === filter) &&
					[s.id, s.client, s.origin, s.destination, s.driverName, s.truckUnit]
						.join(" ")
						.toLowerCase()
						.includes(query),
			)
			.map(
				(s) =>
					`<tr><td><strong>${escapeHTML(s.id)}</strong><small>${escapeHTML(s.client)}</small></td><td>${route(s)}</td><td>${escapeHTML(s.driverName)}<small>Camión ${escapeHTML(s.truckUnit)}</small></td><td>${badge(s.status)}</td><td>${time(s.arrival)}<small>${date(s.arrival)}</small></td><td><button class="row-button" data-detail="${escapeHTML(s.id)}" aria-label="Ver detalle de ${escapeHTML(s.id)}">↗</button></td></tr>`,
			)
	} else {
		let records: string[][] = []
		if (view === "fleet") {
			heads = ["Unidad", "Modelo", "Capacidad", "Estado"]
			records = data.trucks.map((t) => [
				t.unit,
				t.model,
				t.capacity.toLocaleString("es-DO") + " kg",
				inTransit(t.id) ? "En tránsito" : "Disponible",
			])
		}
		if (view === "drivers") {
			heads = ["Chofer", "Licencia", "Unidad asignada", "Estado"]
			records = data.drivers.map((d) => [
				d.name,
				d.license,
				d.truckUnit || "Sin asignar",
				d.truckId && inTransit(d.truckId) ? "En tránsito" : "Disponible",
			])
		}
		if (view === "routes") {
			heads = ["Origen", "Destino", "Distancia estimada", "Tiempo estimado"]
			records = data.routes.map((r) => [
				r.origin,
				r.destination,
				r.distance + " km",
				[
					Math.floor(r.duration / 60) ? Math.floor(r.duration / 60) + " h" : "",
					r.duration % 60 ? (r.duration % 60) + " min" : "",
				]
					.filter(Boolean)
					.join(" "),
			])
		}
		if (view === "goods") {
			heads = ["Mercancía", "Código", "Tipo de carga", "Manipulación"]
			records = data.goods.map((g) => [g.name, g.code, g.type, g.handling])
		}
		rows = records
			.filter((r) => r.join(" ").toLowerCase().includes(query))
			.map(
				(r) =>
					`<tr>${r.map((v, i) => `<td>${i === 0 ? `<strong>${escapeHTML(v)}</strong>` : i === 3 && (view === "fleet" || view === "drivers") ? `<span class="badge ${v === "Disponible" ? "delivered" : "transit"}">${escapeHTML(v)}</span>` : escapeHTML(v)}</td>`).join("")}</tr>`,
			)
	}
	const labels: Record<View, string> = {
		overview: "Envíos recientes",
		shipments: "Todos los envíos",
		fleet: "Flota de camiones",
		drivers: "Equipo de choferes",
		routes: "Rutas disponibles",
		goods: "Catálogo de mercancías",
	}
	return { heads, rows, total: rows.length, title: labels[view], isShipments }
}
