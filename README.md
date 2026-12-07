# Nexo · Gestión logística con SQL Server

Aplicación Astro con TypeScript estricto, renderizado en servidor y SQL Server. La conexión permanece en el servidor; el navegador utiliza las rutas `/api`. Los registros operativos ya no se guardan en localStorage.

## Requisitos

- Node compatible con Astro (gestión con fnm; validado con Node 24.14.1).
- SQL Server accesible por TCP, con autenticación SQL habilitada.
- Un usuario SQL con acceso a la base de datos. La aplicación necesita lectura y escritura; los cambios de esquema usan una cuenta con permisos de DDL.

## Variables separadas

Copia `.env.example` a `.env` y completa cada variable. `.env` está excluido de Git.

| Variable                      | Uso                                                                                                                                                           |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `DB_SERVER`                   | Servidor SQL Server, sin puerto ni instancia en la cadena                                                                                                     |
| `DB_PORT`                     | Puerto TCP, normalmente 1433                                                                                                                                  |
| `DB_NAME`                     | Base de datos                                                                                                                                                 |
| `DB_USER`                     | Usuario SQL de la aplicación                                                                                                                                  |
| `DB_PASSWORD`                 | Contraseña SQL                                                                                                                                                |
| `DB_ENCRYPT`                  | `true` o `false`; habilita TLS                                                                                                                                |
| `DB_TRUST_SERVER_CERTIFICATE` | `true` para certificados locales autofirmados; `false` con un certificado válido en producción                                                                |
| `DB_CONNECTION_TIMEOUT_MS`    | Tiempo máximo de conexión                                                                                                                                     |
| `DB_REQUEST_TIMEOUT_MS`       | Tiempo máximo por consulta                                                                                                                                    |
| `DB_MIGRATION_USER`           | Cuenta opcional con permisos para crear base/tablas, utilizada únicamente por comandos `db:*`                                                                 |
| `DB_MIGRATION_PASSWORD`       | Contraseña de la cuenta de migraciones                                                                                                                        |
| `APP_ALLOWED_HOSTS`           | Hosts HTTP permitidos, separados por comas; por defecto `localhost,127.0.0.1`. Se aplica al compilar; añade el dominio de producción antes de `npm run build` |
| `HOST`, `PORT`                | Interfaz y puerto HTTP de la aplicación                                                                                                                       |

En producción también puedes inyectar estas variables desde el servicio de hosting. Nunca llevan prefijo `PUBLIC_`. Las fechas de los envíos se almacenan en UTC y se presentan en la zona horaria del navegador.

## Preparación de la base

Con una cuenta SQL de instalación configurada:

```sh
npm install
npm run db:create
npm run db:migrate
npm run db:check
```

`db:create` necesita permiso para crear bases y no altera una base existente. `db:migrate` aplica el esquema dentro de una transacción con un bloqueo de migración; no elimina tablas ni registros. Una cuenta de aplicación no necesita permiso para ejecutar migraciones.

Para cargar la muestra, únicamente en una base vacía:

```sh
npm run db:seed
```

El seed no borra ni sobrescribe datos: rechaza una base que ya contenga registros operativos.

### Instalación local con autenticación Windows administrativa

El script siguiente crea una base, un login SQL independiente y las tablas, otorga lectura/escritura a ese usuario y guarda una contraseña aleatoria en `.env`. **Ejecutarlo realiza cambios persistentes en SQL Server.** Requiere `sqlcmd` y permisos administrativos SQL mediante tu cuenta Windows:

```powershell
pwsh -NoProfile -File scripts/setup-local.ps1 -WithSampleData
```

Los valores predeterminados son servidor `localhost`, puerto `1433`, base `NexoLogistica` y usuario `nexo_app`. No sobrescribe `.env` ni modifica un login existente. Omite `-WithSampleData` para crear las tablas vacías. Si una etapa falla, conserva `.env` para poder recuperar la configuración y comunica el paso que falló.

## Ejecutar

```sh
npm run dev
```

Producción:

```sh
npm run build
npm start
```

`npm start` carga `.env` si existe. La salida usa `@astrojs/node` en modo standalone.

## Modelo y comportamiento

- `Trucks`: camiones, unidad única, modelo y capacidad.
- `Drivers`: choferes, licencia única y unidad asignada opcional; una unidad no se asigna a dos choferes.
- `Routes`: origen, destino, distancia y duración; no permite rutas con origen igual al destino.
- `Goods`: mercancías, código derivado del identificador, tipo de carga y manipulación.
- `Clients`: clientes por nombre.
- `Shipments`: relaciona cliente, ruta, mercancía, chofer y camión; conserva horarios, peso, estado e instantes reales de inicio y entrega.
- `SchemaMigrations`: versiones aplicadas del esquema.

La programación valida las relaciones, capacidad del camión, fechas y cruces de horario de chofer o unidad dentro de una transacción. Los estados avanzan `Programado → En tránsito → Entregado`; el cliente envía el estado esperado y recibe un conflicto si otra sesión ya lo cambió. Los catálogos nuevos aparecen en los selectores de envíos.

El resumen calcula disponibilidad, entregas y kilómetros a partir de los registros. La interfaz vuelve a consultar SQL Server cada 15 segundos cuando la pestaña está visible. El mapa sigue siendo ilustrativo: esta integración no incluye telemetría GPS.

No se mantiene una base de datos alternativa en el navegador. Ante un fallo SQL se muestra un aviso, se deshabilitan las altas y la API devuelve un error sin exponer credenciales. Las operaciones de escritura requieren JSON, limitan el tamaño del cuerpo y rechazan orígenes externos. La aplicación requiere inicio de sesión para acceder al panel y a la API. `DB_USER` sigue siendo únicamente la credencial técnica de conexión SQL, independiente de los usuarios de la aplicación.

## API

| Método | Ruta                                                   | Resultado                                                            |
| ------ | ------------------------------------------------------ | -------------------------------------------------------------------- |
| GET    | `/api/health`                                          | Estado de conexión SQL, sin secretos                                 |
| GET    | `/api/logistics`                                       | Datos operativos completos                                           |
| GET    | `/api/catalogs/fleet`, `/drivers`, `/routes`, `/goods` | Registros del catálogo solicitado, usando el prefijo `/api/catalogs` |
| POST   | `/api/catalogs/:view`                                  | Crear camión, chofer, ruta o mercancía                               |
| GET    | `/api/shipments`                                       | Envíos                                                               |
| POST   | `/api/shipments`                                       | Programar un envío                                                   |
| PATCH  | `/api/shipments/:id`                                   | Avanzar estado con `expectedStatus` y `status`                       |

La UI y los endpoints utilizan los mismos registros. No se han añadido operaciones de borrado a la interfaz.

## Verificación

```sh
npm test
npm run typecheck
npm run format:check
npm run build
```

Prueba contra un servidor en ejecución y una base SQL configurada:

```sh
npm run test:integration
```

La URL predeterminada de esa prueba es `http://127.0.0.1:4333`; se puede cambiar con `TEST_BASE_URL`. La prueba crea registros identificados con un prefijo aleatorio, comprueba las altas y sus relaciones, capacidad, concurrencia de reservas, cambios de estado, renderizado de servidor y protección de origen. Retira sus propios registros al finalizar mediante consultas parametrizadas. Necesita acceso SQL de lectura/escritura para limpiar esos registros. Es preferible ejecutarla en una base de pruebas.

## Autenticación

La configuración y el diagnóstico del VPS están en [Producción](docs/production.md).

El acceso está en `/login`. Las páginas privadas redirigen allí cuando no hay sesión; la API responde `401`. No hay registro público ni recuperación de contraseña. Los usuarios se crean con el comando administrativo:

```sh
npm run db:migrate
npm run user:create -- usuario@empresa.com "Nombre Apellido"
```

La cuenta inicial solicitada es `alexandermontillarivera@gmail.com`, con la contraseña proporcionada por el propietario y guardada exclusivamente como hash scrypt con sal aleatoria. La contraseña no forma parte del código ni de `.env`.

Si no se proporciona `AUTH_INITIAL_PASSWORD` al ejecutar `user:create`, el comando genera una contraseña temporal, la guarda en `.tmp/initial-access.txt` (ignorado por Git) para utilizarla al iniciar sesión. Si se proporciona esa variable únicamente al proceso de creación, usa la contraseña elegida para iniciar sesión directamente. No sobrescribe cuentas existentes.

Las sesiones duran ocho horas y se guardan en SQL Server; en el navegador solo se conserva un token aleatorio en una cookie `HttpOnly` y `SameSite=Lax`. SQL almacena el hash del token. Las cookies son `Secure` sobre HTTPS; también puede forzarse con `AUTH_COOKIE_SECURE=true`. Para HTTP local debe permanecer en `false` o sin definir.

El perfil muestra el usuario conectado. La pantalla de cuenta y sus accesos fueron retirados. El cierre de sesión revoca la sesión del servidor. Después de cinco intentos fallidos la cuenta se bloquea durante quince minutos; hay además un límite de veinte intentos por dirección en ese periodo.

La migración `002_auth.sql` añade `AuthUsers`, `AuthSessions` y `AuthLoginThrottle`. Se aplican con una cuenta con permisos para crear tablas, como las demás migraciones. No cambia los registros logísticos.

```sh
npm run test:auth
npm run test:integration
```

Ambas pruebas utilizan usuarios temporales y los retiran al finalizar. La prueba logística inicia sesión por la misma API que la interfaz. La prueba de autenticación comprueba cookies, rutas protegidas, contraseña, rotación, expiración, logout, origen y bloqueo por intentos.
