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

IF OBJECT_ID (N'dbo.SchemaMigrations', N'U') IS NULL
CREATE TABLE
  dbo.SchemaMigrations (
    Version int NOT NULL PRIMARY KEY,
    AppliedAt datetime2 NOT NULL DEFAULT SYSUTCDATETIME ()
  );

IF OBJECT_ID (N'dbo.Trucks', N'U') IS NULL
CREATE TABLE
  dbo.Trucks (
    Id int IDENTITY PRIMARY KEY,
    Unit nvarchar (20) NOT NULL UNIQUE,
    Model nvarchar (60) NOT NULL,
    Capacity decimal(12, 2) NOT NULL CHECK (
      Capacity > 0
      AND Capacity <= 50000
    )
  );

IF OBJECT_ID (N'dbo.Drivers', N'U') IS NULL BEGIN
CREATE TABLE
  dbo.Drivers (
    Id int IDENTITY PRIMARY KEY,
    Name nvarchar (80) NOT NULL,
    License nvarchar (40) NOT NULL UNIQUE,
    TruckId int NULL REFERENCES dbo.Trucks (Id)
  );

END;

IF NOT EXISTS (
  SELECT
    1
  FROM
    sys.indexes
  WHERE
    object_id = OBJECT_ID (N'dbo.Drivers')
    AND name = N'UX_Drivers_Truck'
) CREATE UNIQUE INDEX UX_Drivers_Truck ON dbo.Drivers (TruckId)
WHERE
  TruckId IS NOT NULL;

IF OBJECT_ID (N'dbo.Routes', N'U') IS NULL
CREATE TABLE
  dbo.Routes (
    Id int IDENTITY PRIMARY KEY,
    Origin nvarchar (60) NOT NULL,
    Destination nvarchar (60) NOT NULL,
    Distance int NOT NULL CHECK (
      Distance > 0
      AND Distance <= 10000
    ),
    Duration int NOT NULL CHECK (
      Duration > 0
      AND Duration <= 10080
    ),
    CONSTRAINT UQ_Routes_Pair UNIQUE (Origin, Destination),
    CONSTRAINT CK_Routes_Pair CHECK (Origin <> Destination)
  );

IF OBJECT_ID (N'dbo.Goods', N'U') IS NULL
CREATE TABLE
  dbo.Goods (
    Id int IDENTITY PRIMARY KEY,
    Name nvarchar (80) NOT NULL UNIQUE,
    CargoType nvarchar (30) NOT NULL CHECK (
      CargoType IN (
        N'Carga general',
        N'Carga pesada',
        N'Carga frágil',
        N'Cadena de frío'
      )
    ),
    Handling nvarchar (100) NOT NULL
  );

IF OBJECT_ID (N'dbo.Clients', N'U') IS NULL
CREATE TABLE
  dbo.Clients (
    Id int IDENTITY PRIMARY KEY,
    Name nvarchar (70) NOT NULL UNIQUE
  );

IF OBJECT_ID (N'dbo.Shipments', N'U') IS NULL BEGIN
CREATE TABLE
  dbo.Shipments (
    Id int IDENTITY (1001, 1) PRIMARY KEY,
    ClientId int NOT NULL REFERENCES dbo.Clients (Id),
    RouteId int NOT NULL REFERENCES dbo.Routes (Id),
    GoodsId int NOT NULL REFERENCES dbo.Goods (Id),
    DriverId int NOT NULL REFERENCES dbo.Drivers (Id),
    TruckId int NOT NULL REFERENCES dbo.Trucks (Id),
    Weight decimal(12, 2) NOT NULL CHECK (Weight > 0),
    Departure datetime2 (0) NOT NULL,
    Arrival datetime2 (0) NOT NULL,
    Status nvarchar (20) NOT NULL DEFAULT N'Programado' CHECK (
      Status IN (N'Programado', N'En tránsito', N'Entregado')
    ),
    StartedAt datetime2 (0) NULL,
    DeliveredAt datetime2 (0) NULL,
    CreatedAt datetime2 (0) NOT NULL DEFAULT SYSUTCDATETIME (),
    CONSTRAINT CK_Shipments_Time CHECK (Arrival > Departure)
  );

CREATE INDEX IX_Shipments_DriverSchedule ON dbo.Shipments (DriverId, Status, Departure, Arrival) INCLUDE (TruckId);

CREATE INDEX IX_Shipments_TruckSchedule ON dbo.Shipments (TruckId, Status, Departure, Arrival);

END;

IF NOT EXISTS (
  SELECT
    1
  FROM
    dbo.SchemaMigrations
  WHERE
    Version = 1
) INSERT dbo.SchemaMigrations (Version)
VALUES
  (1);