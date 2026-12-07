import { $ } from "@/scripts/utils/dom"
import { getData } from "@/scripts/data/logistics-store"
import { metrics, departures } from "@/scripts/overview/metrics"
export function renderSummary(): void {
	if (!document.querySelector("#overview")) return
	const data = getData(),
		values = metrics(data)
	$("#active-count").textContent = String(values.active)
	$("#delivered-count").textContent = String(values.delivered)
	$("#fleet-available").innerHTML =
		`${values.available}<span>/ ${values.total}</span>`
	$("#distance-count").innerHTML =
		`${values.distance.toLocaleString("es-DO")}<span>km</span>`
	$("#capacity-bars").innerHTML = data.trucks
		.map((_, index) => (index < values.available ? "<b></b>" : "<i></i>"))
		.join("")
	$("#map-count").textContent = `${values.transit} camiones en tránsito`
	$("#departures").innerHTML = departures(data)
}
