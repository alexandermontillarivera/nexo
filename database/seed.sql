SET
  QUOTED_IDENTIFIER ON;

SET
  ANSI_NULLS ON;

SET
  ANSI_PADDING ON;

SET
  ANSI_WARNINGS ON;

SET
  ARITHABORT ON;

SET
  CONCAT_NULL_YIELDS_NULL ON;

SET
  NUMERIC_ROUNDABORT OFF;

SET
  XACT_ABORT ON;

IF EXISTS (
  SELECT
    1
  FROM
    dbo.Trucks
)
OR EXISTS (
  SELECT
    1
  FROM
    dbo.Drivers
)
OR EXISTS (
  SELECT
    1
  FROM
    dbo.Routes
)
OR EXISTS (
  SELECT
    1
  FROM
    dbo.Goods
)
OR EXISTS (
  SELECT
    1
  FROM
    dbo.Shipments
) THROW 51000,
'Seed only runs on an empty application database.',
1;

INSERT dbo.Trucks (Unit, Model, Capacity)
VALUES
  (N'NX-001', N'Freightliner Cascadia', 20000),
  (N'NX-002', N'Volvo FH', 12000),
  (N'NX-003', N'International LT', 20000),
  (N'NX-004', N'Freightliner Cascadia', 12000),
  (N'NX-005', N'Volvo FH', 20000),
  (N'NX-006', N'International LT', 12000),
  (N'NX-007', N'Freightliner Cascadia', 20000),
  (N'NX-008', N'Volvo FH', 12000);

INSERT dbo.Drivers (Name, License, TruckId)
SELECT
  v.Name,
  v.License,
  t.Id
FROM
  (
    VALUES
      (N'Carlos Rodríguez', N'LIC-001', N'NX-001'),
      (N'José Hernández', N'LIC-002', N'NX-002'),
      (N'Pedro Ramírez', N'LIC-003', N'NX-003'),
      (N'Luis Méndez', N'LIC-004', N'NX-004'),
      (N'María Santos', N'LIC-005', N'NX-005')
  ) v (Name, License, Unit)
  JOIN dbo.Trucks t ON t.Unit = v.Unit;

INSERT dbo.Routes (Origin, Destination, Distance, Duration)
VALUES
  (N'Santo Domingo', N'Santiago', 155, 150),
  (N'Santo Domingo', N'Punta Cana', 196, 180),
  (N'Santiago', N'La Vega', 37, 45),
  (N'La Vega', N'Santo Domingo', 127, 120);

INSERT dbo.Goods (Name, CargoType, Handling)
VALUES
  (
    N'Productos de consumo',
    N'Carga general',
    N'Estándar'
  ),
  (
    N'Materiales de construcción',
    N'Carga pesada',
    N'Equipo de descarga'
  ),
  (
    N'Equipos electrónicos',
    N'Carga frágil',
    N'Manipular con cuidado'
  ),
  (
    N'Alimentos refrigerados',
    N'Cadena de frío',
    N'Temperatura controlada'
  );

INSERT dbo.Clients (Name)
VALUES
  (N'Grupo Ramos'),
  (N'Distribuidora Corripio'),
  (N'Cementos Cibao'),
  (N'Mercados Nacional'),
  (N'Grupo SID'),
  (N'Ferretería Ochoa');

INSERT dbo.Shipments (
  ClientId,
  RouteId,
  GoodsId,
  DriverId,
  TruckId,
  Weight,
  Departure,
  Arrival,
  Status,
  StartedAt,
  DeliveredAt
)
SELECT
  c.Id,
  r.Id,
  g.Id,
  d.Id,
  d.TruckId,
  v.Weight,
  DATEADD (hour, v.OffsetHours, SYSUTCDATETIME ()),
  DATEADD (hour, v.OffsetHours + 4, SYSUTCDATETIME ()),
  v.Status,
  CASE
    WHEN v.Status <> N'Programado' THEN DATEADD (hour, v.OffsetHours, SYSUTCDATETIME ())
  END,
  CASE
    WHEN v.Status = N'Entregado' THEN DATEADD (hour, v.OffsetHours + 4, SYSUTCDATETIME ())
  END
FROM
  (
    VALUES
      (
        N'Grupo Ramos',
        N'Santo Domingo',
        N'Santiago',
        N'Productos de consumo',
        N'LIC-001',
        4200,
        -1,
        N'En tránsito'
      ),
      (
        N'Distribuidora Corripio',
        N'Santo Domingo',
        N'Punta Cana',
        N'Equipos electrónicos',
        N'LIC-002',
        1800,
        -1,
        N'En tránsito'
      ),
      (
        N'Cementos Cibao',
        N'Santiago',
        N'La Vega',
        N'Materiales de construcción',
        N'LIC-003',
        8500,
        24,
        N'Programado'
      ),
      (
        N'Mercados Nacional',
        N'La Vega',
        N'Santo Domingo',
        N'Alimentos refrigerados',
        N'LIC-004',
        3200,
        26,
        N'Programado'
      ),
      (
        N'Grupo SID',
        N'Santo Domingo',
        N'Santiago',
        N'Productos de consumo',
        N'LIC-005',
        2700,
        -12,
        N'Entregado'
      ),
      (
        N'Ferretería Ochoa',
        N'Santo Domingo',
        N'Santiago',
        N'Materiales de construcción',
        N'LIC-001',
        6200,
        -12,
        N'Entregado'
      )
  ) v (
    Client,
    Origin,
    Destination,
    Goods,
    License,
    Weight,
    OffsetHours,
    Status
  )
  JOIN dbo.Clients c ON c.Name = v.Client
  JOIN dbo.Routes r ON r.Origin = v.Origin
  AND r.Destination = v.Destination
  JOIN dbo.Goods g ON g.Name = v.Goods
  JOIN dbo.Drivers d ON d.License = v.License;