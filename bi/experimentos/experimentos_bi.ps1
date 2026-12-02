<#
.SYNOPSIS
    Ejecuta los experimentos EXP-02, EXP-03 y EXP-05 de la solución BI (Tunki Lodge).

.DESCRIPTION
    Trabaja sobre una base TEMPORAL (hotel_dw_prueba) y una carpeta temporal de
    archivos (C:\txt\tunki_prueba), para no modificar el datamart hotel_dw ni
    C:\txt\tunki. Lee la base operativa alquiler solo para consultar.

    - EXP-02 (rendimiento): ejecuta el ETL con lotes de 500, 1 500, 3 000, 5 000,
      8 000, 9 036 y 15 000 estadías, N repeticiones por lote, y registra la
      duración, el CPU, el paso 6 (calidad) y el paso 8 (hechos) desde etl_log.
    - EXP-03 (calidad y control de errores): ejecuta el ETL con los datos limpios,
      con 8 estadías y 2 consumos defectuosos agregados, y sin consumos.txt.
    - EXP-05 (consulta de las reglas): compara el paso 6 escrito con NOT EXISTS
      (versión del ETL) y con NOT IN, con 9 036 y 15 000 estadías.

    Los resultados se guardan en bi\experimentos\resultados\ (CSV y TXT).

.PARAMETER Experimento
    EXP02, EXP03, EXP05 o TODOS (por defecto).

.PARAMETER Repeticiones
    Repeticiones medidas por escenario (por defecto 3). Antes de medir se hace
    una corrida de calentamiento que no se registra.

.EXAMPLE
    powershell -ExecutionPolicy Bypass -File bi\experimentos\experimentos_bi.ps1 -Experimento EXP02

.NOTES
    Requisitos: SQL Server con la base alquiler creada (bd\respaldo_bd_actual.sql),
    sqlcmd en el PATH y autenticación de Windows. No requiere contraseñas.
#>
param(
    [ValidateSet('EXP02', 'EXP03', 'EXP05', 'TODOS')]
    [string]$Experimento = 'TODOS',
    [int]$Repeticiones = 3,
    [string]$Servidor = 'localhost',
    [switch]$ConservarBase
)

$ErrorActionPreference = 'Stop'
$bi            = Split-Path -Parent $PSScriptRoot
$fuentes       = Join-Path $bi 'fuentes'
$resultados    = Join-Path $PSScriptRoot 'resultados'
$carpetaPrueba = 'C:\txt\tunki_prueba'
$trabajo       = Join-Path $env:TEMP 'tunki_experimentos_bi'
$base          = 'hotel_dw_prueba'
$ansi          = [Text.Encoding]::GetEncoding(1252)
$utf8          = New-Object Text.UTF8Encoding $false
New-Item -ItemType Directory -Force $resultados, $carpetaPrueba, $trabajo | Out-Null

# ---------------------------------------------------------------- utilidades
function Invoke-Consulta([string]$Consulta) {
    $salida = & sqlcmd -S $Servidor -E -C -b -h -1 -W -s '|' -Q "SET NOCOUNT ON; $Consulta"
    if ($LASTEXITCODE -ne 0) { throw "Error de sqlcmd: $($salida -join ' ')" }
    return @($salida | Where-Object { $_ -and $_.Trim() })
}

function Invoke-Script([string]$Archivo, [string]$Log) {
    # Sin -b: los errores controlados por TRY/CATCH del ETL no deben detener la prueba.
    & sqlcmd -S $Servidor -E -C -f 1252 -i $Archivo -o $Log
    if ($LASTEXITCODE -ne 0) { throw "Falló la ejecución de $Archivo (ver $Log)" }
}

function Read-Ansi([string]$Ruta) { $ansi.GetString([IO.File]::ReadAllBytes($Ruta)) }
function Write-Ansi([string]$Ruta, [string]$Texto) { [IO.File]::WriteAllText($Ruta, $Texto, $ansi) }

# Escribe los archivos del ETL en la carpeta de prueba (UTF-8 sin BOM, fin de línea CRLF).
function Set-Fuentes([string[]]$Estadias, [string[]]$Consumos) {
    [IO.File]::WriteAllText((Join-Path $carpetaPrueba 'estadias.txt'), (($Estadias -join "`r`n") + "`r`n"), $utf8)
    $rutaConsumos = Join-Path $carpetaPrueba 'consumos.txt'
    if ($null -eq $Consumos) { Remove-Item $rutaConsumos -ErrorAction SilentlyContinue }
    else { [IO.File]::WriteAllText($rutaConsumos, (($Consumos -join "`r`n") + "`r`n"), $utf8) }
    Copy-Item (Join-Path $fuentes 'habitaciones.txt') $carpetaPrueba -Force
}

# Estadías del lote: las primeras N; si N supera las reales, se agregan copias con id + 100000.
function Get-Lote([int]$Tamano) {
    $todas = [IO.File]::ReadAllLines((Join-Path $fuentes 'estadias.txt'), $utf8) | Where-Object { $_ }
    $cabecera = $todas[0]; $datos = $todas[1..($todas.Count - 1)]
    if ($Tamano -le $datos.Count) { return , (@($cabecera) + $datos[0..($Tamano - 1)]) }
    $extra = $datos[0..($Tamano - $datos.Count - 1)] | ForEach-Object {
        $c = $_.Split('|'); $c[0] = [string]([int]$c[0] + 100000); $c -join '|'
    }
    return , (@($cabecera) + $datos + $extra)
}

# Prepara los scripts: crear_datamart y ETL apuntando a la base y carpeta de prueba,
# y la variante del ETL con NOT IN en las reglas R08 y R09 (EXP-05).
function Initialize-Scripts {
    $crear = (Read-Ansi (Join-Path $bi 'crear_datamart.sql')) -replace '\bhotel_dw\b', $base
    $etl = (Read-Ansi (Join-Path $bi 'ETL_CARGA.sql')) -replace '\bhotel_dw\b', $base
    $etl = $etl.Replace('C:\txt\tunki\', "$carpetaPrueba\")
    $reemplazos = [ordered]@{
        'NOT EXISTS (SELECT * FROM dim_cliente D WHERE D.id_cliente = stg_estadia.cliente_id)' = 'stg_estadia.cliente_id NOT IN (SELECT D.id_cliente FROM dim_cliente D)'
        'NOT EXISTS (SELECT * FROM stg_habitacion H WHERE H.id = stg_estadia.habitacion_id)'  = 'stg_estadia.habitacion_id NOT IN (SELECT H.id FROM stg_habitacion H)'
        'NOT EXISTS (SELECT * FROM dim_usuario U WHERE U.id_usuario = stg_estadia.usuario_id)' = 'stg_estadia.usuario_id NOT IN (SELECT U.id_usuario FROM dim_usuario U)'
        'NOT EXISTS (SELECT * FROM stg_estadia E WHERE E.id = stg_consumo.registro_id)'        = 'stg_consumo.registro_id NOT IN (SELECT E.id FROM stg_estadia E)'
    }
    $notIn = $etl; $total = 0
    foreach ($k in $reemplazos.Keys) {
        $total += ([regex]::Matches($notIn, [regex]::Escape($k))).Count
        $notIn = $notIn.Replace($k, $reemplazos[$k])
    }
    if ($total -ne 8) { throw "Se esperaban 8 condiciones NOT EXISTS en R08 y R09 y se encontraron $total" }
    $script:sqlCrear = Join-Path $trabajo 'crear_datamart_prueba.sql'
    $script:sqlEtl   = Join-Path $trabajo 'etl_prueba.sql'
    $script:sqlNotIn = Join-Path $trabajo 'etl_prueba_not_in.sql'
    Write-Ansi $sqlCrear $crear; Write-Ansi $sqlEtl $etl; Write-Ansi $sqlNotIn $notIn
}

function New-BasePrueba {
    Write-Host "Creando la base temporal $base..."
    Invoke-Script $sqlCrear (Join-Path $trabajo 'crear.log')
}

# Ejecuta el ETL y devuelve las métricas de la última ejecución registradas en etl_log.
function Invoke-Etl([string]$Script) {
    Invoke-Script $Script (Join-Path $trabajo 'etl.log')
    $f = @(Invoke-Consulta @"
SELECT SUM(duracion_ms), SUM(cpu_ms),
       MAX(CASE WHEN paso LIKE 'PASO 6%' THEN duracion_ms END),
       MAX(CASE WHEN paso LIKE 'PASO 8%' THEN duracion_ms END),
       SUM(CASE WHEN estado = 'ERROR' THEN 1 ELSE 0 END),
       (SELECT COUNT(*) FROM $base.dbo.fact_estadia),
       MAX(ejecucion)
FROM $base.dbo.etl_log
WHERE ejecucion = (SELECT MAX(ejecucion) FROM $base.dbo.etl_log)
"@)[0].Split('|')
    [pscustomobject]@{ duracion_ms = [int]$f[0]; cpu_ms = [int]$f[1]; paso6_ms = [int]$f[2]; paso8_ms = [int]$f[3]
                       pasos_error = [int]$f[4]; hechos = [int]$f[5]; ejecucion = [int]$f[6] }
}

function Get-Calidad([int]$Ejecucion) {
    Invoke-Consulta "SELECT regla, registros_afectados, accion FROM $base.dbo.etl_calidad WHERE ejecucion = $Ejecucion ORDER BY regla" |
        ForEach-Object { $c = $_.Split('|'); [pscustomobject]@{ regla = $c[0]; registros = [int]$c[1]; accion = $c[2] } }
}

function Format-Seg([double]$ms) { '{0:N2} s' -f ($ms / 1000) }

$consumosOriginales = [IO.File]::ReadAllLines((Join-Path $fuentes 'consumos.txt'), $utf8) | Where-Object { $_ }
$fecha = Get-Date -Format 'yyyy-MM-dd HH:mm'
Initialize-Scripts

# ---------------------------------------------------------------- EXP-02
function Start-Exp02 {
    Write-Host "`n=== EXP-02: rendimiento del ETL por volumen ($Repeticiones repeticiones) ==="
    New-BasePrueba
    $filas = @()
    foreach ($lote in 500, 1500, 3000, 5000, 8000, 9036, 15000) {
        Set-Fuentes (Get-Lote $lote) $consumosOriginales
        $null = Invoke-Etl $sqlEtl                                  # calentamiento (no se registra)
        for ($r = 1; $r -le $Repeticiones; $r++) {
            $m = Invoke-Etl $sqlEtl
            $filas += [pscustomobject]@{ lote = $lote; repeticion = $r; duracion_ms = $m.duracion_ms; cpu_ms = $m.cpu_ms
                                         paso6_ms = $m.paso6_ms; paso8_ms = $m.paso8_ms; pasos_error = $m.pasos_error; hechos = $m.hechos }
            Write-Host ("  lote {0,6}  rep {1}: {2}  (calidad {3}, hechos {4})" -f $lote, $r, (Format-Seg $m.duracion_ms), (Format-Seg $m.paso6_ms), (Format-Seg $m.paso8_ms))
        }
    }
    $filas | Export-Csv (Join-Path $resultados 'exp02_rendimiento.csv') -NoTypeInformation -Encoding UTF8
    $resumen = $filas | Group-Object lote | ForEach-Object {
        $g = $_.Group; $d = $g | Measure-Object duracion_ms -Average -Minimum -Maximum
        [pscustomobject]@{
            Lote = [int]$_.Name
            'Duración media' = Format-Seg $d.Average
            'Rango' = '{0}–{1}' -f (Format-Seg $d.Minimum), (Format-Seg $d.Maximum)
            'CPU media' = Format-Seg ($g | Measure-Object cpu_ms -Average).Average
            'Paso 6 (calidad)' = Format-Seg ($g | Measure-Object paso6_ms -Average).Average
            'Paso 8 (hechos)' = Format-Seg ($g | Measure-Object paso8_ms -Average).Average
            'Filas/s' = [int]([int]$_.Name / ($d.Average / 1000))
            'Pasos en ERROR' = ($g | Measure-Object pasos_error -Sum).Sum
        }
    }
    $texto = "EXP-02 - Rendimiento del ETL por volumen ($fecha, $Repeticiones repeticiones por lote, con calentamiento)`r`n" + ($resumen | Format-Table -AutoSize | Out-String)
    Write-Ansi (Join-Path $resultados 'exp02_resumen.txt') $texto
    Write-Host $texto
}

# ---------------------------------------------------------------- EXP-03
function Start-Exp03 {
    Write-Host "`n=== EXP-03: calidad de datos y control de errores ==="
    New-BasePrueba
    $estadias = [IO.File]::ReadAllLines((Join-Path $fuentes 'estadias.txt'), $utf8) | Where-Object { $_ }
    # 8 estadías defectuosas (una por regla) y 2 consumos defectuosos
    $defectosEstadias = @(
        $estadias[1]                                                             # R01: copia exacta de la estadía 1
        '2|2024-01-01 13:00:00|CANCELADA|369|31|13|4|3|1040.00|.00|EFECTIVO'     # R01B: id 2 repetido con otro estado (se descartan ambas)
        '99001|2026-05-10 14:00:00|PERDIDA|164|21|13|2|2|360.00|0.00|EFECTIVO'   # R03: estado no válido
        '99002|2026-05-10 14:00:00|FINALIZADA|164|21|13|0|2|360.00|360.00|EFECTIVO' # R04: 0 noches
        '99003|2026-05-10 14:00:00|FINALIZADA|164|21|13|2|2|-360.00|360.00|EFECTIVO' # R05: tarifa negativa
        '99004|2026-05-10 14:00:00|FINALIZADA|164|21|13|2|2|360.00||EFECTIVO'     # R06: monto pagado vacío (se corrige a 0)
        '99005|2026-05-10 14:00:00|FINALIZADA|164|21|13|2|2|360.00|360.00|'       # R07: método de pago vacío (NO_REGISTRADO)
        '99006|2026-05-10 14:00:00|FINALIZADA|999999|21|13|2|2|360.00|360.00|EFECTIVO' # R08: cliente inexistente
    )
    $defectosConsumos = @(
        '99901|999999|Minibar|20.00|2026-05-11 10:00:00'                         # R09: consumo sin estadía
        '99902|1|Minibar|0.00|2026-05-11 10:00:00'                               # R10: monto no positivo
    )
    $informe = @("EXP-03 - Calidad de datos y control de errores ($fecha)", '')
    $escenarios = [ordered]@{
        '1. Datos limpios'                 = @{ e = $estadias; c = $consumosOriginales }
        '2. Con 8 estadías y 2 consumos defectuosos' = @{ e = ($estadias + $defectosEstadias); c = ($consumosOriginales + $defectosConsumos) }
        '3. Sin consumos.txt'              = @{ e = $estadias; c = $null }
    }
    foreach ($nombre in $escenarios.Keys) {
        Set-Fuentes $escenarios[$nombre].e $escenarios[$nombre].c
        $m = Invoke-Etl $sqlEtl
        $cal = @(Get-Calidad $m.ejecucion | Where-Object { $_.registros -gt 0 })
        $total = ($cal | Measure-Object registros -Sum).Sum; if (-not $total) { $total = 0 }
        $informe += "$nombre"
        $informe += "  Reglas que actuaron : $(if ($cal) { ($cal | ForEach-Object { "$($_.regla) ($($_.registros))" }) -join ', ' } else { 'ninguna' })"
        $informe += "  Registros afectados : $total"
        $informe += "  Hechos cargados     : $($m.hechos)"
        $pasos = Invoke-Consulta "SELECT paso, estado, CASE WHEN mensaje IS NULL THEN '' ELSE LEFT(mensaje, 120) END FROM $base.dbo.etl_log WHERE ejecucion = $($m.ejecucion) ORDER BY id"
        $informe += '  Pasos               : ' + (($pasos | ForEach-Object { $c = $_.Split('|'); "$($c[0].Split(':')[0]) $($c[1])" }) -join '; ')
        $errores = $pasos | Where-Object { $_.Split('|')[1] -eq 'ERROR' }
        foreach ($e in $errores) { $informe += "  Mensaje del motor   : $($e.Split('|')[2])" }
        $informe += ''
    }
    $texto = $informe -join "`r`n"
    Write-Ansi (Join-Path $resultados 'exp03_calidad.txt') $texto
    Write-Host $texto
}

# ---------------------------------------------------------------- EXP-05
function Start-Exp05 {
    Write-Host "`n=== EXP-05: reglas de calidad con NOT EXISTS frente a NOT IN ($Repeticiones repeticiones) ==="
    New-BasePrueba
    $filas = @()
    foreach ($lote in 9036, 15000) {
        Set-Fuentes (Get-Lote $lote) $consumosOriginales
        foreach ($variante in @(@{ n = 'NOT EXISTS'; s = $sqlEtl }, @{ n = 'NOT IN'; s = $sqlNotIn })) {
            $null = Invoke-Etl $variante.s                         # calentamiento (no se registra)
            for ($r = 1; $r -le $Repeticiones; $r++) {
                $m = Invoke-Etl $variante.s
                $cal = @(Get-Calidad $m.ejecucion)
                $filas += [pscustomobject]@{ lote = $lote; variante = $variante.n; repeticion = $r; paso6_ms = $m.paso6_ms
                                             duracion_ms = $m.duracion_ms; cpu_ms = $m.cpu_ms
                                             r08 = ($cal | Where-Object regla -eq 'R08').registros
                                             r09 = ($cal | Where-Object regla -eq 'R09').registros; hechos = $m.hechos }
                Write-Host ("  lote {0,6}  {1,-10} rep {2}: paso 6 = {3}  (ETL {4})" -f $lote, $variante.n, $r, (Format-Seg $m.paso6_ms), (Format-Seg $m.duracion_ms))
            }
        }
    }
    $filas | Export-Csv (Join-Path $resultados 'exp05_not_in_vs_not_exists.csv') -NoTypeInformation -Encoding UTF8
    $resumen = $filas | Group-Object lote, variante | ForEach-Object {
        $g = $_.Group; $p = $g | Measure-Object paso6_ms -Average -Minimum -Maximum
        $media = $p.Average; $desv = [math]::Sqrt((($g | ForEach-Object { [math]::Pow($_.paso6_ms - $media, 2) }) | Measure-Object -Sum).Sum / [math]::Max(1, $g.Count - 1))
        [pscustomobject]@{
            Lote = $g[0].lote; Variante = $g[0].variante
            'Paso 6 medio' = Format-Seg $media; 'Desv.' = Format-Seg $desv
            'Rango' = '{0}–{1}' -f (Format-Seg $p.Minimum), (Format-Seg $p.Maximum)
            'ETL completo' = Format-Seg ($g | Measure-Object duracion_ms -Average).Average
            'R08' = ($g | Select-Object -First 1).r08; 'R09' = ($g | Select-Object -First 1).r09
            'Hechos' = ($g | Select-Object -First 1).hechos
        }
    }
    $texto = "EXP-05 - Paso 6 (calidad) con NOT EXISTS frente a NOT IN ($fecha, $Repeticiones repeticiones, con calentamiento)`r`n" + ($resumen | Format-Table -AutoSize | Out-String)
    Write-Ansi (Join-Path $resultados 'exp05_resumen.txt') $texto
    Write-Host $texto
}

# ---------------------------------------------------------------- ejecución
try {
    if ($Experimento -in 'EXP02', 'TODOS') { Start-Exp02 }
    if ($Experimento -in 'EXP03', 'TODOS') { Start-Exp03 }
    if ($Experimento -in 'EXP05', 'TODOS') { Start-Exp05 }
    Write-Host "`nResultados guardados en $resultados"
}
finally {
    if (-not $ConservarBase) {
        Invoke-Consulta "IF DB_ID('$base') IS NOT NULL BEGIN ALTER DATABASE $base SET SINGLE_USER WITH ROLLBACK IMMEDIATE; DROP DATABASE $base END" | Out-Null
        Remove-Item $carpetaPrueba -Recurse -Force -ErrorAction SilentlyContinue
        Write-Host "Base temporal $base y carpeta $carpetaPrueba eliminadas."
    }
}
