import { escapeHtml } from "../escapeHtml";
import { formatearFechaLocal } from "../dateUtils";
import { imprimirHtml } from "../imprimirHtml";

/**
 * Reparto en camión de Forratuc (2026-12-06, punto 13 del cliente). El resumen
 * va en DOS cuerpos (lo que pidió el cliente):
 *   1. cliente por cliente, en el orden del recorrido, con lo que lleva cada uno
 *      (para que el camionero acomode la carga según el recorrido);
 *   2. la carga junta por producto ("20 parrillero, 15 bovino iniciador…").
 * `reparto` = lo que devuelve /repartos-forratuc (paradas + totales).
 */
const fmt = (n) => Number(n || 0).toLocaleString("es-AR", { maximumFractionDigits: 3 });
const pesos = (n) => new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS" }).format(Number(n || 0));
const cantidad = (l) => `${fmt(l.cantidad)} ${l.unidad || ""}`.trim();
const vivas = (r) => (r.paradas || []).filter((p) => !p.anulado);

/** El texto para el WhatsApp del camionero. */
export const mensajeCamionero = (r) => {
  const cab = [
    `*Reparto ${r.numero}* — ${formatearFechaLocal(r.fecha)}`,
    [r.patente && `Camión ${r.patente}`, r.chofer && `Chofer ${r.chofer}`].filter(Boolean).join(" · "),
  ].filter(Boolean);
  const paradas = vivas(r).map((p, i) => [
    `*${i + 1}. ${p.clienteNombre}*`,
    [p.domicilio, p.telefono && `Tel. ${p.telefono}`].filter(Boolean).join(" · "),
    ...p.lineas.map((l) => `   • ${cantidad(l)} ${l.descripcion}`),
    `   Presupuesto ${p.numero} · ${p.condicion}`,
  ].filter(Boolean).join("\n"));
  const totales = (r.totales || []).map((t) => `• ${cantidad(t)} ${t.descripcion}`);
  return [
    ...cab,
    "",
    "*1) CLIENTES Y LO QUE LLEVA CADA UNO*",
    paradas.join("\n\n"),
    "",
    "*2) CARGA TOTAL POR PRODUCTO*",
    ...totales,
    r.observaciones ? `\nObs.: ${r.observaciones}` : "",
  ].join("\n").trim();
};

const ESTILOS = `
  @page { size: A4; margin: 0; }
  * { box-sizing: border-box; }
  body { font-family: Arial, Helvetica, sans-serif; color: #000; margin: 0; font-size: 9.5pt; }
  .hoja { padding: 11mm 13mm; }
  header { display: flex; justify-content: space-between; align-items: flex-end;
           border-bottom: 2px solid #000; padding-bottom: 2mm; margin-bottom: 4mm; }
  .marca { font-size: 16pt; font-weight: bold; letter-spacing: 1px; }
  .titulo { font-size: 13pt; font-weight: bold; letter-spacing: 1px; text-align: right; }
  .datos { text-align: right; font-size: 9.5pt; line-height: 1.4; }
  h2 { font-size: 10.5pt; margin: 5mm 0 1.5mm; letter-spacing: 1px; }
  table { width: 100%; border-collapse: collapse; }
  th, td { border: 1px solid #000; padding: 1.2mm 1.8mm; vertical-align: top; }
  th { font-size: 8pt; background: #eee; text-align: left; }
  .num { text-align: right; white-space: nowrap; }
  .gris { color: #555; font-size: 8.5pt; }
  .parada td { border-top: 2px solid #000; }
  .firmas { display: flex; gap: 15mm; margin-top: 16mm; }
  .firma { flex: 1; border-top: 1px solid #000; padding-top: 1mm; text-align: center; font-size: 8.5pt; }
  .sello { color: #b00; font-weight: bold; }
`;

/** La orden para el depósito (y copia para el chofer): el total arriba y el detalle por cliente. */
export const imprimirReparto = (r) => {
  const paradas = vivas(r);
  const depositos = (r.depositos || []).map((d) => d.etiqueta).join(", ");
  const html = `<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"/>
  <title>Reparto ${escapeHtml(r.numero)}</title><style>${ESTILOS}</style></head><body><div class="hoja">
    <header>
      <div><div class="marca">FORRATUC</div><div class="gris">Orden de carga del reparto</div></div>
      <div class="datos">
        <div class="titulo">REPARTO ${escapeHtml(r.numero)}</div>
        ${formatearFechaLocal(r.fecha)}${r.estado === "anulado" ? ` · <span class="sello">ANULADO</span>` : ""}<br/>
        ${[r.patente && `Camión ${escapeHtml(r.patente)}`, r.chofer && `Chofer ${escapeHtml(r.chofer)}`].filter(Boolean).join(" · ")}
        ${depositos ? `<br/>Sale de: ${escapeHtml(depositos)}` : ""}
      </div>
    </header>

    <h2>CARGA TOTAL POR PRODUCTO</h2>
    <table>
      <thead><tr><th>Código</th><th>Producto</th><th class="num">Cantidad</th><th class="num">Clientes</th></tr></thead>
      <tbody>${(r.totales || []).map((t) => `<tr><td>${escapeHtml(t.codigo || "")}</td><td>${escapeHtml(t.descripcion)}</td>
        <td class="num"><strong>${escapeHtml(cantidad(t))}</strong></td><td class="num">${t.clientes}</td></tr>`).join("")}</tbody>
    </table>

    <h2>CLIENTES (EN EL ORDEN DEL RECORRIDO)</h2>
    <table>
      <thead><tr><th style="width:6mm">#</th><th>Cliente</th><th>Lleva</th><th class="num">Importe</th></tr></thead>
      <tbody>${paradas.map((p, i) => `<tr class="parada">
        <td>${i + 1}</td>
        <td><strong>${escapeHtml(p.clienteNombre)}</strong><br/><span class="gris">${escapeHtml([p.domicilio, p.telefono && `Tel. ${p.telefono}`].filter(Boolean).join(" · "))}</span>
          <br/><span class="gris">Presupuesto ${escapeHtml(p.numero)} · ${escapeHtml(p.condicion)}</span></td>
        <td>${p.lineas.map((l) => `${escapeHtml(cantidad(l))} ${escapeHtml(l.descripcion)}`).join("<br/>")}</td>
        <td class="num">${pesos(p.total)}</td></tr>`).join("")}</tbody>
    </table>
    ${r.observaciones ? `<p><strong>Observaciones:</strong> ${escapeHtml(r.observaciones)}</p>` : ""}
    ${r.observacionesCarga ? `<p><strong>Carga:</strong> ${escapeHtml(r.observacionesCarga)}</p>` : ""}
    <div class="firmas"><div class="firma">Preparó (depósito)</div><div class="firma">Recibió (chofer)</div></div>
  </div></body></html>`;
  imprimirHtml(html);
};
