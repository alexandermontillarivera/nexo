param(
 [ValidatePattern('^[A-Za-z0-9_.-]+$')][string]$Server='localhost',
 [ValidateRange(1,65535)][int]$Port=1433,
 [ValidatePattern('^[A-Za-z][A-Za-z0-9_]{0,127}$')][string]$Database='NexoLogistica',
 [ValidatePattern('^[A-Za-z][A-Za-z0-9_]{0,100}$')][string]$AppUser='nexo_app',
 [switch]$WithSampleData
)
$ErrorActionPreference='Stop'
$projectRoot=Split-Path -Parent $PSScriptRoot
$envFile=Join-Path $projectRoot '.env'
if(Test-Path -LiteralPath $envFile){throw 'Ya existe .env. No se sobrescribirá; usa los comandos db:migrate con tus credenciales.'}
Get-Command sqlcmd -ErrorAction Stop | Out-Null
$bytes=New-Object byte[] 30
$randomGenerator=[System.Security.Cryptography.RandomNumberGenerator]::Create()
$randomGenerator.GetBytes($bytes)
$randomGenerator.Dispose()
$appPassword=[Convert]::ToBase64String($bytes).Replace('+','a').Replace('/','b').TrimEnd('=')+'!aA9'
$tempRoot=Join-Path $projectRoot '.tmp'
New-Item -ItemType Directory -Force -Path $tempRoot | Out-Null
$sqlFile=Join-Path $tempRoot ('setup-'+[Guid]::NewGuid().ToString('N')+'.sql')
$loginSql="SET NOCOUNT ON; IF SUSER_ID(N'$AppUser') IS NOT NULL THROW 51000,'The application login already exists. Use its existing credentials.',1; CREATE LOGIN [$AppUser] WITH PASSWORD=N'$appPassword',CHECK_POLICY=ON; IF DB_ID(N'$Database') IS NULL CREATE DATABASE [$Database];"
try {
 [IO.File]::WriteAllText($sqlFile,$loginSql,[Text.UTF8Encoding]::new($false))
 & sqlcmd -S $Server -E -b -i $sqlFile
 if($LASTEXITCODE -ne 0){throw 'No se pudo crear el usuario o la base de datos.'}
 $tcpServer=if($Server -eq 'localhost'){'127.0.0.1'}else{$Server}
 $content="DB_SERVER=$tcpServer`nDB_PORT=$Port`nDB_NAME=$Database`nDB_USER=$AppUser`nDB_PASSWORD=$appPassword`nDB_ENCRYPT=true`nDB_TRUST_SERVER_CERTIFICATE=true`nDB_CONNECTION_TIMEOUT_MS=10000`nDB_REQUEST_TIMEOUT_MS=15000`nHOST=127.0.0.1`nPORT=4321`n"
 [IO.File]::WriteAllText($envFile,$content,[Text.UTF8Encoding]::new($false))
 Get-ChildItem -LiteralPath (Join-Path $projectRoot 'database/migrations') -Filter '*.sql' | Sort-Object Name | ForEach-Object {
 & sqlcmd -S $Server -E -b -I -d $Database -f 65001 -i $_.FullName
 if($LASTEXITCODE -ne 0){throw 'Falló la migración. La configuración permanece en .env.'}
 }
 if($WithSampleData){
 & sqlcmd -S $Server -E -b -d $Database -f 65001 -i (Join-Path $projectRoot 'database/seed.sql')
 if($LASTEXITCODE -ne 0){throw 'No se pudo cargar la muestra. No se borran datos existentes.'}
 }
 & sqlcmd -S $Server -E -b -d $Database -Q "IF USER_ID(N'$AppUser') IS NULL CREATE USER [$AppUser] FOR LOGIN [$AppUser]; ALTER ROLE db_datareader ADD MEMBER [$AppUser]; ALTER ROLE db_datawriter ADD MEMBER [$AppUser];"
 if($LASTEXITCODE -ne 0){throw 'No se pudieron asignar los permisos de la aplicación.'}
 Write-Output 'SQL Server preparado. La contraseña está guardada en .env y no se muestra en consola.'
} finally {
 if(Test-Path -LiteralPath $sqlFile){Remove-Item -LiteralPath $sqlFile}
}
