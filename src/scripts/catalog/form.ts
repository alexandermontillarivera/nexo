import type { View, Refresh } from "@/types/logistics"
import { isCatalogView } from "@/types/logistics"
import { $, formValues } from "@/scripts/utils/dom"
import { catalogActions } from "@/scripts/catalog/config"
import { requestData, errorMessage } from "@/scripts/data/logistics-store"
import { toast } from "@/scripts/ui/toast"
export function initializeCatalogForm(view: View, onChange: Refresh): void {
	if (!isCatalogView(view)) return
	const action = catalogActions[view],
		dialog = $<HTMLDialogElement>("#catalog-dialog"),
		form = $<HTMLFormElement>("#catalog-form")
	$("#new-resource").addEventListener("click", () => {
		form.reset()
		$("#catalog-error").textContent = ""
		dialog.showModal()
	})
	dialog
		.querySelectorAll("[data-close-catalog]")
		.forEach((button) => button.addEventListener("click", () => dialog.close()))
	form.addEventListener("submit", async (event) => {
		event.preventDefault()
		const submit = form.querySelector<HTMLButtonElement>("button[type=submit]")!
		if (submit.disabled) return
		submit.disabled = true
		$("#catalog-error").textContent = ""
		try {
			await requestData(`/api/catalogs/${view}`, "POST", formValues(form))
			if (!document.contains(form)) return
			dialog.close()
			form.reset()
			onChange()
			toast(action.success)
		} catch (error) {
			if (document.contains(form))
				$("#catalog-error").textContent = errorMessage(error)
		} finally {
			submit.disabled = false
		}
	})
}
