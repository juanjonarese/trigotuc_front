import { escapeHtml } from "../escapeHtml";
import { formatearFechaLocal } from "../dateUtils";
import { imprimirHtml } from "../imprimirHtml";

// Roturas y devoluciones (2026-12-30): textos y papel del informe.
export const GRUPOS_DEVOLUCION = [
  { key: "forrajeria", etiqueta: "Forrajería" },
  { key: "clientes", etiqueta: "Clientes" },
];
const UNIDADES = { bolsa: ["bolsa", "bolsas"], unidad: ["unidad", "unidades"], caja: ["caja", "cajas"], maple: ["maple", "maples"], kg: ["kg", "kg"] };
export const conUnidad = (n, unidad) => {
  const [uno, varios] = UNIDADES[unidad] || [unidad, unidad];
  return `${Number(n || 0).toLocaleString("es-AR")} ${n === 1 ? uno : varios}`;
};
// { bolsa: 10, kg: 5 } → "10 bolsas + 5 kg"
export const cantidades = (porUnidad = {}) =>
  Object.entries(porUnidad).map(([u, n]) => conUnidad(n, u)).join(" + ") || "nada";

const dia = (f) => f.split("-").reverse().join("/");
const bloque = (titulo, g, esCliente) => `
  <h2>${titulo} — ${escapeHtml(cantidades(g.total))}</h2>
  ${!g.detalle.length ? "<p>Nada cargado entre esas fechas.</p>" : `
  <table>
    <thead><tr><th>Producto</th>${g.porCausa.map((c) => `<th class="num">${escapeHtml(c.etiqueta)}</th>`).join("")}<th class="num">Total</th></tr></thead>
    <tbody>
      ${g.porProducto.map((p) => `<tr><td>${escapeHtml(p.nombre)}</td>${g.porCausa.map((c) => `<td class="num">${p.porCausa[c.key] ? p.porCausa[c.key].toLocaleString("es-AR") : ""}</td>`).join("")}<td class="num"><strong>${escapeHtml(conUnidad(p.total, p.unidad))}</strong></td></tr>`).join("")}
      <tr class="total"><td>Total</td>${g.porCausa.map((c) => `<td class="num">${escapeHtml(cantidades(c.cantidades))}</td>`).join("")}<td class="num">${escapeHtml(cantidades(g.total))}</td></tr>
    </tbody>
  </table>
  <table>
    <thead><tr><th>Fecha</th><th>${esCliente ? "Presupuesto" : "Ajuste"}</th>${esCliente ? "<th>Cliente</th>" : ""}<th>Producto</th><th class="num">Cantidad</th><th>Causa</th></tr></thead>
    <tbody>${g.detalle.map((d) => `<tr><td>${formatearFechaLocal(d.fecha)}</td><td>${escapeHtml(d.comprobante)}</td>${esCliente ? `<td>${escapeHtml(d.cliente)}</td>` : ""}<td>${escapeHtml(d.nombre)}</td><td class="num">${escapeHtml(conUnidad(d.cantidad, d.unidad))}</td><td>${escapeHtml([d.causaEtiqueta, d.detalle].filter(Boolean).join(" — "))}</td></tr>`).join("")}</tbody>
  </table>`}`;

export const imprimirDevoluciones = (datos) => imprimirHtml(`<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><title>Roturas y devoluciones</title><style>
  @page { size: A4; margin: 12mm; }
  body { font-family: Arial, Helvetica, sans-serif; font-size: 9pt; color: #111; margin: 0; }
  h1 { font-size: 14pt; margin: 0 0 1mm; } h2 { font-size: 11pt; margin: 6mm 0 2mm; border-bottom: 1px solid #000; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 4mm; }
  th { background: #eee; text-align: left; } th, td { border-bottom: 1px solid #ddd; padding: 1.2mm 1.5mm; vertical-align: top; }
  tr { break-inside: avoid; } .num { text-align: right; } .total td { font-weight: bold; border-top: 1.5px solid #000; }
</style></head><body>
  <h1>FORRATUC — Roturas y devoluciones</h1>
  <div>Del ${dia(datos.desde)} al ${dia(datos.hasta)}</div>
  ${bloque("Forrajería", datos.forrajeria, false)}
  ${bloque("Clientes", datos.clientes, true)}
</body></html>`);
