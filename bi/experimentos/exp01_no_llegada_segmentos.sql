-- =====================================================================
-- EXP-01 (principal): tasa de no-llegada por segmento - Tunki Lodge
-- Base: hotel_dw (ejecutar antes bi/crear_datamart.sql y bi/ETL_CARGA.sql)
-- No-llegada = (canceladas + no-show) / reservas x 100.
-- Solo estadías con llegada hasta la fecha de corte (23/10/2026): las
-- posteriores todavía pueden figurar como ACTIVA.
-- Ejecutar en SSMS (F5) o con:
--   sqlcmd -S localhost -E -C -f 1252 -i bi\experimentos\exp01_no_llegada_segmentos.sql
-- =====================================================================
USE hotel_dw
go
SET NOCOUNT ON
go

-- 1. No-llegada por zona de origen del cliente (2024-2026)
SELECT C.zona AS segmento,
       COUNT(*) AS reservas,
       SUM(CAST(F.es_cancelada AS INT) + CAST(F.es_no_show AS INT)) AS no_llegadas,
       CAST(100.0 * SUM(CAST(F.es_cancelada AS INT) + CAST(F.es_no_show AS INT)) / COUNT(*) AS DECIMAL(5,1)) AS pct_no_llegada
FROM fact_estadia F
JOIN dim_cliente C ON C.id_cliente = F.id_cliente
WHERE F.id_tiempo_checkin <= 20261023
GROUP BY C.zona
ORDER BY pct_no_llegada DESC
go

-- 2. No-llegada por método de pago
SELECT F.metodo_pago AS segmento,
       COUNT(*) AS reservas,
       CAST(100.0 * SUM(CAST(F.es_cancelada AS INT) + CAST(F.es_no_show AS INT)) / COUNT(*) AS DECIMAL(5,1)) AS pct_no_llegada
FROM fact_estadia F
WHERE F.id_tiempo_checkin <= 20261023
GROUP BY F.metodo_pago
ORDER BY pct_no_llegada DESC
go

-- 3. No-llegada por categoría de habitación
SELECT K.nombre AS segmento,
       COUNT(*) AS reservas,
       CAST(100.0 * SUM(CAST(F.es_cancelada AS INT) + CAST(F.es_no_show AS INT)) / COUNT(*) AS DECIMAL(5,1)) AS pct_no_llegada
FROM fact_estadia F
JOIN dim_categoria K ON K.id_categoria = F.id_categoria
WHERE F.id_tiempo_checkin <= 20261023
GROUP BY K.nombre
ORDER BY pct_no_llegada DESC
go

-- 4. No-llegada por tamaño del grupo
SELECT CASE WHEN F.num_huespedes >= 5 THEN '5 o más huéspedes' ELSE '1 a 4 huéspedes' END AS segmento,
       COUNT(*) AS reservas,
       CAST(100.0 * SUM(CAST(F.es_cancelada AS INT) + CAST(F.es_no_show AS INT)) / COUNT(*) AS DECIMAL(5,1)) AS pct_no_llegada
FROM fact_estadia F
WHERE F.id_tiempo_checkin <= 20261023
GROUP BY CASE WHEN F.num_huespedes >= 5 THEN '5 o más huéspedes' ELSE '1 a 4 huéspedes' END
ORDER BY pct_no_llegada DESC
go

-- 5. No-llegada por tipo de cliente (nuevo o recurrente)
SELECT CASE WHEN F.es_cliente_recurrente = 1 THEN 'Recurrente' ELSE 'Nuevo' END AS segmento,
       COUNT(*) AS reservas,
       CAST(100.0 * SUM(CAST(F.es_cancelada AS INT) + CAST(F.es_no_show AS INT)) / COUNT(*) AS DECIMAL(5,1)) AS pct_no_llegada
FROM fact_estadia F
WHERE F.id_tiempo_checkin <= 20261023
GROUP BY CASE WHEN F.es_cliente_recurrente = 1 THEN 'Recurrente' ELSE 'Nuevo' END
ORDER BY pct_no_llegada DESC
go

-- 6. Solo 2026: zona de origen y método de pago (¿la brecha crece?)
SELECT 'Zona' AS factor, C.zona AS segmento, COUNT(*) AS reservas,
       CAST(100.0 * SUM(CAST(F.es_cancelada AS INT) + CAST(F.es_no_show AS INT)) / COUNT(*) AS DECIMAL(5,1)) AS pct_no_llegada
FROM fact_estadia F
JOIN dim_cliente C ON C.id_cliente = F.id_cliente
WHERE F.id_tiempo_checkin BETWEEN 20260101 AND 20261023
GROUP BY C.zona
UNION ALL
SELECT 'Método de pago', F.metodo_pago, COUNT(*),
       CAST(100.0 * SUM(CAST(F.es_cancelada AS INT) + CAST(F.es_no_show AS INT)) / COUNT(*) AS DECIMAL(5,1))
FROM fact_estadia F
WHERE F.id_tiempo_checkin BETWEEN 20260101 AND 20261023
GROUP BY F.metodo_pago
ORDER BY factor, pct_no_llegada DESC
go

-- 7. Participación de los segmentos de mayor riesgo por año (todas las reservas registradas; 2026 llega hasta octubre)
SELECT T.año,
       COUNT(*) AS reservas,
       CAST(100.0 * SUM(CASE WHEN F.metodo_pago = 'EFECTIVO' THEN 1 ELSE 0 END) / COUNT(*) AS DECIMAL(5,1)) AS pct_pago_efectivo,
       CAST(100.0 * SUM(CASE WHEN C.zona = 'Lejana' THEN 1 ELSE 0 END) / COUNT(*) AS DECIMAL(5,1)) AS pct_zona_lejana
FROM fact_estadia F
JOIN dim_tiempo T ON T.id_tiempo = F.id_tiempo_checkin
JOIN dim_cliente C ON C.id_cliente = F.id_cliente
GROUP BY T.año
ORDER BY T.año
go
