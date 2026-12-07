import type { View, Refresh } from "@/types/logistics"
import { $, formValues, escapeHTML } from "@/scripts/utils/dom"
import {
	getData,
	requestData,
	errorMessage,
} from "@/scripts/data/logistics-store"
import { toast } from "@/scripts/ui/toast"
export function initializeShipmentForm({
	onChange,
}: {
	view: View
	onChange: Refresh
}): void {
	const trigger = document.querySelector<HTMLButtonElement>("#new-shipment")
	if (!trigger) return
	const form = $<HTMLFormElement>("#shipment-form"),
		dialog = $<HTMLDialogElement>("#shipment-dialog")
	trigger.onclick = () => {
		form.reset()
		$("#form-error").textContent = ""
		const data = getData()
		const options = (name: string, items: { id: number; label: string }[]) => {
			$<HTMLSelectElement>(`#shipment-form [name="${name}"]`).innerHTML =
				items.length
					? items
							.map(
								(item) =>
									`<option value="${item.id}">${escapeHTML(item.label)}</option>`,
							)
							.join("")
					: '<option value="">No hay registros disponibles</option>'
		}
		options(
			"routeId",
			data.routes.map((r) => ({
				id: r.id,
				label: r.origin + " → " + r.destination,
			})),
		)
		options(
			"goodsId",
			data.goods.map((g) => ({ id: g.id, label: g.name })),
		)
		options(
			"driver",
			data.drivers
				.filter((d) => d.truckId)
				.map((d) => ({ id: d.id, label: d.name + " · " + d.truckUnit })),
		)
		const local = (date: Date) =>
			new Date(date.getTime() - date.getTimezoneOffset() * 60000)
				.toISOString()
				.slice(0, 16)
		$<HTMLInputElement>("#shipment-form [name=departure]").value = local(
			new Date(Date.now() + 3600000),
		)
		$<HTMLInputElement>("#shipment-form [name=arrival]").value = local(
			new Date(Date.now() + 14400000),
		)
		dialog.showModal()
	}
	form.onsubmit = async (event) => {
		event.preventDefault()
		const submit = form.querySelector<HTMLButtonElement>("button[type=submit]")!
		if (submit.disabled) return
		submit.disabled = true
		$("#form-error").textContent = ""
		try {
			const values = formValues(form)
			const departure = new Date(values.departure),
				arrival = new Date(values.arrival)
			if (
				!Number.isFinite(departure.getTime()) ||
				!Number.isFinite(arrival.getTime())
			)
				throw new Error("Completa las fechas del envío.")
			await requestData("/api/shipments", "POST", {
				client: values.client,
				routeId: Number(values.routeId),
				goodsId: Number(values.goodsId),
				driver: Number(values.driver),
				weight: Number(values.weight),
				departure: departure.toISOString(),
				arrival: arrival.toISOString(),
			})
			if (!document.contains(form)) return
			dialog.close()
			onChange()
			toast("Envío programado correctamente.")
		} catch (error) {
			if (document.contains(form))
				$("#form-error").textContent = errorMessage(error)
		} finally {
			submit.disabled = false
		}
	}
}
