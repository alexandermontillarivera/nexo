import type { Refresh, ShipmentStatus } from "@/types/logistics"
import { $, escapeHTML } from "@/scripts/utils/dom"
import { badge, time, date, route } from "@/scripts/utils/format"
import {
	getData,
	requestData,
	errorMessage,
} from "@/scripts/data/logistics-store"
import { toast } from "@/scripts/ui/toast"
export function initializeShipmentDetail(
	onChange: Refresh,
	signal: AbortSignal,
): void {
	function showDetail(id: string) {
		const s = getData().shipments.find((s) => s.id === id)
		if (!s) return
		const stages: ShipmentStatus[] = ["Programado", "En tránsito", "Entregado"],
			current = stages.indexOf(s.status)
		$("#detail-content").innerHTML =
			`<div class="dialog-heading"><div><span class="eyebrow">DETALLE DEL ENVÍO</span><h2>${escapeHTML(s.id)}</h2></div><button class="icon-button" data-close-detail aria-label="Cerrar">✕</button></div><p class="dialog-intro">${escapeHTML(s.client)}</p>${badge(s.status)}<div class="detail-grid"><div><small>Origen → Destino</small><strong>${route(s)}</strong></div><div><small>Mercancía</small><strong>${escapeHTML(s.goods)}</strong></div><div><small>Chofer / Unidad</small><strong>${escapeHTML(s.driverName)} · ${escapeHTML(s.truckUnit)}</strong></div><div><small>Peso</small><strong>${s.weight.toLocaleString("es-DO")} kg</strong></div><div><small>Salida</small><strong>${date(s.departure)} · ${time(s.departure)}</strong></div><div><small>Llegada estimada</small><strong>${date(s.arrival)} · ${time(s.arrival)}</strong></div></div><h2>Seguimiento del envío</h2><div class="timeline">${stages.map((stage, i) => `<p class="${i <= current ? "done" : ""}">${stage}<small>${i <= current ? "Estado registrado" : "Pendiente"}${i === 1 && s.startedAt ? " · " + time(s.startedAt) : i === 2 && s.deliveredAt ? " · " + time(s.deliveredAt) : ""}</small></p>`).join("")}</div><div class="dialog-actions">${current < 2 ? `<button class="primary" data-advance="${escapeHTML(s.id)}">${current === 0 ? "Iniciar viaje" : "Marcar como entregado"} ↗</button>` : '<span class="badge delivered">Entrega completada</span>'}</div>`
		const dialog = $<HTMLDialogElement>("#detail-dialog")
		if (!dialog.open) dialog.showModal()
	}
	document.addEventListener(
		"click",
		async (event) => {
			if (!(event.target instanceof Element)) return
			const detail = event.target.closest<HTMLElement>("[data-detail]")
			if (detail) showDetail(detail.dataset.detail || "")
			if (event.target.closest("[data-close-detail]"))
				$<HTMLDialogElement>("#detail-dialog").close()
			const advance = event.target.closest<HTMLButtonElement>("[data-advance]")
			if (!advance || advance.disabled) return
			const s = getData().shipments.find(
				(s) => s.id === advance.dataset.advance,
			)
			if (!s || s.status === "Entregado") return
			advance.disabled = true
			try {
				await requestData(`/api/shipments/${s.shipmentId}`, "PATCH", {
					expectedStatus: s.status,
					status: s.status === "Programado" ? "En tránsito" : "Entregado",
				})
				if (signal.aborted) return
				onChange()
				showDetail(s.id)
				toast("Estado del envío actualizado.")
			} catch (error) {
				if (signal.aborted) return
				toast(errorMessage(error))
				try {
					await requestData("/api/logistics", "GET", undefined, signal)
					onChange()
					showDetail(s.id)
				} catch {}
			} finally {
				advance.disabled = false
			}
		},
		{ signal },
	)
}
