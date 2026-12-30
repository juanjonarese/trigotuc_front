import { escapeHtml } from "../escapeHtml";
import { formatearFechaLocal } from "../dateUtils";
import { imprimirHtml } from "../imprimirHtml";

/**
 * Papeles de la cuenta corriente de Forratuc (2026-12-04, observaciones del cliente):
 *   · RESUMEN DE CUENTA de un cliente, en dos versiones: con los MOVIMIENTOS
 *     (debe, haber y saldo, opcional entre dos fechas, con el saldo anterior) o
 *     solo los COMPROBANTES PENDIENTES (con vencimiento y días de atraso);
 *   · INFORME DE CLIENTES EN MORA.
 * Los datos ya vienen calculados del back (la pantalla no suma por su cuenta).
 */

const pesos = (n) =>
  new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS" }).format(Number(n || 0));
// Debe y Haber CONTABLES (20/12, pedido del cliente: "lo que vende la empresa va al debe
// y las cobranzas al haber"; deshace la vuelta del 18/12 y el saldo en negativo del 12/12).
// El saldo es debe − haber: la deuda en POSITIVO y el saldo a favor con signo NEGATIVO
// (21/12, pedido del usuario; del 20/12 al 21/12 decía "a favor").
export const saldoTexto = (n) => pesos(Math.abs(n || 0) > 0.005 ? n : 0);
// En el papel y el Excel el saldo lleva el color de su signo (21/12): positivo verde, negativo rojo.
const claseSaldo = (n) => (n > 0.005 ? "debe" : n < -0.005 ? "haber" : "");
// El comprobante, solo con su SIGLA y número (21/12, pedido del usuario: "no el resto de textos").
// Los números que ya traen la sigla (REC-, RCA-, OCF-, OCP-, CMP-…) van tal cual.
const SIGLAS = { Presupuesto: "PRE", Remito: "REM", Recibo: "REC", "Saldo a favor": "SAF", "Orden de carga": "OCF", "Orden de pollitos": "OCP", "Compensación": "CMP", "Devolución": "NC" };
export const siglaComprobante = (m) => {
  const numero = String(m.numero || "");
  if (/^[A-ZÁÉÍÓÚÑ]{2,}/i.test(numero)) return numero;
  const concepto = m.concepto || (m.tipo === "presupuesto" ? "Presupuesto" : m.tipo === "comprobante" ? "Remito"
    : m.documento?.origen === "saldo_inicial" ? "Saldo a favor" : "Recibo");
  return `${SIGLAS[concepto] || concepto} ${numero}`.trim();
};
export const debeVista = (m) => m.debe || 0;
export const haberVista = (m) => m.haber || 0;
export const conSigno = (n) => (n ? pesos(n) : "");
const fecha = (d) => (d ? formatearFechaLocal(d) : "—");
const dia = (d) => new Date(d).toISOString().slice(0, 10);

const ESTILOS = `
  @page { size: A4; margin: 12mm 12mm; }
  * { box-sizing: border-box; }
  body { font-family: Arial, Helvetica, sans-serif; color: #111; margin: 0; font-size: 9.5pt; }
  header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #000; padding-bottom: 3mm; margin-bottom: 4mm; }
  .marca { font-size: 16pt; font-weight: bold; }
  .titulo { font-size: 11pt; font-weight: bold; margin-top: 1mm; letter-spacing: .5px; }
  .datos { text-align: right; font-size: 9pt; line-height: 1.5; }
  .cliente { border: 1px solid #999; padding: 2.5mm 3mm; margin-bottom: 4mm; line-height: 1.5; }
  table { width: 100%; border-collapse: collapse; }
  th { background: #eee; text-align: left; font-size: 8.5pt; border-bottom: 1px solid #000; padding: 1.5mm 2mm; }
  td { border-bottom: 1px solid #ddd; padding: 1.4mm 2mm; vertical-align: top; }
  .num { text-align: right; white-space: nowrap; }
  .total td { font-weight: bold; border-top: 2px solid #000; border-bottom: 0; }
  .anterior td { font-style: italic; color: #444; }
  .gris { color: #666; }
  .rojo { color: #b00000; font-weight: bold; }
  .debe { color: #15803d; }
  .haber { color: #b00000; }
  .badge { display: inline-block; border: 1px solid #b00000; color: #b00000; font-size: 7.5pt; padding: 0 1.5mm; border-radius: 2mm; }
  .nota { margin-top: 4mm; font-size: 8pt; color: #555; }
  .cli td { background: #f6f6f6; font-weight: bold; border-top: 1px solid #999; }
`;

const documento = (titulo, cuerpo) => `<!DOCTYPE html>
<html lang="es"><head><meta charset="utf-8"/><title>${escapeHtml(titulo)}</title><style>${ESTILOS}</style></head>
<body>${cuerpo}</body></html>`;

const encabezado = (titulo, extra = "", marca = "FORRATUC") => {
  const ahora = new Date().toLocaleString("es-AR", { dateStyle: "short", timeStyle: "short" });
  return `<header>
    <div><div class="marca">${escapeHtml(marca)}</div><div class="titulo">${escapeHtml(titulo)}</div></div>
    <div class="datos">${extra}<div><strong>Impreso:</strong> ${escapeHtml(ahora)}</div></div>
  </header>`;
};

const bloqueCliente = (cuenta) => {
  const c = cuenta.cliente || {};
  const linea2 = [c.cuit && `CUIT ${c.cuit}`, c.telefono && `Tel. ${c.telefono}`].filter(Boolean).join(" · ");
  const domicilio = [c.direccion, c.localidad].filter(Boolean).join(", ");
  const credito = [
    cuenta.plazoPago != null ? `Plazo de pago: ${cuenta.plazoPago} días` : null,
    cuenta.tope != null ? `Límite de crédito: ${pesos(cuenta.tope)}` : null,
  ].filter(Boolean).join(" · ");
  return `<div class="cliente">
    <div><strong>${escapeHtml(c.razonSocial || "")}</strong></div>
    ${linea2 ? `<div>${escapeHtml(linea2)}</div>` : ""}
    ${domicilio ? `<div>${escapeHtml(domicilio)}</div>` : ""}
    ${credito ? `<div class="gris">${escapeHtml(credito)}</div>` : ""}
  </div>`;
};

/**
 * Los movimientos entre `desde` y `hasta` ("AAAA-MM-DD", opcionales) y el saldo
 * anterior (el que dejó el último movimiento antes de `desde`). Lo usan el papel
 * y el Excel.
 */
export const movimientosDelPeriodo = (cuenta, { desde, hasta } = {}) => {
  const todos = cuenta.movimientos || [];
  const antes = desde ? todos.filter((m) => dia(m.fecha) < desde) : [];
  const saldoAnterior = antes.length ? antes[antes.length - 1].saldo : 0;
  const movimientos = todos.filter((m) => (!desde || dia(m.fecha) >= desde) && (!hasta || dia(m.fecha) <= hasta));
  const saldoFinal = movimientos.length ? movimientos[movimientos.length - 1].saldo : saldoAnterior;
  return { saldoAnterior, movimientos, saldoFinal };
};

// La cuenta UNIFICADA del grupo (2026-12-11) lo usa también: pasa `marca` (el
// nombre de arriba del papel) y cada movimiento trae su `concepto` y su empresa.
export const imprimirResumenCuenta = (cuenta, { modo = "movimientos", desde, hasta, detalle = () => "", marca = "FORRATUC" } = {}) => {
  let cuerpo;
  if (modo === "pendientes") {
    const pend = [...(cuenta.pendientes || [])].sort((a, b) => new Date(a.fecha) - new Date(b.fecha));
    const total = pend.reduce((a, p) => a + p.pendiente, 0);
    const vencido = pend.filter((p) => p.diasAtraso > 0).reduce((a, p) => a + p.pendiente, 0);
    const filas = pend.map((p) => `<tr>
      <td>${escapeHtml(fecha(p.fecha))}</td>
      <td>${escapeHtml(p.numero)}</td>
      <td>${escapeHtml(p.vencimiento ? fecha(p.vencimiento) : "—")}</td>
      <td class="num">${p.diasAtraso > 0 ? `<span class="rojo">${p.diasAtraso}</span>` : p.diasAtraso != null ? "al día" : `${p.antiguedad} días`}</td>
      <td class="num">${pesos(p.total)}</td>
      <td class="num">${p.pagado ? pesos(p.pagado) : ""}</td>
      <td class="num"><strong>${pesos(p.pendiente)}</strong></td>
    </tr>`).join("");
    cuerpo = `${encabezado("RESUMEN DE CUENTA — COMPROBANTES PENDIENTES", "", marca)}
      ${bloqueCliente(cuenta)}
      <table>
        <thead><tr><th>Fecha</th><th>Comprobante</th><th>Vence</th><th class="num">Atraso (días)</th>
          <th class="num">Importe</th><th class="num">Pagado</th><th class="num">Pendiente</th></tr></thead>
        <tbody>
          ${filas || `<tr><td colspan="7" class="gris">No tiene comprobantes pendientes.</td></tr>`}
          <tr class="total"><td colspan="6">Total pendiente${vencido > 0 ? ` <span class="gris">(vencido ${pesos(vencido)})</span>` : ""}</td><td class="num">${pesos(total)}</td></tr>
        </tbody>
      </table>
      ${cuenta.saldoAFavor > 0 ? `<div class="nota">Tiene ${pesos(cuenta.saldoAFavor)} a cuenta (saldo a favor).</div>` : ""}
      <div class="nota">Saldo de la cuenta: <strong>${saldoTexto(cuenta.saldo)}</strong>.${cuenta.plazoPago == null ? " Sin plazo de pago cargado: la columna de atraso muestra los días desde el comprobante." : ""}</div>`;
  } else {
    const { saldoAnterior, movimientos, saldoFinal } = movimientosDelPeriodo(cuenta, { desde, hasta });
    const periodo = desde || hasta
      ? `<div><strong>Período:</strong> ${escapeHtml(desde ? fecha(`${desde}T12:00:00Z`) : "inicio")} al ${escapeHtml(hasta ? fecha(`${hasta}T12:00:00Z`) : "hoy")}</div>`
      : "";
    const totDebe = movimientos.reduce((a, m) => a + debeVista(m), 0);
    const totHaber = movimientos.reduce((a, m) => a + haberVista(m), 0);
    const filas = movimientos.map((m) => `<tr>
      <td>${escapeHtml(fecha(m.fecha))}</td>
      <td style="white-space:nowrap">${escapeHtml(siglaComprobante(m))}</td>
      <td class="gris">${escapeHtml(detalle(m) || "")}</td>
      <td class="num debe">${conSigno(debeVista(m))}</td>
      <td class="num haber">${conSigno(haberVista(m))}</td>
      <td class="num ${claseSaldo(m.saldo)}"><strong>${saldoTexto(m.saldo)}</strong></td>
    </tr>`).join("");
    cuerpo = `${encabezado("RESUMEN DE CUENTA — MOVIMIENTOS", periodo, marca)}
      ${bloqueCliente(cuenta)}
      <table>
        <thead><tr><th>Fecha</th><th>Comprobante</th><th>Detalle</th><th class="num">Debe</th><th class="num">Haber</th><th class="num">Saldo</th></tr></thead>
        <tbody>
          ${desde ? `<tr class="anterior"><td colspan="5">Saldo anterior</td><td class="num ${claseSaldo(saldoAnterior)}">${saldoTexto(saldoAnterior)}</td></tr>` : ""}
          ${filas || `<tr><td colspan="6" class="gris">Sin movimientos en el período.</td></tr>`}
          <tr class="total"><td colspan="3">Totales del período</td><td class="num debe">${conSigno(totDebe)}</td><td class="num haber">${conSigno(totHaber)}</td><td class="num ${claseSaldo(saldoFinal)}">${saldoTexto(saldoFinal)}</td></tr>
        </tbody>
      </table>
      <div class="nota">Debe: lo vendido; Haber: lo cobrado. Saldo: lo que el cliente debe. Saldo de la cuenta hoy: <strong>${saldoTexto(cuenta.saldo)}</strong>.</div>`;
  }
  imprimirHtml(documento(`Resumen de cuenta ${cuenta.cliente?.razonSocial || ""}`, `<div>${cuerpo}</div>`));
};

export const imprimirInformeMora = (clientes, { diasGracia = 7, filtro = "" } = {}) => {
  const filas = clientes.map((c) => `
    <tr class="cli">
      <td colspan="2">${escapeHtml(c.razonSocial)} ${c.bloqueado ? '<span class="badge">BLOQUEADO</span>' : ""}
        <span class="gris" style="font-weight:normal">${escapeHtml([c.celular, c.sinPlazo ? "sin plazo" : `plazo ${c.plazoPago} días`, c.tope != null ? `límite ${pesos(c.tope)}` : null].filter(Boolean).join(" · "))}</span></td>
      <td class="num">${c.atrasoMax > 0 ? `${c.atrasoMax} días` : c.sinPlazo ? `${c.antiguedadMax} días*` : "al día"}</td>
      <td class="num">${pesos(c.vencido)}</td>
      <td class="num">${saldoTexto(c.saldo)}</td>
    </tr>
    ${(c.pendientes || []).map((p) => `<tr>
      <td class="gris">${escapeHtml(fecha(p.fecha))} · ${escapeHtml(p.numero)}</td>
      <td class="gris">${p.vencimiento ? `vence ${escapeHtml(fecha(p.vencimiento))}` : ""}</td>
      <td class="num ${p.diasAtraso > diasGracia ? "rojo" : ""}">${p.diasAtraso > 0 ? `${p.diasAtraso} días` : ""}</td>
      <td class="num">${p.diasAtraso > 0 ? pesos(p.pendiente) : ""}</td>
      <td class="num">${pesos(p.pendiente)}</td>
    </tr>`).join("")}`).join("");
  const totVencido = clientes.reduce((a, c) => a + c.vencido, 0);
  const totSaldo = clientes.reduce((a, c) => a + c.saldo, 0);
  const cuerpo = `${encabezado("INFORME DE CLIENTES EN MORA", filtro ? `<div><strong>Filtro:</strong> ${escapeHtml(filtro)}</div>` : "")}
    <table>
      <thead><tr><th colspan="2">Cliente / comprobante</th><th class="num">Atraso</th><th class="num">Vencido</th><th class="num">Saldo</th></tr></thead>
      <tbody>
        ${filas || `<tr><td colspan="5" class="gris">No hay clientes con deuda.</td></tr>`}
        <tr class="total"><td colspan="3">Total (${clientes.length} clientes)</td><td class="num">${pesos(totVencido)}</td><td class="num">${saldoTexto(totSaldo)}</td></tr>
      </tbody>
    </table>
    <div class="nota">Cada comprobante vence a su fecha + el plazo de pago del cliente. Con algo vencido hace más de ${diasGracia} días
      (o pasado el límite de crédito) el cliente queda BLOQUEADO para la cuenta corriente.
      * Sin plazo cargado: días desde el comprobante más viejo (no se controla la mora).</div>`;
  imprimirHtml(documento("Clientes en mora", `<div>${cuerpo}</div>`));
};
