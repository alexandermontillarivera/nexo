import { initializeSessionControls } from "@/scripts/auth/session"
async function send(
	url: string,
	payload: unknown,
): Promise<{ redirect: string }> {
	const response = await fetch(url, {
		method: "POST",
		headers: { "Content-Type": "application/json" },
		body: JSON.stringify(payload),
		cache: "no-store",
	})
	const result: unknown = await response.json()
	if (!response.ok) {
		const error =
			typeof result === "object" &&
			result !== null &&
			"error" in result &&
			typeof result.error === "string"
				? result.error
				: "No se pudo completar la solicitud."
		throw new Error(error)
	}
	if (
		typeof result !== "object" ||
		result === null ||
		!("redirect" in result) ||
		typeof result.redirect !== "string" ||
		!result.redirect.startsWith("/") ||
		result.redirect.startsWith("//")
	)
		throw new Error("La respuesta del servidor no es válida.")
	return { redirect: result.redirect }
}
function field(form: HTMLFormElement, name: string): string {
	return form.querySelector<HTMLInputElement>(`[name="${name}"]`)?.value || ""
}
let formController: AbortController | undefined
function initializeAuthForms(): void {
	formController?.abort()
	if (!document.querySelector(".auth-form")) return
	const controller = new AbortController()
	formController = controller
	for (const form of document.querySelectorAll<HTMLFormElement>(
		"#login-form",
	)) {
		form.addEventListener(
			"submit",
			async (event) => {
				event.preventDefault()
				const button = form.querySelector<HTMLButtonElement>(
						"button[type=submit]",
					)!,
					error = document.getElementById("auth-error")!
				if (button.disabled) return
				button.disabled = true
				error.textContent = ""
				form.setAttribute("aria-busy", "true")
				try {
					const result = await send("/api/auth/login", {
						email: field(form, "email"),
						password: field(form, "password"),
						next: field(form, "next"),
					})
					if (!controller.signal.aborted) location.assign(result.redirect)
				} catch (problem) {
					error.textContent =
						problem instanceof Error
							? problem.message
							: "No se pudo iniciar sesión."
					button.disabled = false
					form.removeAttribute("aria-busy")
				}
			},
			{ signal: controller.signal },
		)
	}
	document
		.querySelectorAll<HTMLButtonElement>("[data-toggle-password]")
		.forEach((button) =>
			button.addEventListener(
				"click",
				() => {
					const input = document.getElementById(
						button.dataset.togglePassword || "",
					)
					if (!(input instanceof HTMLInputElement)) return
					const visible = input.type === "password"
					input.type = visible ? "text" : "password"
					button.textContent = visible ? "Ocultar" : "Mostrar"
					button.setAttribute(
						"aria-label",
						visible ? "Ocultar contraseña" : "Mostrar contraseña",
					)
					button.setAttribute("aria-pressed", String(visible))
				},
				{ signal: controller.signal },
			),
		)
	initializeSessionControls(controller.signal)
}
document.addEventListener("astro:after-swap", initializeAuthForms)
if (document.readyState === "loading")
	document.addEventListener("DOMContentLoaded", initializeAuthForms, {
		once: true,
	})
else initializeAuthForms()
