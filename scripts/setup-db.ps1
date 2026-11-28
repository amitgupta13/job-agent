# Creates the database named in .env (if missing) and enables pgvector.
param([string]$PgBin = 'C:\Program Files\PostgreSQL\19\bin')
$ErrorActionPreference = 'Stop'
$cfg = @{}
foreach ($line in Get-Content (Join-Path $PSScriptRoot '..\.env')) {
    if ($line -match '^\s*([A-Z_]+)\s*=(.*)$') { $cfg[$Matches[1]] = $Matches[2].Trim().Trim('"') }
}
if (-not $cfg['DB_PASSWORD']) { 'DB_PASSWORD is empty in .env'; exit 1 }
$name = $cfg['DB_NAME']
if ($name -notmatch '^[a-z_][a-z0-9_]*$') { 'Invalid DB_NAME'; exit 1 }

$env:PGPASSWORD = $cfg['DB_PASSWORD']
$psql = Join-Path $PgBin 'psql.exe'
$base = @('-h', $cfg['DB_HOST'], '-p', $cfg['DB_PORT'], '-U', $cfg['DB_USER'], '-w', '-X', '-v', 'ON_ERROR_STOP=1', '-t', '-A')

$exists = & $psql @base -d postgres -c "SELECT 1 FROM pg_database WHERE datname = '$name'"
if ($LASTEXITCODE -ne 0) { 'Connection failed'; exit 1 }
if ($exists -ne '1') { & $psql @base -d postgres -c "CREATE DATABASE $name" }
& $psql @base -d $name -c "CREATE EXTENSION IF NOT EXISTS vector"
& $psql @base -d $name -c "SELECT 'pgvector ' || extversion FROM pg_extension WHERE extname = 'vector'"
exit $LASTEXITCODE
