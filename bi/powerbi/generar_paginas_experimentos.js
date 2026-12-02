// Agrega al modelo y al reporte TunkiLodge_BI una página por experimento de BI (EXP-01 a EXP-05).
// 1) Crea la tabla exp_datos en el modelo semántico (valores de bi/experimentos/resultados, en M con #table).
// 2) Cada página tiene el texto del experimento (objetivo, indicador, resultado, datos, evidencia)
//    y un gráfico de columnas filtrado por su experimento.
// Los identificadores son deterministas: volver a ejecutarlo reemplaza, no duplica.
// Uso: node bi/powerbi/generar_paginas_experimentos.js
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const BASE = path.join(__dirname, 'TunkiLodge_BI.SemanticModel', 'definition');
const PAGES = path.join(__dirname, 'TunkiLodge_BI.Report', 'definition', 'pages');
const hex = s => crypto.createHash('sha1').update(s).digest('hex').slice(0, 20);
const uuid = s => { const h = crypto.createHash('sha1').update(s).digest('hex'); return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20, 32)}`; };

// Filas: [Experimento, Orden, Categoria, Serie, Valor, Unidad]
const FILAS = [
  ['EXP-01', 1, 'Lejana', '2024-2026', 15.2, '%'], ['EXP-01', 2, 'Extranjero', '2024-2026', 14.6, '%'], ['EXP-01', 3, 'Lima', '2024-2026', 8.6, '%'], ['EXP-01', 4, 'Cercana', '2024-2026', 4.5, '%'],
  ['EXP-01', 5, 'Efectivo', '2024-2026', 13.5, '%'], ['EXP-01', 6, 'Tarjeta', '2024-2026', 8.3, '%'], ['EXP-01', 7, 'Transferencia', '2024-2026', 6.8, '%'],
  ['EXP-01', 8, 'Lejana', 'Solo 2026', 21.5, '%'], ['EXP-01', 9, 'Extranjero', 'Solo 2026', 20.5, '%'], ['EXP-01', 10, 'Lima', 'Solo 2026', 12.0, '%'], ['EXP-01', 11, 'Cercana', 'Solo 2026', 6.9, '%'],
  ['EXP-01', 12, 'Efectivo', 'Solo 2026', 19.8, '%'], ['EXP-01', 13, 'Tarjeta', 'Solo 2026', 12.4, '%'], ['EXP-01', 14, 'Transferencia', 'Solo 2026', 7.7, '%'],
  ['EXP-02', 1, '01 · 500', '23/10/2026', 0.67, 's'], ['EXP-02', 2, '02 · 1 500', '23/10/2026', 0.93, 's'], ['EXP-02', 3, '03 · 3 000', '23/10/2026', 1.43, 's'], ['EXP-02', 4, '04 · 5 000', '23/10/2026', 2.52, 's'],
  ['EXP-02', 5, '05 · 8 000', '23/10/2026', 2.69, 's'], ['EXP-02', 6, '06 · 9 036', '23/10/2026', 2.44, 's'], ['EXP-02', 7, '07 · 15 000', '23/10/2026', 3.46, 's'],
  ['EXP-02', 8, '01 · 500', '01/12/2026', 0.78, 's'], ['EXP-02', 9, '02 · 1 500', '01/12/2026', 0.98, 's'], ['EXP-02', 10, '03 · 3 000', '01/12/2026', 1.75, 's'], ['EXP-02', 11, '04 · 5 000', '01/12/2026', 2.54, 's'],
  ['EXP-02', 12, '05 · 8 000', '01/12/2026', 2.63, 's'], ['EXP-02', 13, '06 · 9 036', '01/12/2026', 2.37, 's'], ['EXP-02', 14, '07 · 15 000', '01/12/2026', 3.12, 's'],
  ['EXP-03', 1, '1. Datos limpios', 'Registros afectados', 0, 'registros'], ['EXP-03', 2, '2. Con defectos', 'Registros afectados', 14, 'registros'], ['EXP-03', 3, '3. Sin consumos.txt', 'Registros afectados', 0, 'registros'],
  ['EXP-03', 4, '1. Datos limpios', 'Pasos en ERROR', 0, 'pasos'], ['EXP-03', 5, '2. Con defectos', 'Pasos en ERROR', 0, 'pasos'], ['EXP-03', 6, '3. Sin consumos.txt', 'Pasos en ERROR', 1, 'pasos'],
  ['EXP-04', 1, 'Cancelación 2024-2026', 'SQL', 6.2, '%'], ['EXP-04', 2, 'Cancelación 2024-2026', 'Power BI', 6.2, '%'], ['EXP-04', 3, 'No-show 2024-2026', 'SQL', 3.4, '%'], ['EXP-04', 4, 'No-show 2024-2026', 'Power BI', 3.4, '%'],
  ['EXP-04', 5, 'Cancelación 2026', 'SQL', 10.0, '%'], ['EXP-04', 6, 'Cancelación 2026', 'Power BI', 10.0, '%'], ['EXP-04', 7, 'No-show 2026', 'SQL', 4.3, '%'], ['EXP-04', 8, 'No-show 2026', 'Power BI', 4.3, '%'],
  ['EXP-05', 1, '01 · 9 036 estadías', 'NOT EXISTS', 1.12, 's'], ['EXP-05', 2, '01 · 9 036 estadías', 'NOT IN', 18.23, 's'], ['EXP-05', 3, '02 · 15 000 estadías', 'NOT EXISTS', 1.64, 's'], ['EXP-05', 4, '02 · 15 000 estadías', 'NOT IN', 27.68, 's'],
  ['EXP-BD-01', 1, 'x', 'x', 0, 'x'],
];
// El EXP-BD no entra en la tabla: ese experimento está en Databricks. Se eliminan sus filas de marcador.
const FILAS_BI = FILAS.filter(f => f[0] !== 'EXP-BD-01');

// ---------------------------------------------------------------- 1. tabla del modelo
function tablaTmdl() {
  const lt = { tabla: uuid('tabla-exp_datos'), cols: Object.fromEntries(['Experimento', 'Orden', 'Categoria', 'Serie', 'Valor', 'Unidad'].map(c => [c, uuid('col-exp_datos-' + c)])) };
  const cols = [
    ['Experimento', 'string', 'none', ''], ['Orden', 'int64', 'none', '0'], ['Categoria', 'string', 'none', ''], ['Serie', 'string', 'none', ''], ['Valor', 'double', 'none', '0.00'], ['Unidad', 'string', 'none', ''],
  ];
  const bloqueCols = cols.map(([c, t, s, f]) => [
    `\tcolumn ${c}`, `\t\tdataType: ${t}`, f ? `\t\tformatString: ${f}` : null, `\t\tlineageTag: ${lt.cols[c]}`, `\t\tsummarizeBy: ${s}`, `\t\tsourceColumn: ${c}`, '',
  ].filter(x => x !== null).join('\n')).join('\n');
  const m = '#table(type table [Experimento = text, Orden = Int64.Type, Categoria = text, Serie = text, Valor = number, Unidad = text], {' +
    FILAS_BI.map(f => '{' + f.map(v => typeof v === 'number' ? String(v) : JSON.stringify(v)).join(', ') + '}').join(', ') + '})';
  return [
    'table exp_datos', `\tlineageTag: ${lt.tabla}`, '', bloqueCols,
    '\tpartition exp_datos = m', '\t\tmode: import', '\t\tsource =', '\t\t\t\tlet', `\t\t\t\t    Origen = ${m}`, '\t\t\t\tin', '\t\t\t\t    Origen', '',
    '\tannotation PBI_ResultType = Table', '',
  ].join('\r\n');
}
fs.writeFileSync(path.join(BASE, 'tables', 'exp_datos.tmdl'), tablaTmdl(), 'utf8');
const modelo = path.join(BASE, 'model.tmdl');
let mt = fs.readFileSync(modelo, 'utf8');
if (!/ref table exp_datos/.test(mt)) {
  const eol = mt.includes('\r\n') ? '\r\n' : '\n';
  mt = mt.replace(/(ref table etl_calidad\r?\n?)/, `$1ref table exp_datos${eol}`);
  if (!/ref table exp_datos/.test(mt)) throw new Error('no se encontró ref table etl_calidad en model.tmdl');
  fs.writeFileSync(modelo, mt, 'utf8');
}
console.log('Tabla exp_datos:', FILAS_BI.length, 'filas');

// ---------------------------------------------------------------- 2. páginas
const RUN = (t, o = {}) => ({ value: t, textStyle: { fontWeight: o.b ? 'bold' : 'normal', fontSize: o.size || '12pt' } });
const PAR = (t, o = {}) => ({ textRuns: [RUN(t, o)] });
const SEP = () => ({ textRuns: [RUN(' ', { size: '6pt' })] });

const EXPS = [
  { codigo: 'EXP-01', lineas: [
    ['Objetivo: ', 'identificar qué segmentos concentran la no-llegada y si crecieron en 2026.'],
    ['Indicador: ', 'brecha (pp) = % no-llegada del segmento de mayor riesgo − % del de menor riesgo. Meta: ≥ 10 pp.'],
    ['Resultado: ', '10.7 pp por zona (14.6 pp en 2026). Cumple.']],
    datos: ['Datos (2024-2026): zona lejana 15.2 %, extranjero 14.6 %, Lima 8.6 %, cercana 4.5 %; efectivo 13.5 %, tarjeta 8.3 %, transferencia 6.8 %.', 'Solo 2026: zona lejana 21.5 %, efectivo 19.8 %, cercana 6.9 %, transferencia 7.7 %.'],
    evidencia: 'exp01_no_llegada_segmentos.sql (bi/experimentos) y la página 2, Factores de no-llegada.',
    grafico: 'No-llegada por segmento (%)' },
  { codigo: 'EXP-02', lineas: [
    ['Objetivo: ', 'medir cómo crece el tiempo del ETL al aumentar el volumen de estadías.'],
    ['Indicador: ', 'duración total del ETL (s) por lote. Meta: < 5 s con 15 000 estadías y crecimiento casi lineal.'],
    ['Resultado: ', '3.46 s con 15 000 estadías (23/10/2026) y 3.12 s en la réplica del 01/12/2026. Cumple.']],
    datos: ['Duración por lote (23/10/2026): 500 → 0.67 s; 1 500 → 0.93 s; 3 000 → 1.43 s; 5 000 → 2.52 s; 8 000 → 2.69 s; 9 036 → 2.44 s; 15 000 → 3.46 s.'],
    evidencia: 'experimentos_bi.ps1 y exp02_resumen.txt (bi/experimentos/resultados).',
    grafico: 'Duración del ETL por lote (s)' },
  { codigo: 'EXP-03', lineas: [
    ['Objetivo: ', 'comprobar que las reglas de calidad detectan los registros defectuosos y que un error de carga no detiene el ETL.'],
    ['Indicador: ', 'tasa de detección = defectos detectados / defectos inyectados × 100. Meta: 100 %, sin descartar registros válidos.'],
    ['Resultado: ', '14 de 14 defectos detectados (100 %). Cumple.']],
    datos: ['Datos limpios: 0 registros afectados, 9 036 hechos.', 'Con 8 estadías y 2 consumos defectuosos: 14 registros detectados por 10 reglas; solo llegan registros válidos.', 'Sin consumos.txt: el paso 4 queda en ERROR y los pasos 5 a 8 siguen en OK.'],
    evidencia: 'experimentos_bi.ps1 y exp03_calidad.txt (bi/experimentos/resultados).',
    grafico: 'Registros afectados y pasos en ERROR por escenario' },
  { codigo: 'EXP-04', lineas: [
    ['Objetivo: ', 'verificar que Power BI muestra los mismos indicadores que las consultas SQL sobre el datamart.'],
    ['Indicador: ', 'diferencia = valor SQL − valor Power BI, por indicador. Meta: 0 en todos.'],
    ['Resultado: ', '0 en los 7 indicadores comparados. Cumple.']],
    datos: ['Reservas 2024-2026: 9 036 (SQL y Power BI). Cancelación 6.2 %, no-show 3.4 %.', 'Enero a octubre, 2025 → 2026: 2 909 → 2 179 (−25.1 %); cancelación 5.0 % → 10.0 %; no-show 3.1 % → 4.3 %; ingreso por estadía S/ 705 → S/ 721.'],
    evidencia: 'exp04_indicadores_sql.sql (bi/experimentos) y la página 1, Resumen ejecutivo, con el filtro Año en 2026.',
    grafico: 'SQL frente a Power BI (%)' },
  { codigo: 'EXP-05', lineas: [
    ['Objetivo: ', 'medir el efecto de escribir las reglas R08 y R09 con NOT EXISTS en lugar de NOT IN.'],
    ['Indicador: ', 'reducción del paso de calidad (%) = (t NOT IN − t NOT EXISTS) / t NOT IN × 100. Meta: ≥ 50 % con el mismo resultado.'],
    ['Resultado: ', '94 % de reducción (18.23 s → 1.12 s con 9 036 estadías). Cumple.']],
    datos: ['9 036 estadías: NOT EXISTS 1.12 s; NOT IN 18.23 s.', '15 000 estadías: NOT EXISTS 1.64 s; NOT IN 27.68 s.', 'Ambas variantes dan los mismos registros detectados y los mismos hechos.'],
    evidencia: 'experimentos_bi.ps1 y exp05_resumen.txt (bi/experimentos/resultados).',
    grafico: 'Paso de calidad según la forma de la regla (s)' },
];

const ENTIDAD = 'exp_datos';
const COL = p => ({ Column: { Expression: { SourceRef: { Entity: ENTIDAD } }, Property: p } });
function graficoVisual(e, nombre, posicion) {
  const proj = (campo, active = true) => ({ field: COL(campo), queryRef: `${ENTIDAD}.${campo}`, nativeQueryRef: campo, ...(active ? { active: true } : {}) });
  return {
    $schema: 'https://developer.microsoft.com/json-schemas/fabric/item/report/definition/visualContainer/1.3.0/schema.json',
    name: hex('grafico-' + e.codigo),
    position: posicion,
    visual: {
      visualType: 'clusteredColumnChart',
      query: { queryState: {
        Category: { projections: [proj('Categoria')] },
        Y: { projections: [{ field: { Aggregation: { Expression: COL('Valor'), Function: 0 } }, queryRef: `Sum(${ENTIDAD}.Valor)`, nativeQueryRef: 'Valor' }] },
        Series: { projections: [proj('Serie')] },
      } },
      objects: {
        labels: [{ properties: { show: { expr: { Literal: { Value: 'true' } } } } }],
        general: [{ properties: { title: [{ properties: { show: { expr: { Literal: { Value: 'true' } } }, text: { expr: { Literal: { Value: `'${nombre}'` } } } } }] } }],
      },
    },
    filterConfig: { filters: [{
      name: 'filtro-experimento', type: 'Categorical', field: COL('Experimento'),
      filter: { Version: 2, From: [{ Name: 'e', Entity: ENTIDAD, Type: 0 }],
        Where: [{ Condition: { In: { Expressions: [{ Column: { Expression: { SourceRef: { Source: 'e' } }, Property: 'Experimento' } }], Values: [[{ Literal: { Value: `'${e.codigo}'` } }]] } } }] },
    }] },
  };
}
function paginaDe(e) {
  const id = hex('pagina-' + e.codigo);
  const pagina = { $schema: 'https://developer.microsoft.com/json-schemas/fabric/item/report/definition/page/1.3.0/schema.json', name: id, displayName: e.codigo, displayOption: 'FitToPage', height: 720, width: 1280 };
  const paragraphs = [PAR(e.codigo, { b: true, size: '18pt' })];
  for (const [etiqueta, texto] of e.lineas) paragraphs.push({ textRuns: [RUN(etiqueta, { b: true, size: '11pt' }), RUN(texto, { size: '11pt' })] });
  paragraphs.push(PAR('Datos: ' + e.datos.join(' '), { size: '10pt' }));
  paragraphs.push({ textRuns: [RUN('Evidencia: ', { b: true, size: '10pt' }), RUN(e.evidencia, { size: '10pt' })] });
  const texto = {
    $schema: 'https://developer.microsoft.com/json-schemas/fabric/item/report/definition/visualContainer/1.3.0/schema.json',
    name: hex('texto-' + e.codigo),
    position: { x: 20, y: 15, z: 1000, width: 1240, height: 270, tabOrder: 1000 },
    visual: { visualType: 'textbox', objects: { general: [{ properties: { paragraphs } }] } },
  };
  const grafico = graficoVisual(e, e.grafico, { x: 20, y: 300, z: 2000, width: 1240, height: 400, tabOrder: 2000 });
  return { id, pagina, visuales: [texto, grafico] };
}

const orden = JSON.parse(fs.readFileSync(path.join(PAGES, 'pages.json'), 'utf8'));
for (const e of EXPS) {
  const { id, pagina, visuales } = paginaDe(e);
  const carpeta = path.join(PAGES, id);
  fs.rmSync(path.join(carpeta, 'visuals'), { recursive: true, force: true });
  fs.mkdirSync(carpeta, { recursive: true });
  fs.writeFileSync(path.join(carpeta, 'page.json'), JSON.stringify(pagina, null, 2), 'utf8');
  for (const v of visuales) {
    fs.mkdirSync(path.join(carpeta, 'visuals', v.name), { recursive: true });
    fs.writeFileSync(path.join(carpeta, 'visuals', v.name, 'visual.json'), JSON.stringify(v, null, 2), 'utf8');
  }
  if (!orden.pageOrder.includes(id)) orden.pageOrder.push(id);
  console.log('Página', e.codigo, '→', id, '(texto + gráfico)');
}
fs.writeFileSync(path.join(PAGES, 'pages.json'), JSON.stringify(orden, null, 2), 'utf8');
console.log('Total de páginas en el reporte:', orden.pageOrder.length);
