# Diagrama entidad-relación · Nexo Logística

[Abrir el diagrama completo en SVG](diagrama-entidad-relacion.svg)

El diagrama corresponde al esquema SQL Server definido en `001_initial.sql` y `002_auth.sql`. Incluye las diez tablas, sus campos y las relaciones implementadas mediante claves foráneas. Los nombres de tablas y columnas se conservan como aparecen en la base de datos.

```mermaid
erDiagram
    Trucks |o--o| Drivers : "asignación opcional · TruckId único"
    Trucks ||--o{ Shipments : "transporta · TruckId"
    Drivers ||--o{ Shipments : "conduce · DriverId"
    Clients ||--o{ Shipments : "solicita · ClientId"
    Routes ||--o{ Shipments : "recorre · RouteId"
    Goods ||--o{ Shipments : "contiene · GoodsId"
    AuthUsers ||--o{ AuthSessions : "inicia · UserId"

    Trucks {
        int Id PK "IDENTITY"
        nvarchar_20 Unit UK "Código de unidad"
        nvarchar_60 Model "Modelo"
        decimal_12_2 Capacity "Capacidad en kg"
    }
    Drivers {
        int Id PK "IDENTITY"
        nvarchar_80 Name "Nombre"
        nvarchar_40 License UK "Licencia"
        int TruckId FK, UK "NULL permitido; único si tiene valor"
    }
    Clients {
        int Id PK "IDENTITY"
        nvarchar_70 Name UK "Nombre del cliente"
    }
    Routes {
        int Id PK "IDENTITY"
        nvarchar_60 Origin "Parte de UNIQUE compuesto"
        nvarchar_60 Destination "Parte de UNIQUE compuesto"
        int Distance "Distancia en km"
        int Duration "Duración en minutos"
    }
    Goods {
        int Id PK "IDENTITY"
        nvarchar_80 Name UK "Nombre de mercancía"
        nvarchar_30 CargoType "Tipo de carga"
        nvarchar_100 Handling "Manipulación"
    }
    Shipments {
        int Id PK "IDENTITY desde 1001"
        int ClientId FK "Cliente obligatorio"
        int RouteId FK "Ruta obligatoria"
        int GoodsId FK "Mercancía obligatoria"
        int DriverId FK "Chofer obligatorio"
        int TruckId FK "Camión obligatorio"
        decimal_12_2 Weight "Peso en kg"
        datetime2_0 Departure "Salida"
        datetime2_0 Arrival "Llegada estimada"
        nvarchar_20 Status "Programado por defecto"
        datetime2_0 StartedAt "NULL permitido"
        datetime2_0 DeliveredAt "NULL permitido"
        datetime2_0 CreatedAt "Fecha UTC por defecto"
    }
    AuthUsers {
        int Id PK "IDENTITY"
        nvarchar_254 Email UK "Correo"
        nvarchar_80 Name "Nombre"
        varchar_256 PasswordHash "Hash de contraseña"
        bit IsActive "1 por defecto"
        bit MustChangePassword "1 por defecto en SQL"
        int FailedAttempts "0 por defecto"
        datetime2_0 LockedUntil "NULL permitido"
        datetime2_0 CreatedAt "Fecha UTC por defecto"
    }
    AuthSessions {
        char_64 TokenHash PK "Hash del token de sesión"
        int UserId FK "ON DELETE CASCADE"
        datetime2_0 ExpiresAt "Vencimiento"
        datetime2_0 CreatedAt "Fecha UTC por defecto"
    }
    AuthLoginThrottle {
        char_64 KeyHash PK "Clave de limitación de intentos"
        int Attempts "Mayor que cero"
        datetime2_0 WindowStart "Inicio de la ventana"
    }
    SchemaMigrations {
        int Version PK "Versión aplicada"
        datetime2 AppliedAt "Fecha UTC por defecto"
    }
```

## Cómo leerlo

- **PK**: clave primaria. **FK**: clave foránea. **UK**: valor único.
- **1**: exactamente uno. **0..1**: ninguno o uno. **0..N**: ninguno o varios.
- Cada envío pertenece a un cliente, una ruta, una mercancía, un chofer y un camión. Cada uno de estos puede participar en cero o muchos envíos.
- `Drivers.TruckId` permite `NULL` y tiene un índice único filtrado: un chofer puede no tener camión, y un camión puede no tener chofer; cuando existe asignación, es uno a uno.
- Cada sesión pertenece a un usuario. Un usuario puede tener varias sesiones; eliminarlo elimina sus sesiones por `ON DELETE CASCADE`.
- `AuthLoginThrottle` y `SchemaMigrations` son tablas técnicas sin claves foráneas. No se relacionan con `AuthUsers` ni con los envíos en el esquema actual.
- Los campos son obligatorios salvo `Drivers.TruckId`, `Shipments.StartedAt`, `Shipments.DeliveredAt` y `AuthUsers.LockedUntil`.

## Restricciones e índices relevantes

| Tabla               | Regla implementada en SQL Server                                                                                                                            |
| ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Trucks`            | `Unit` único; `Capacity` mayor que 0 y menor o igual a 50 000.                                                                                              |
| `Drivers`           | `License` única; `TruckId` único cuando no es `NULL` (`UX_Drivers_Truck`).                                                                                  |
| `Routes`            | Combinación `(Origin, Destination)` única; origen distinto del destino; distancia entre 1 y 10 000; duración entre 1 y 10 080.                              |
| `Goods`             | `Name` único; `CargoType` restringido a carga general, carga pesada, carga frágil o cadena de frío.                                                         |
| `Clients`           | `Name` único.                                                                                                                                               |
| `Shipments`         | Peso mayor que 0; llegada posterior a salida; estado restringido a `Programado`, `En tránsito` o `Entregado`. Índices de planificación por chofer y camión. |
| `AuthUsers`         | `Email` único; `FailedAttempts` mayor o igual a 0.                                                                                                          |
| `AuthSessions`      | Índice por `(UserId, ExpiresAt)` para consultar las sesiones de un usuario.                                                                                 |
| `AuthLoginThrottle` | `Attempts` mayor que 0.                                                                                                                                     |

Los tipos como `nvarchar_80` y `decimal_12_2` en Mermaid representan `nvarchar(80)` y `decimal(12,2)`; el SVG utiliza la notación SQL original. El código visible de envío `NX-…` se deriva de `Shipments.Id` y no es una columna adicional.

La asociación entre usuario y operaciones logísticas no tiene una FK de autor o propietario en este esquema. Las validaciones adicionales de disponibilidad, capacidad y cambios de estado pertenecen a la lógica de la aplicación y no añaden relaciones al diagrama.

Fuentes: [migración logística](database/migrations/001_initial.sql) y [migración de autenticación](database/migrations/002_auth.sql).
