// Agrega al reporte TunkiLodge_BI una página por experimento de BI (EXP-01 a EXP-05).
// Cada página tiene objetivo, indicador, resultado, datos y evidencia en un visual de texto.
// Los identificadores de página y visual son deterministas: volver a ejecutarlo reemplaza las páginas, no las duplica.
// Uso: node bi/powerbi/generar_paginas_experimentos.js
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PAGES = path.join(__dirname, 'TunkiLodge_BI.Report', 'definition', 'pages');
const hex = s => crypto.createHash('sha1').update(s).digest('hex').slice(0, 20);
const RUN = (t, o = {}) => ({ value: t, textStyle: { fontWeight: o.b ? 'bold' : 'normal', fontSize: o.size || '12pt' } });
const PAR = (t, o = {}) => ({ textRuns: [RUN(t, o)] });
const SEP = () => ({ textRuns: [RUN(' ', { size: '6pt' })] });

const EXPS = [
  {
    codigo: 'EXP-01', pagina: 'EXP-01',
    lineas: [
      ['Objetivo: ', 'identificar qué segmentos concentran la no-llegada y si crecieron en 2026.'],
      ['Indicador: ', 'brecha (pp) = % no-llegada del segmento de mayor riesgo − % del de menor riesgo, con % no-llegada = (canceladas + no-show) / reservas × 100. Meta: ≥ 10 pp.'],
      ['Resultado: ', '10.7 pp por zona (14.6 pp en 2026). Cumple.'],
    ],
    datos: ['Datos (2024–2026): zona lejana 15.2 %, extranjero 14.6 %, Lima 8.6 %, cercana 4.5 %; efectivo 13.5 %, tarjeta 8.3 %, transferencia 6.8 %.', 'Solo 2026: zona lejana 21.5 %, efectivo 19.8 %, cercana 6.9 %, transferencia 7.7 %.'],
    evidencia: 'exp01_no_llegada_segmentos.sql (bi/experimentos) y la página 2, Factores de no-llegada.',
  },
  {
    codigo: 'EXP-02', pagina: 'EXP-02',
    lineas: [
      ['Objetivo: ', 'medir cómo crece el tiempo del ETL al aumentar el volumen de estadías.'],
      ['Indicador: ', 'duración total del ETL (s) por lote. Meta: < 5 s con 15 000 estadías y crecimiento casi lineal.'],
      ['Resultado: ', '3.46 s con 15 000 estadías (23/10/2026) y 3.12 s en la réplica del 01/12/2026. Cumple.'],
    ],
    datos: ['Duración por lote (23/10/2026): 500 → 0.67 s; 1 500 → 0.93 s; 3 000 → 1.43 s; 5 000 → 2.52 s; 8 000 → 2.69 s; 9 036 → 2.44 s; 15 000 → 3.46 s.'],
    evidencia: 'experimentos_bi.ps1 y exp02_resumen.txt (bi/experimentos/resultados).',
  },
  {
    codigo: 'EXP-03', pagina: 'EXP-03',
    lineas: [
      ['Objetivo: ', 'comprobar que las reglas de calidad detectan los registros defectuosos y que un error de carga no detiene el ETL.'],
      ['Indicador: ', 'tasa de detección = defectos detectados / defectos inyectados × 100. Meta: 100 %, sin descartar registros válidos.'],
      ['Resultado: ', '14 de 14 defectos detectados (100 %). Cumple.'],
    ],
    datos: ['Datos limpios: 0 registros afectados, 9 036 hechos.', 'Con 8 estadías y 2 consumos defectuosos: 14 registros detectados por 10 reglas; solo llegan registros válidos.', 'Sin consumos.txt: el paso 4 queda en ERROR y los pasos 5 a 8 siguen en OK.'],
    evidencia: 'experimentos_bi.ps1 y exp03_calidad.txt (bi/experimentos/resultados).',
  },
  {
    codigo: 'EXP-04', pagina: 'EXP-04',
    lineas: [
      ['Objetivo: ', 'verificar que Power BI muestra los mismos indicadores que las consultas SQL sobre el datamart.'],
      ['Indicador: ', 'diferencia = valor SQL − valor Power BI, por indicador. Meta: 0 en todos.'],
      ['Resultado: ', '0 en los 7 indicadores comparados. Cumple.'],
    ],
    datos: ['Reservas 2024–2026: 9 036 (SQL y Power BI). Cancelación 6.2 %, no-show 3.4 %.', 'Enero a octubre, 2025 → 2026: 2 909 → 2 179 (−25.1 %); cancelación 5.0 % → 10.0 %; no-show 3.1 % → 4.3 %; ingreso por estadía S/ 705 → S/ 721.'],
    evidencia: 'exp04_indicadores_sql.sql (bi/experimentos) y la página 1, Resumen ejecutivo, con el filtro Año en 2026.',
  },
  {
    codigo: 'EXP-05', pagina: 'EXP-05',
    lineas: [
      ['Objetivo: ', 'medir el efecto de escribir las reglas R08 y R09 con NOT EXISTS en lugar de NOT IN.'],
      ['Indicador: ', 'reducción del paso de calidad (%) = (t NOT IN − t NOT EXISTS) / t NOT IN × 100. Meta: ≥ 50 % con el mismo resultado.'],
      ['Resultado: ', '94 % de reducción (18.23 s → 1.12 s con 9 036 estadías). Cumple.'],
    ],
    datos: ['9 036 estadías: NOT EXISTS 1.12 s; NOT IN 18.23 s.', '15 000 estadías: NOT EXISTS 1.64 s; NOT IN 27.68 s.', 'Ambas variantes dan los mismos registros detectados y los mismos hechos.'],
    evidencia: 'experimentos_bi.ps1 y exp05_resumen.txt (bi/experimentos/resultados).',
  },
];

function paginaDe(e) {
  const id = hex('pagina-' + e.codigo);
  const pagina = {
    $schema: 'https://developer.microsoft.com/json-schemas/fabric/item/report/definition/page/1.3.0/schema.json',
    name: id, displayName: e.pagina, displayOption: 'FitToPage', height: 720, width: 1280,
  };
  const paragraphs = [PAR(e.codigo, { b: true, size: '20pt' }), SEP()];
  for (const [etiqueta, texto] of e.lineas) paragraphs.push({ textRuns: [RUN(etiqueta, { b: true }), RUN(texto)] }, SEP());
  paragraphs.push(PAR('Datos', { b: true }));
  for (const d of e.datos) paragraphs.push(PAR('• ' + d));
  paragraphs.push(SEP(), { textRuns: [RUN('Evidencia: ', { b: true }), RUN(e.evidencia)] });
  const visual = {
    $schema: 'https://developer.microsoft.com/json-schemas/fabric/item/report/definition/visualContainer/1.3.0/schema.json',
    name: hex('visual-' + e.codigo),
    position: { x: 20, y: 20, z: 1000, width: 1240, height: 680, tabOrder: 1000 },
    visual: { visualType: 'textbox', objects: { general: [{ properties: { paragraphs } }] } },
  };
  return { id, pagina, visual };
}

const orden = JSON.parse(fs.readFileSync(path.join(PAGES, 'pages.json'), 'utf8'));
for (const e of EXPS) {
  const { id, pagina, visual } = paginaDe(e);
  const carpeta = path.join(PAGES, id);
  fs.mkdirSync(path.join(carpeta, 'visuals', visual.name), { recursive: true });
  fs.writeFileSync(path.join(carpeta, 'page.json'), JSON.stringify(pagina, null, 2), 'utf8');
  fs.writeFileSync(path.join(carpeta, 'visuals', visual.name, 'visual.json'), JSON.stringify(visual, null, 2), 'utf8');
  if (!orden.pageOrder.includes(id)) orden.pageOrder.push(id);
  console.log('Página', e.pagina, '→', id);
}
fs.writeFileSync(path.join(PAGES, 'pages.json'), JSON.stringify(orden, null, 2), 'utf8');
console.log('Total de páginas en el reporte:', orden.pageOrder.length);
