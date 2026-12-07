import { initializeSessionControls } from "@/scripts/auth/session"
import { isView } from "@/types/logistics"
import { initializeCatalogForm } from "@/scripts/catalog/form"
import { $ } from "@/scripts/utils/dom"
import {
	getData,
	hydrateData,
	requestData,
} from "@/scripts/data/logistics-store"
import { initializeIcons } from "@/scripts/ui/icons"
import { initializeMobileNavigation } from "@/scripts/ui/mobile-navigation"
import { initializeDialogs } from "@/scripts/ui/dialogs"
import { toast } from "@/scripts/ui/toast"
import { renderSummary } from "@/scripts/overview/summary"
import { initializeOperationsTable } from "@/scripts/tables/operations"
import { initializeShipmentDetail } from "@/scripts/shipments/detail"
import { initializeShipmentForm } from "@/scripts/shipments/form"
let pageController: AbortController | undefined
function initializePage(): void {
	if (!document.querySelector("#logistics-data")) {
		pageController?.abort()
		return
	}
	pageController?.abort()
	const controller = new AbortController()
	pageController = controller
	hydrateData()
	const candidate = document.body.dataset.view,
		view = isView(candidate) ? candidate : "overview",
		renderTable = initializeOperationsTable(view)
	const refresh = () => {
		renderTable()
		renderSummary()
	}
	initializeIcons()
	initializeDialogs()
	initializeSessionControls(controller.signal)
	initializeMobileNavigation(controller.signal)
	initializeShipmentDetail(refresh, controller.signal)
	initializeShipmentForm({ view, onChange: refresh })
	initializeCatalogForm(view, refresh)
	$("#notifications").addEventListener("click", () =>
		toast(
			`${getData().shipments.filter((s) => s.status === "Programado").length} envíos programados.`,
		),
	)
	refresh()
	let loading = false
	const sync = async () => {
		if (loading || controller.signal.aborted) return
		loading = true
		try {
			await requestData("/api/logistics", "GET", undefined, controller.signal)
			if (controller.signal.aborted) return
			$("#connection-error").hidden = true
			document
				.querySelectorAll<HTMLButtonElement>("#new-resource,#new-shipment")
				.forEach((button) => (button.disabled = false))
			refresh()
		} catch {
			if (!controller.signal.aborted) {
				$("#connection-error").textContent =
					"No se pudo actualizar la operación. Revisa la conexión con SQL Server."
				$("#connection-error").hidden = false
				document
					.querySelectorAll<HTMLButtonElement>("#new-resource,#new-shipment")
					.forEach((button) => (button.disabled = true))
			}
		} finally {
			loading = false
		}
	}
	const timer = setInterval(() => {
		if (!document.hidden) void sync()
	}, 15000)
	controller.signal.addEventListener("abort", () => clearInterval(timer), {
		once: true,
	})
	document.addEventListener(
		"visibilitychange",
		() => {
			if (!document.hidden) void sync()
		},
		{ signal: controller.signal },
	)
}
document.addEventListener("astro:after-swap", initializePage)
if (document.readyState === "loading")
	document.addEventListener("DOMContentLoaded", initializePage, { once: true })
else initializePage()
