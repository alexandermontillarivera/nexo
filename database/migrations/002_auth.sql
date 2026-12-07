SET
  XACT_ABORT ON;

SET
  QUOTED_IDENTIFIER ON;

SET
  ANSI_NULLS ON;

IF OBJECT_ID (N'dbo.AuthUsers', N'U') IS NULL
CREATE TABLE
  dbo.AuthUsers (
    Id int IDENTITY PRIMARY KEY,
    Email nvarchar (254) NOT NULL UNIQUE,
    Name nvarchar (80) NOT NULL,
    PasswordHash varchar(256) NOT NULL,
    IsActive bit NOT NULL DEFAULT 1,
    MustChangePassword bit NOT NULL DEFAULT 1,
    FailedAttempts int NOT NULL DEFAULT 0 CHECK (FailedAttempts >= 0),
    LockedUntil datetime2 (0) NULL,
    CreatedAt datetime2 (0) NOT NULL DEFAULT SYSUTCDATETIME ()
  );

IF OBJECT_ID (N'dbo.AuthSessions', N'U') IS NULL BEGIN
CREATE TABLE
  dbo.AuthSessions (
    TokenHash char(64) NOT NULL PRIMARY KEY,
    UserId int NOT NULL REFERENCES dbo.AuthUsers (Id) ON DELETE CASCADE,
    ExpiresAt datetime2 (0) NOT NULL,
    CreatedAt datetime2 (0) NOT NULL DEFAULT SYSUTCDATETIME ()
  );

CREATE INDEX IX_AuthSessions_User ON dbo.AuthSessions (UserId, ExpiresAt);

END;

IF OBJECT_ID (N'dbo.AuthLoginThrottle', N'U') IS NULL
CREATE TABLE
  dbo.AuthLoginThrottle (
    KeyHash char(64) NOT NULL PRIMARY KEY,
    Attempts int NOT NULL CHECK (Attempts > 0),
    WindowStart datetime2 (0) NOT NULL
  );

IF NOT EXISTS (
  SELECT
    1
  FROM
    dbo.SchemaMigrations
  WHERE
    Version = 2
) INSERT dbo.SchemaMigrations (Version)
VALUES
  (2);