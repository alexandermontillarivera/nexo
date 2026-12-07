# Producción en el VPS

## Diagnóstico del 7 de diciembre de 2026

- VPS: `179.236.245.29`, acceso SSH por el puerto `22`.
- Aplicación: `https://nexo.apec-engineer.com`, servicio Docker `university-apps-nexo-22dbzw`.
- SQL Server: contenedor `databases-sql-server-a8lazj-sqlserver-1`, versión `17.0.5005.3`, edición Express y estado saludable.
- Nexo y SQL Server comparten una red Docker. La conexión TCP desde el contenedor de Nexo a `sqlserver:1433` funciona.
- El puerto SQL del host está vinculado a la IP privada de Tailscale. No necesita publicarse en Internet.
- Al revisar, no existían la base `NexoLogistica` ni el login `nexo_app`. El contenedor de Nexo tampoco tenía variables `DB_*`.
- La versión de Nexo desplegada arrancó el 1 de noviembre y todavía debe actualizarse con la integración actual del repositorio.

## Variables separadas

### Acceso administrativo verificado

El archivo proporcionado se llama `env.db` en la raíz del proyecto y está excluido de Git. Su `MSSQL_SA_PASSWORD` coincide con la variable activa del contenedor y permite iniciar sesión como `sa`. La autenticación se comprobó también desde el equipo Windows a través de Tailscale, seleccionando `master` y confiando en el certificado del servidor.

Para un cliente SQL en el equipo local:

- Servidor: `100.65.109.12,1433` (en clientes con campos separados, host `100.65.109.12` y puerto `1433`).
- Autenticación: SQL Server; usuario `sa`; contraseña indicada en `MSSQL_SA_PASSWORD` de `env.db`.
- Base inicial administrativa: `master`. La base del proyecto es `NexoLogistica`.
- Conexión cifrada con la opción de confiar en el certificado del servidor activada. Sin ella se reprodujo `certificate verify failed:self-signed certificate`.
- Tailscale debe estar conectado para acceder a esa IP privada. La IP pública del VPS no es el endpoint SQL publicado.

Estas son credenciales administrativas para comprobar la instancia. La aplicación utiliza su propio login `nexo_app`. `env.db` contiene variables del contenedor SQL y la aplicación no lo carga automáticamente: Nexo lee las variables `DB_*` de su propio entorno.

### Entorno de la aplicación

Configurar estas variables en la aplicación Nexo de Dokploy. La contraseña de `nexo_app` ya se generó y está guardada en los archivos privados de entorno. No utilizar la contraseña de `sa` en la aplicación.

```dotenv
DB_SERVER=sqlserver
DB_PORT=1433
DB_NAME=NexoLogistica
DB_USER=nexo_app
DB_PASSWORD=<contraseña generada para el login SQL>
DB_ENCRYPT=true
DB_TRUST_SERVER_CERTIFICATE=true
DB_CONNECTION_TIMEOUT_MS=10000
DB_REQUEST_TIMEOUT_MS=15000
HOST=0.0.0.0
PORT=4321
APP_ALLOWED_HOSTS=nexo.apec-engineer.com,localhost,127.0.0.1
AUTH_COOKIE_SECURE=true
NODE_ENV=production
```

`DB_TRUST_SERVER_CERTIFICATE=true` permite el certificado autofirmado de la instancia actual dentro de la red privada. Con un certificado validado, cambiarlo a `false`.

`APP_ALLOWED_HOSTS` debe estar disponible al ejecutar `npm run build`, además de configurar las variables de ejecución. No copiar el `.env` del entorno local a la imagen.

## Migración completada

El propietario autorizó transferir los datos del proyecto y actualizar `.env`. Se creó `NexoLogistica` en el VPS con `AUTO_CLOSE` y `AUTO_SHRINK` desactivados, y se aplicaron `001_initial.sql` y `002_auth.sql`.

Se copiaron en una transacción 8 camiones, 5 choferes, 4 rutas, 4 mercancías, 6 clientes, 6 envíos y las 2 cuentas existentes. Se conservaron identificadores, relaciones, fechas y hashes scrypt. No se transfirieron sesiones ni se ejecutó el seed nuevamente. El contenido de las siete tablas se comparó con la exportación local mediante SHA-256.

El login `nexo_app` tiene permisos `db_datareader` y `db_datawriter` exclusivamente en la base del proyecto. Se verificaron lectura y escritura revirtiendo el registro temporal, y se comprobó que no pertenece a `sysadmin` ni a `db_owner`.

El backup inicial se creó con `CHECKSUM` y se comprobó con `RESTORE VERIFYONLY`:

```text
/var/opt/mssql/backups/NexoLogistica_initial_20261207T221238Z.bak
```

Este archivo está dentro del volumen persistente SQL del VPS.

## Archivos privados de entorno

- `.env`: conecta desde el equipo local a `100.65.109.12:1433`, base `NexoLogistica`, usuario `nexo_app`. Requiere Tailscale conectado. Conserva los ajustes HTTP locales.
- `.env.production`: configuración para el contenedor Nexo en Dokploy; usa `DB_SERVER=sqlserver` y cookies seguras para HTTPS. Importar sus variables al configurar el despliegue.
- `/root/nexo-production/nexo.env` en el VPS: copia privada de la configuración del contenedor, con permisos `600`.
- `.tmp/env.local.before-production`: copia de la configuración local anterior. La base local original no fue modificada.

Estos archivos contienen credenciales y están excluidos de Git. El servidor de desarrollo se reinició para tomar el `.env` actualizado.

## Despliegue web pendiente

La aplicación pública de Dokploy todavía necesita desplegar la versión actual del repositorio e importar las variables de `.env.production`. La migración y el cambio del entorno local no actualizan esa imagen automáticamente. El conector Dokploy disponible durante el diagnóstico correspondía a otro entorno y no se utilizó para realizar cambios.

Después de desplegar, comprobar por HTTPS el inicio de sesión, `/api/health`, los catálogos y el cierre de sesión. Las pruebas automatizadas que crean usuarios o envíos deben ejecutarse en una base de pruebas.

Las otras bases y aplicaciones del VPS no fueron modificadas.
