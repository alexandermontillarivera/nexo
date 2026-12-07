import { readFile, readdir } from "node:fs/promises"
import sql from "mssql"
import { databaseConfig } from "@/server/db/config"
const mode = process.argv[2] || "migrate"
const config = databaseConfig(true)
if (!["migrate", "seed", "check", "create"].includes(mode))
	throw new Error("Use migrate, seed, check or create.")
if (mode === "create") config.database = "master"
const pool = await new sql.ConnectionPool(config).connect()
try {
	if (mode === "check") {
		await pool.request().query("SELECT 1")
		console.log("SQL Server: conexión correcta.")
	} else if (mode === "create") {
		const name = process.env.DB_NAME || ""
		if (!/^[A-Za-z][A-Za-z0-9_]{0,127}$/.test(name))
			throw new Error("Nombre de base de datos no válido.")
		await pool
			.request()
			.input("name", sql.NVarChar(128), name)
			.query(
				`IF DB_ID(@name) IS NULL BEGIN DECLARE @sql nvarchar(max)=N'CREATE DATABASE '+QUOTENAME(@name);EXEC sp_executesql @sql;END`,
			)
		console.log("Base de datos disponible.")
	} else {
		const tx = new sql.Transaction(pool)
		await tx.begin()
		try {
			await new sql.Request(tx).query(
				`DECLARE @result int; EXEC @result=sp_getapplock @Resource=N'nexo-database-setup',@LockMode='Exclusive',@LockOwner='Transaction',@LockTimeout=15000; IF @result<0 THROW 51000,'Could not lock database setup',1;`,
			)
			if (mode === "migrate") {
				const directory = new URL("../database/migrations/", import.meta.url)
				const files = (await readdir(directory))
					.filter((file) => /^\d+_[a-z0-9_]+\.sql$/.test(file))
					.sort()
				const versions = (
					await new sql.Request(tx).query<{ Version: number }>(
						`IF OBJECT_ID(N'dbo.SchemaMigrations',N'U') IS NOT NULL SELECT Version FROM dbo.SchemaMigrations; ELSE SELECT 0 AS Version;`,
					)
				).recordset.map((row) => row.Version)
				for (const file of files) {
					const version = Number(file.split("_")[0])
					if (!versions.includes(version))
						await new sql.Request(tx).batch(
							await readFile(new URL(file, directory), "utf8"),
						)
				}
			} else
				await new sql.Request(tx).batch(
					await readFile(
						new URL("../database/seed.sql", import.meta.url),
						"utf8",
					),
				)
			await tx.commit()
			console.log(
				mode === "migrate"
					? "Migraciones aplicadas."
					: "Datos iniciales cargados.",
			)
		} catch (error) {
			await tx.rollback().catch(() => {})
			throw error
		}
	}
} finally {
	await pool.close()
}
