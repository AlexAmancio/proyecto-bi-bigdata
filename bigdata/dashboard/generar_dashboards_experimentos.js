// Genera 5 dashboards de Databricks (AI/BI), uno por alumno, con sus dos experimentos:
// el de BI (izquierda) y el de Big Data (derecha).
//  - Big Data: lee tunki_gold.experimentos (última ejecución del Job de experimentos).
//  - BI: resultados de bi/experimentos/resultados y de los scripts SQL (SQL Server), como datos versionados.
// Uso: node bigdata/dashboard/generar_dashboards_experimentos.js
const fs = require('fs');
const path = require('path');

const G = 'workspace.tunki_gold';
const ULTIMA = `fecha_ejecucion = (SELECT MAX(fecha_ejecucion) FROM ${G}.experimentos)`;
let datasets = [], n = 0;
const ds = (name, displayName, sql) => { datasets.push({ name, displayName, queryLines: [sql] }); return name; };
const id = p => `${p}_${++n}`;
const NOMBRES = { segmento: 'Segmento', no_llegada_pct: '% No-llegada', periodo: 'Periodo', lote: 'Lote (estadías)', serie: 'Ejecución', segundos: 'Segundos', variante: 'Forma de la regla', paso6_s: 'Paso de calidad (s)', filas: 'Filas procesadas', etapa: 'Etapa', escenario: 'Escenario', promedio_s: 'Promedio (s)', estrategia: 'Estrategia', desvio_pp: 'Desvío (pp)', reglas: 'Reglas que actuaron', registros: 'Registros', resultado: 'Resultado', indicador: 'Indicador', valor_sql: 'SQL (hotel_dw)', valor_power_bi: 'Power BI', diferencia: 'Diferencia' };
const nom = c => NOMBRES[c] || c;
const campo = c => ({ name: c, expression: `\`${c}\`` });
const consulta = (d, fields) => [{ name: 'main_query', query: { datasetName: d, fields, disaggregated: true } }];
const P = (x, y, width, height) => ({ x, y, width, height });
const texto = (lineas, pos) => ({ widget: { name: id('texto'), multilineTextboxSpec: { lines: lineas.map(l => l + '\n') } }, position: pos });
const tarjeta = (d, col, titulo, pos) => ({ widget: { name: id('tarjeta'), queries: consulta(d, [campo(col)]), spec: { version: 2, widgetType: 'counter', encodings: { value: { fieldName: col, displayName: titulo } }, frame: { showTitle: true, title: titulo } } }, position: pos });
const barras = (d, x, y, titulo, pos, color) => ({
  widget: { name: id('barras'), queries: consulta(d, [campo(x), campo(y)].concat(color ? [campo(color)] : [])), spec: { version: 3, widgetType: 'bar',
    encodings: Object.assign({ x: { fieldName: x, scale: { type: 'categorical' }, displayName: nom(x) }, y: { fieldName: y, scale: { type: 'quantitative' }, displayName: nom(y) } },
      color ? { color: { fieldName: color, scale: { type: 'categorical' }, displayName: nom(color) } } : {}),
    mark: color ? { layout: 'group' } : undefined, frame: { showTitle: true, title: titulo } } }, position: pos });
const lineas = (d, x, y, color, titulo, pos) => ({
  widget: { name: id('lineas'), queries: consulta(d, [campo(x), campo(y), campo(color)]), spec: { version: 3, widgetType: 'line',
    encodings: { x: { fieldName: x, scale: { type: 'quantitative' }, displayName: nom(x) }, y: { fieldName: y, scale: { type: 'quantitative' }, displayName: nom(y) }, color: { fieldName: color, scale: { type: 'categorical' }, displayName: nom(color) } },
    frame: { showTitle: true, title: titulo } } }, position: pos });
const NUM = { registros: 'integer' };
const columnaTabla = (c, i) => { const t = NUM[c] || 'string'; return { fieldName: c, displayName: nom(c), title: nom(c), type: t, displayAs: t === 'string' ? 'string' : 'number', visible: true, order: 100000 + i, alignContent: t === 'string' ? 'left' : 'right', allowSearch: false, booleanValues: ['false', 'true'], imageUrlTemplate: '{{ @ }}', imageTitleTemplate: '{{ @ }}', imageWidth: '', imageHeight: '', linkUrlTemplate: '{{ @ }}', linkTextTemplate: '{{ @ }}', linkTitleTemplate: '{{ @ }}', linkOpenInNewTab: true, allowHTML: false, highlightLinks: false, useMonospaceFont: false, preserveWhitespace: false }; };
const tabla = (d, cols, titulo, pos) => ({ widget: { name: id('tabla'), queries: consulta(d, cols.map(campo)), spec: { version: 1, widgetType: 'table', encodings: { columns: cols.map(columnaTabla) }, invisibleColumns: [], allowHTMLByDefault: false, itemsPerPage: 25, paginationSize: 'default', condensed: true, withRowNumber: false, frame: { showTitle: true, title: titulo } } }, position: pos });
const valores = (filas, cols) => `SELECT * FROM VALUES ${filas.map(f => '(' + f.map(v => typeof v === 'number' ? v : `'${v}'`).join(', ') + ')').join(', ')} AS t(${cols.join(', ')})`;
// Promedio de una variable de comparación entre dos escenarios de un experimento de Big Data (reducción en %)
const reduccion = (exp, base, mejora) => `SELECT ROUND(100 * (MAX(CASE WHEN escenario LIKE '${base}' THEN s END) - MAX(CASE WHEN escenario LIKE '${mejora}' THEN s END)) / NULLIF(MAX(CASE WHEN escenario LIKE '${base}' THEN s END), 0), 0) AS reduccion_pct FROM (SELECT escenario, AVG(segundos) AS s FROM ${G}.experimentos WHERE experimento = '${exp}' AND ${ULTIMA} GROUP BY escenario)`;
const promedios = exp => `SELECT escenario, ROUND(AVG(segundos), 3) AS promedio_s FROM ${G}.experimentos WHERE experimento = '${exp}' AND ${ULTIMA} GROUP BY escenario`;

// ---------------------------------------------------------------- dashboards
function dashboard(def) {
  datasets = []; n = 0;
  const bi = def.bi(), bd = def.bd();
  const pagina = [
    texto([`## ${def.alumno} · ${def.bi.id} y ${def.bd.id}`, 'Experimentos del alumno: el de BI (SQL Server y Power BI, a la izquierda) y el de Big Data (Databricks, a la derecha). Big Data: última ejecución del Job de experimentos (tunki_gold.experimentos). BI: resultados de bi/experimentos.'], P(0, 0, 6, 2)),
    texto(bi.texto, P(0, 2, 3, 3)), texto(bd.texto, P(3, 2, 3, 3)),
    bi.tarjeta(P(0, 5, 3, 3)), bd.tarjeta(P(3, 5, 3, 3)),
    bi.grafico(P(0, 8, 3, 7)), bd.grafico(P(3, 8, 3, 7)),
  ];
  return { datasets, pages: [{ name: 'experimentos', displayName: `Experimentos ${def.bi.id} y ${def.bd.id}`, layout: pagina }] };
}
const T = (exp, tipo, obj, ind, res) => [`## ${exp} · ${tipo}`, `**Objetivo:** ${obj}`, `**Indicador:** ${ind}`, `**Resultado:** ${res}`];

const defs = [
  { archivo: 'exp_ayala', nombre: 'Experimentos - Ayala Hernandez (EXP-01 y EXP-BD-01)', alumno: 'Ayala Hernandez, Gerardo', bi: { id: 'EXP-01' }, bd: { id: 'EXP-BD-01' },
    bi: Object.assign(() => {
      const d = ds('exp01', 'EXP-01 no-llegada por segmento', valores([
        ['Lejana', 15.2, '2024-2026'], ['Extranjero', 14.6, '2024-2026'], ['Lima', 8.6, '2024-2026'], ['Cercana', 4.5, '2024-2026'], ['Efectivo', 13.5, '2024-2026'], ['Tarjeta', 8.3, '2024-2026'], ['Transferencia', 6.8, '2024-2026'],
        ['Lejana', 21.5, 'Solo 2026'], ['Extranjero', 20.5, 'Solo 2026'], ['Lima', 12.0, 'Solo 2026'], ['Cercana', 6.9, 'Solo 2026'], ['Efectivo', 19.8, 'Solo 2026'], ['Tarjeta', 12.4, 'Solo 2026'], ['Transferencia', 7.7, 'Solo 2026']], ['segmento', 'no_llegada_pct', 'periodo']));
      const b = ds('exp01_brecha', 'EXP-01 brecha', valores([[10.7]], ['brecha_pp']));
      return { texto: T('EXP-01', 'BI', 'identificar qué segmentos concentran la no-llegada y si crecieron en 2026.', 'brecha (pp) = % no-llegada del segmento de mayor riesgo − % del de menor riesgo. Meta: ≥ 10 pp.', '10.7 pp por zona (14.6 pp en 2026). Cumple.'), tarjeta: p => tarjeta(b, 'brecha_pp', 'Brecha por zona de origen (pp)', p), grafico: p => barras(d, 'segmento', 'no_llegada_pct', 'EXP-01 · % de no-llegada por segmento', p, 'periodo') };
    }, { id: 'EXP-01' }),
    bd: Object.assign(() => {
      const d = ds('exp_bd01', 'EXP-BD-01 escalabilidad', `SELECT CASE WHEN escenario LIKE 'Ingesta%' THEN 'Ingesta' ELSE 'Limpieza + KPIs' END AS etapa, filas, ROUND(AVG(segundos), 2) AS segundos FROM ${G}.experimentos WHERE experimento = 'EXP-BD-01' AND ${ULTIMA} GROUP BY 1, 2`);
      const c = ds('exp_bd01_crec', 'EXP-BD-01 crecimiento', `WITH t AS (SELECT filas, AVG(segundos) AS s FROM ${G}.experimentos WHERE experimento = 'EXP-BD-01' AND escenario LIKE 'Limpieza%' AND ${ULTIMA} GROUP BY filas) SELECT ROUND(MAX_BY(s, filas) / NULLIF(MIN_BY(s, filas), 0), 2) AS crecimiento FROM t`);
      return { texto: T('EXP-BD-01', 'Big Data', 'medir cómo escala el procesamiento en Spark al multiplicar el volumen de ×1 a ×300.', 'crecimiento = tiempo de limpieza + KPIs con ×300 / con ×1. Meta: < 300 y < 10 s.', '1.44 (de 2.37 s a 3.41 s). Cumple.'), tarjeta: p => tarjeta(c, 'crecimiento', 'Crecimiento del tiempo con ×300 datos (veces)', p), grafico: p => lineas(d, 'filas', 'segundos', 'etapa', 'EXP-BD-01 · Segundos según filas procesadas', p) };
    }, { id: 'EXP-BD-01' }) },
  { archivo: 'exp_bringas', nombre: 'Experimentos - Bringas Veramendi (EXP-02 y EXP-BD-02)', alumno: 'Bringas Veramendi, Julio Cesar Ricardo', bi: { id: 'EXP-02' }, bd: { id: 'EXP-BD-02' },
    bi: Object.assign(() => {
      const d = ds('exp02', 'EXP-02 rendimiento del ETL', valores([[500, 0.67, '23/10/2026'], [1500, 0.93, '23/10/2026'], [3000, 1.43, '23/10/2026'], [5000, 2.52, '23/10/2026'], [8000, 2.69, '23/10/2026'], [9036, 2.44, '23/10/2026'], [15000, 3.46, '23/10/2026'],
        [500, 0.78, '01/12/2026'], [1500, 0.98, '01/12/2026'], [3000, 1.75, '01/12/2026'], [5000, 2.54, '01/12/2026'], [8000, 2.63, '01/12/2026'], [9036, 2.37, '01/12/2026'], [15000, 3.12, '01/12/2026']], ['lote', 'segundos', 'serie']));
      const c = ds('exp02_meta', 'EXP-02 con 15 000', valores([[3.46]], ['segundos_15000']));
      return { texto: T('EXP-02', 'BI', 'medir cómo crece el tiempo del ETL al aumentar el volumen de estadías.', 'duración total del ETL (s) por lote. Meta: < 5 s con 15 000 estadías y crecimiento casi lineal.', '3.46 s con 15 000 estadías (30 veces más datos, 5 veces más tiempo). Cumple.'), tarjeta: p => tarjeta(c, 'segundos_15000', 'Duración del ETL con 15 000 estadías (s)', p), grafico: p => lineas(d, 'lote', 'segundos', 'serie', 'EXP-02 · Duración del ETL según el lote', p) };
    }, { id: 'EXP-02' }),
    bd: Object.assign(() => {
      const d = ds('exp_bd02', 'EXP-BD-02 CSV frente a Delta', promedios('EXP-BD-02'));
      const c = ds('exp_bd02_red', 'EXP-BD-02 reducción', reduccion('EXP-BD-02', '%CSV%', '%Delta%'));
      return { texto: T('EXP-BD-02', 'Big Data', 'comparar CSV y Delta en tiempo de lectura y espacio en disco.', 'reducción de tiempo (%) de Delta frente a CSV. Meta: Delta más rápido y más pequeño.', '−51 % de tiempo y 2 % del espacio (0.84 MB frente a 37.81 MB). Cumple.'), tarjeta: p => tarjeta(c, 'reduccion_pct', 'Reducción de tiempo con Delta (%)', p), grafico: p => barras(d, 'escenario', 'promedio_s', 'EXP-BD-02 · Segundos de lectura + KPIs', p) };
    }, { id: 'EXP-BD-02' }) },
  { archivo: 'exp_osorio', nombre: 'Experimentos - Osorio Carbajal (EXP-03 y EXP-BD-03)', alumno: 'Osorio Carbajal, Mijai', bi: { id: 'EXP-03' }, bd: { id: 'EXP-BD-03' },
    bi: Object.assign(() => {
      const d = ds('exp03', 'EXP-03 calidad y control de errores', valores([['1. Datos limpios', 'Ninguna', 0, '9 036 hechos; 8 pasos OK'], ['2. Con 8 estadías y 2 consumos defectuosos', 'R01, R01B, R03 a R10', 14, 'Todo detectado; llegan solo registros válidos'], ['3. Sin consumos.txt', 'Control de errores (TRY/CATCH)', 0, 'Paso 4 en ERROR; pasos 5 a 8 en OK']], ['escenario', 'reglas', 'registros', 'resultado']));
      const c = ds('exp03_det', 'EXP-03 detección', valores([[100]], ['deteccion_pct']));
      return { texto: T('EXP-03', 'BI', 'comprobar que las reglas detectan los defectos y que un error de carga no detiene el ETL.', 'tasa de detección = defectos detectados / inyectados × 100. Meta: 100 %.', '14 de 14 (100 %). Cumple.'), tarjeta: p => tarjeta(c, 'deteccion_pct', 'Tasa de detección de defectos (%) · 14 de 14', p), grafico: p => tabla(d, ['escenario', 'reglas', 'registros', 'resultado'], 'EXP-03 · Escenarios probados', p) };
    }, { id: 'EXP-03' }),
    bd: Object.assign(() => {
      const d = ds('exp_bd03', 'EXP-BD-03 partición', promedios('EXP-BD-03'));
      const c = ds('exp_bd03_red', 'EXP-BD-03 reducción', reduccion('EXP-BD-03', 'Sin%', 'Particionada%'));
      return { texto: T('EXP-BD-03', 'Big Data', 'determinar si particionar por mes acelera una consulta que filtra un solo mes.', 'reducción del tiempo de la consulta (%) con partición. Meta: menor tiempo con partición.', '−28 %, con alta variabilidad sin partición; no se justifica en tablas pequeñas.'), tarjeta: p => tarjeta(c, 'reduccion_pct', 'Reducción de tiempo con partición (%)', p), grafico: p => barras(d, 'escenario', 'promedio_s', 'EXP-BD-03 · Segundos de la consulta de diciembre', p) };
    }, { id: 'EXP-BD-03' }) },
  { archivo: 'exp_racchumi', nombre: 'Experimentos - Racchumi Julon (EXP-04 y EXP-BD-04)', alumno: 'Racchumi Julon, Yeremi Adrian', bi: { id: 'EXP-04' }, bd: { id: 'EXP-BD-04' },
    bi: Object.assign(() => {
      const d = ds('exp04', 'EXP-04 SQL frente a Power BI', valores([['Reservas 2024-2026', '9 036', '9 036', '0'], ['% cancelación (todo el periodo)', '6.2 %', '6.2 %', '0'], ['% no-show (todo el periodo)', '3.4 %', '3.4 %', '0'], ['Reservas ene-oct 2025 a 2026', '2 909 a 2 179 (-25.1 %)', '2 909 a 2 179 (-25.1 %)', '0'], ['% cancelación 2025 a 2026', '5.0 % a 10.0 %', '5.0 % a 10.0 %', '0'], ['% no-show 2025 a 2026', '3.1 % a 4.3 %', '3.1 % a 4.3 %', '0'], ['Ingreso por estadía 2025 a 2026', 'S/ 705 a S/ 721', 'S/ 705 a S/ 721', '0']], ['indicador', 'valor_sql', 'valor_power_bi', 'diferencia']));
      const c = ds('exp04_dif', 'EXP-04 diferencia', valores([[0]], ['diferencia_max']));
      return { texto: T('EXP-04', 'BI', 'verificar que Power BI muestra los mismos indicadores que SQL sobre el datamart.', 'diferencia = valor SQL − valor Power BI. Meta: 0 en todos.', '0 en los 7 indicadores. Cumple.'), tarjeta: p => tarjeta(c, 'diferencia_max', 'Diferencia máxima SQL − Power BI', p), grafico: p => tabla(d, ['indicador', 'valor_sql', 'valor_power_bi', 'diferencia'], 'EXP-04 · SQL frente a Power BI', p) };
    }, { id: 'EXP-04' }),
    bd: Object.assign(() => {
      const d = ds('exp_bd04', 'EXP-BD-04 estrategias de limpieza', valores([['Sin limpiar', 0.40], ['na.drop() total', 0.29], ['Reglas de calidad', 0.15]], ['estrategia', 'desvio_pp']));
      const c = ds('exp_bd04_reg', 'EXP-BD-04 desvío con reglas', valores([[0.15]], ['desvio_reglas']));
      return { texto: T('EXP-BD-04', 'Big Data', 'comparar las reglas de calidad con eliminar toda fila con nulos (na.drop).', 'desvío del % de no-llegada del lote limpio frente a los datos reales (pp). Meta: menor desvío con las reglas.', '0.15 pp con reglas frente a 0.29 pp con na.drop(). Cumple. Datos de la ejecución del 27/11/2026.'), tarjeta: p => tarjeta(c, 'desvio_reglas', 'Desvío con reglas de calidad (pp)', p), grafico: p => barras(d, 'estrategia', 'desvio_pp', 'EXP-BD-04 · Desvío frente a los datos reales (pp)', p) };
    }, { id: 'EXP-BD-04' }) },
  { archivo: 'exp_valencia', nombre: 'Experimentos - Valencia Amancio (EXP-05 y EXP-BD-05)', alumno: 'Valencia Amancio, Alex', bi: { id: 'EXP-05' }, bd: { id: 'EXP-BD-05' },
    bi: Object.assign(() => {
      const d = ds('exp05', 'EXP-05 NOT EXISTS frente a NOT IN', valores([['9 036', 'NOT EXISTS', 1.12], ['9 036', 'NOT IN', 18.23], ['15 000', 'NOT EXISTS', 1.64], ['15 000', 'NOT IN', 27.68]], ['lote', 'variante', 'paso6_s']));
      const c = ds('exp05_red', 'EXP-05 reducción', valores([[94]], ['reduccion_pct']));
      return { texto: T('EXP-05', 'BI', 'medir el efecto de escribir las reglas R08 y R09 con NOT EXISTS en lugar de NOT IN.', 'reducción del paso de calidad (%) = (t NOT IN − t NOT EXISTS) / t NOT IN × 100. Meta: ≥ 50 %.', '94 % (18.23 s a 1.12 s con 9 036 estadías). Cumple.'), tarjeta: p => tarjeta(c, 'reduccion_pct', 'Reducción del paso de calidad (%)', p), grafico: p => barras(d, 'lote', 'paso6_s', 'EXP-05 · Paso de calidad (s) según la forma de la regla', p, 'variante') };
    }, { id: 'EXP-05' }),
    bd: Object.assign(() => {
      const d = ds('exp_bd05', 'EXP-BD-05 Spark SQL frente a DataFrames', promedios('EXP-BD-05'));
      const c = ds('exp_bd05_dif', 'EXP-BD-05 diferencia', reduccion('EXP-BD-05', 'Spark SQL', 'API%').replace('reduccion_pct', 'diferencia_pct'));
      return { texto: T('EXP-BD-05', 'Big Data', 'comprobar si escribir la consulta en Spark SQL o con DataFrames cambia el rendimiento.', 'diferencia de tiempo entre ambas formas (%). Meta: tiempos equivalentes (mismo plan en Catalyst).', '0.56 s frente a 0.43 s; la diferencia se atribuye a la caché.'), tarjeta: p => tarjeta(c, 'diferencia_pct', 'Diferencia de tiempo entre ambas formas (%)', p), grafico: p => barras(d, 'escenario', 'promedio_s', 'EXP-BD-05 · Segundos de la agregación', p) };
    }, { id: 'EXP-BD-05' }) },
];

for (const def of defs) {
  const salida = dashboard(def);
  const nombres = new Set(salida.datasets.map(x => x.name));
  for (const pg of salida.pages) for (const w of pg.layout) for (const q of (w.widget.queries || [])) if (!nombres.has(q.query.datasetName)) throw new Error('dataset inexistente: ' + q.query.datasetName);
  const destino = path.join(__dirname, `${def.archivo}.lvdash.json`);
  fs.writeFileSync(destino, JSON.stringify(salida, null, 2), 'utf8');
  console.log('Generado', path.basename(destino), '-', salida.datasets.length, 'datasets');
}
