export function initializeSessionControls(signal?: AbortSignal): void {
	document
		.querySelectorAll<HTMLButtonElement>("[data-logout]")
		.forEach((button) =>
			button.addEventListener(
				"click",
				async () => {
					if (button.disabled) return
					button.disabled = true
					try {
						const response = await fetch("/api/auth/logout", {
							method: "POST",
							headers: { "Content-Type": "application/json" },
							body: "{}",
							cache: "no-store",
						})
						if (!response.ok && response.status !== 401)
							throw new Error("No se pudo cerrar la sesión.")
						location.replace("/login")
					} catch {
						button.disabled = false
						const notice =
							document.getElementById("connection-error") ||
							document.getElementById("auth-error")
						if (notice) {
							notice.textContent =
								"No se pudo cerrar la sesión. Vuelve a intentarlo."
							notice.hidden = false
						}
					}
				},
				{ signal },
			),
		)
}
export function redirectToLogin(): void {
	location.replace(
		"/login?expired=1&next=" +
			encodeURIComponent(location.pathname + location.search),
	)
}
