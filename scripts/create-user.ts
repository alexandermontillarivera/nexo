import { randomBytes } from "node:crypto"
import { mkdir, writeFile } from "node:fs/promises"
import { createUser } from "@/server/auth/service"
import { closePool } from "@/server/db/pool"
const email = process.argv[2],
	name = process.argv.slice(3).join(" ") || "Alexander Montilla Rivera"
if (!email)
	throw new Error(
		'Indica el correo: npm run user:create -- correo@empresa.com "Nombre"',
	)
const supplied = process.env.AUTH_INITIAL_PASSWORD
const password = supplied || randomBytes(24).toString("base64url")
try {
	const user = await createUser(email, name, password, false)
	if (!supplied) {
		await mkdir(".tmp", { recursive: true })
		await writeFile(
			".tmp/initial-access.txt",
			`Correo: ${user.email}\nContraseña temporal: ${password}\n\nUtiliza estas credenciales para iniciar sesión. Este archivo está excluido de Git.\n`,
			{ encoding: "utf8", mode: 0o600 },
		)
		console.log(
			"Usuario creado. Credenciales guardadas en .tmp/initial-access.txt; no se muestran en consola.",
		)
	} else
		console.log(
			"Usuario creado con la contraseña indicada, almacenada únicamente como hash.",
		)
} finally {
	await closePool()
}
