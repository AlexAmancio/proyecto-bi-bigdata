-- =====================================================================
-- EXP-04 (exactitud): indicadores calculados con SQL sobre hotel_dw,
-- para compararlos con las tarjetas del dashboard de Power BI
-- (bi/powerbi/TunkiLodge_BI.pbip -> Actualizar).
-- Resultado esperado: diferencia 0 en cada indicador.
-- Ejecutar en SSMS (F5) o con:
--   sqlcmd -S localhost -E -C -f 1252 -i bi\experimentos\exp04_indicadores_sql.sql
-- =====================================================================
USE hotel_dw
go
SET NOCOUNT ON
go

-- 1. Todo el periodo (2024-2026): compárese con la página "1. Resumen ejecutivo" sin filtro de año
SELECT COUNT(*)                                                              AS reservas,
       SUM(CAST(es_cancelada AS INT))                                        AS canceladas,
       SUM(CAST(es_no_show AS INT))                                          AS no_show,
       SUM(CAST(es_finalizada AS INT))                                       AS finalizadas,
       CAST(100.0 * SUM(CAST(es_cancelada AS INT)) / COUNT(*) AS DECIMAL(5,1)) AS pct_cancelacion,
       CAST(100.0 * SUM(CAST(es_no_show AS INT)) / COUNT(*) AS DECIMAL(5,1))   AS pct_no_show,
       SUM(noches)                                                           AS noches_vendidas,
       SUM(monto_pagado)                                                     AS ingreso,
       SUM(total_consumos)                                                   AS consumos
FROM fact_estadia
go

-- 2. Enero-octubre de cada año: compárese con las tarjetas al elegir 2025 y 2026 en el filtro Año
SELECT T.año,
       COUNT(*)                                                                AS reservas,
       CAST(100.0 * SUM(CAST(F.es_cancelada AS INT)) / COUNT(*) AS DECIMAL(5,1)) AS pct_cancelacion,
       CAST(100.0 * SUM(CAST(F.es_no_show AS INT)) / COUNT(*) AS DECIMAL(5,1))   AS pct_no_show,
       CAST(SUM(F.monto_pagado) / SUM(CAST(F.es_finalizada AS INT)) AS DECIMAL(10,0)) AS ingreso_por_estadia
FROM fact_estadia F
JOIN dim_tiempo T ON T.id_tiempo = F.id_tiempo_checkin
WHERE T.mes <= 10
GROUP BY T.año
ORDER BY T.año
go

-- 3. Variación interanual de reservas, enero-octubre 2026 frente a 2025
SELECT SUM(CASE WHEN T.año = 2025 THEN 1 ELSE 0 END) AS reservas_2025,
       SUM(CASE WHEN T.año = 2026 THEN 1 ELSE 0 END) AS reservas_2026,
       CAST(100.0 * (SUM(CASE WHEN T.año = 2026 THEN 1 ELSE 0 END) - SUM(CASE WHEN T.año = 2025 THEN 1 ELSE 0 END))
            / SUM(CASE WHEN T.año = 2025 THEN 1 ELSE 0 END) AS DECIMAL(5,1)) AS variacion_pct
FROM fact_estadia F
JOIN dim_tiempo T ON T.id_tiempo = F.id_tiempo_checkin
WHERE T.mes <= 10
go
