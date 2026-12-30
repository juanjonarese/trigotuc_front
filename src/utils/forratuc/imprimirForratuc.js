import { escapeHtml } from "../escapeHtml";
import { CONDICIONES_IVA } from "../clientes";
import { formatearFechaLocal } from "../dateUtils";
import { imprimirHtml } from "../imprimirHtml";
import { seccionesConteo } from "./conteoStock";
import { textoDelta, unidadCorta, fechaMovimiento } from "./historialStock";

/**
 * Papeles de Forratuc (2026-10-21):
 *   · el PRESUPUESTO, con el que el cliente retira la mercadería;
 *   · el RECIBO del cobro de cuenta corriente;
 *   · la RENDICIÓN Y CIERRE DE CAJA (2026-10-29), que se entrega con la plata.
 *
 * Presupuesto y recibo van POR DUPLICADO y, desde el 2026-10-29 (observaciones
 * del cliente), las DOS COPIAS EN UNA SOLA HOJA A4: media hoja cada una, con
 * una línea de corte. Si los renglones no entran en media hoja, cada copia va
 * en su hoja (mejor eso que cortar el detalle).
 *
 * Desde el 2026-11-18 (pedido del cliente) una copia dice ORIGINAL y la otra
 * DUPLICADO, las dos con la firma.
 *
 * Observaciones del cliente sobre el presupuesto (2026-10-29): sin "Orden de
 * retiro", sin "Original — Cliente" y sin "Presentar presupuesto para retirar
 * mercadería"; sin recuadro de condición de pago, en su lugar la línea
 * "Condiciones de pago: …" y la leyenda de validez; con el OPERADOR y el
 * DEPÓSITO del que sale el alimento.
 *
 * ⚠️ Forratuc NO factura (decisión del usuario, 2026-10-16): por eso cada copia
 * dice "Documento no válido como factura" y no lleva CAI, ni código de barras,
 * ni tipo de comprobante. Generar esos datos acá sería fabricar un comprobante
 * fiscal.
 */

// Datos del local. ⚠️ PENDIENTE: dirección, teléfono y CUIT de Forratuc —
// todavía no los tenemos; se completan solo acá. Lo que esté vacío no se imprime.
const EMISOR = {
  razonSocial: "FORRATUC",
  subtitulo:   "Local de venta al público",
  direccion:   "",
  localidad:   "",
  telefono:    "",
  cuit:        "",
};

// Hasta cuántos renglones entran en media hoja.
const RENGLONES_MEDIA_HOJA = 8;

const fmt = (n) =>
  new Intl.NumberFormat("es-AR", { minimumFractionDigits: 0, maximumFractionDigits: 2 }).format(Number(n || 0));
const pesos = (n) =>
  new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS" }).format(Number(n || 0));

const UNIDAD_PRECIO = { kg: "kg", maple: "maple", bandeja: "bandeja", pollito: "u.", bolsa: "bolsa", cajon: "cajón", caja: "caja", unidad: "u." };
const DEPOSITOS = {
  planta: "Depósito Producción",
  forrajeria: "Depósito Forrajería",
  carbonato: "Depósito Carbonato",
};
// De qué cámara salió el pollo (2026-11-02).
// La cámara "trigotuc" está en la forrajería: en Forratuc se llama así (2026-11-02).
const CAMARAS = { trigotuc: "Cámara Forrajería", "cañete": "Cámara Cañete" };

// "Mercado Pago — op. 123"
const detallePago = (p, medios) => {
  const nombre = medios.find((m) => m.key === p.medio)?.etiqueta || p.medio;
  const partes = [];
  if (p.banco) partes.push(p.banco);
  if (p.serie) partes.push(`serie ${p.serie}`);
  if (p.numero) partes.push(`N° ${p.numero}`);
  if (p.fechaEmision) partes.push(`emisión ${formatearFechaLocal(p.fechaEmision)}`);
  if (p.fechaCobro) partes.push(`cobro ${formatearFechaLocal(p.fechaCobro)}`);
  if (p.librador) partes.push(`librador ${p.librador}`);
  if (p.cuotas) partes.push(`${p.cuotas} ${p.cuotas === 1 ? "cuota" : "cuotas"}`);
  if (p.operacion) partes.push(`op. ${p.operacion}`);
  return `${escapeHtml(nombre)}${partes.length ? ` <span class="gris">— ${escapeHtml(partes.join(", "))}</span>` : ""}`;
};

const tablaPagos = (pagos, medios) => `
  <table class="pagos">
    ${pagos.map((p) => `<tr><td>${detallePago(p, medios)}</td><td class="num">${pesos(p.importe)}</td></tr>`).join("")}
  </table>`;

const operadorDe = (d) => d.registradoPor?.nombreUsuario || "";

const encabezado = (titulo, subtitulo, d, emisor = EMISOR) => {
  const datosEmisor = [emisor.direccion, emisor.localidad, emisor.telefono && `Tel. ${emisor.telefono}`]
    .filter(Boolean)
    .map(escapeHtml)
    .join(" · ");
  const operador = operadorDe(d);
  return `
    <header>
      <div class="emisor">
        <div class="marca">${escapeHtml(emisor.razonSocial)}</div>
        <div class="sub">${escapeHtml(emisor.subtitulo)}</div>
        ${datosEmisor ? `<div class="dir">${datosEmisor}</div>` : ""}
        ${emisor.cuit ? `<div class="dir">CUIT ${escapeHtml(emisor.cuit)}</div>` : ""}
      </div>
      <div class="doc">
        <div class="titulo">${titulo}</div>
        <div class="noval">Documento no válido como factura</div>
        ${subtitulo ? `<div class="interno">${subtitulo}</div>` : ""}
        <div class="numero">N° ${escapeHtml(d.numero)}</div>
        <div class="fecha"><span>Fecha</span> ${escapeHtml(formatearFechaLocal(d.fecha))}</div>
        ${operador ? `<div class="fecha"><span>Operador</span> ${escapeHtml(operador)}</div>` : ""}
      </div>
    </header>`;
};

const etiquetaIva = (k) => CONDICIONES_IVA.find((c) => c.key === k)?.etiqueta || k;

const bloqueCliente = (d) => {
  const extra = [
    d.clienteCuit && `<span><strong>CUIT:</strong> ${escapeHtml(d.clienteCuit)}</span>`,
    d.clienteCondicionIva && `<span><strong>IVA:</strong> ${escapeHtml(etiquetaIva(d.clienteCondicionIva))}</span>`,
    d.clienteDomicilio && `<span><strong>Domicilio:</strong> ${escapeHtml(d.clienteDomicilio)}</span>`,
    d.clienteTelefono && `<span><strong>Tel.:</strong> ${escapeHtml(d.clienteTelefono)}</span>`,
  ].filter(Boolean).join("");
  // Emitido a otra razón social del cliente (14/12): se aclara de quién es la cuenta.
  const titular = d.clienteTitular && d.clienteTitular !== d.clienteNombre
    ? ` <span class="extra">(cliente ${escapeHtml(d.clienteTitular)})</span>` : "";
  return `<section class="cliente"><div><strong>Cliente:</strong> ${escapeHtml(d.clienteNombre)}${titular}</div>${extra ? `<div class="extra">${extra}</div>` : ""}</section>`;
};

const ESTILOS = `
  /* Margen en la hoja, no en @page: ver imprimirRemitoAlimento.js. */
  @page { size: A4; margin: 0; }
  * { box-sizing: border-box; }
  body { font-family: Arial, Helvetica, sans-serif; color: #000; margin: 0; font-size: 10pt; }
  .hoja { page-break-after: always; }
  .hoja:last-child { page-break-after: auto; }
  table tr { break-inside: avoid; }

  /* Una copia: media hoja A4 (297 / 2), o la hoja entera si no entra. */
  .copia { position: relative; padding: 9mm 13mm 7mm; overflow: hidden; }
  .media .copia { height: 148.5mm; }
  .media .copia + .copia { border-top: 1px dashed #777; }

  header { display: flex; justify-content: space-between; gap: 8mm;
           border-bottom: 2px solid #000; padding-bottom: 2.5mm; margin-bottom: 2.5mm; }
  .marca { font-size: 17pt; font-weight: bold; letter-spacing: 1px; }
  .sub { font-size: 8.5pt; margin-bottom: 1mm; }
  .dir { font-size: 8pt; line-height: 1.3; }
  .doc { text-align: right; }
  .titulo { font-size: 14pt; font-weight: bold; letter-spacing: 2px; }
  .noval { font-size: 7.5pt; font-style: italic; }
  .interno { font-size: 9pt; font-weight: bold; letter-spacing: 1.5px; margin-top: .5mm; }
  .numero { font-size: 12pt; font-weight: bold; margin: 1mm 0; }
  .fecha { font-size: 9.5pt; }
  .fecha span { font-size: 8pt; margin-right: 2mm; }

  .cliente { border: 1px solid #000; padding: 1.8mm 2.5mm; margin-bottom: 2.5mm; line-height: 1.4; }
  .cliente .extra { font-size: 8.5pt; display: flex; flex-wrap: wrap; gap: 0 5mm; }

  table.detalle { width: 100%; border-collapse: collapse; }
  table.detalle th { border-bottom: 1.5px solid #000; font-size: 8pt; padding: 1.2mm 1.5mm; text-align: left; }
  table.detalle td { border-bottom: 1px solid #bbb; padding: 1.2mm 1.5mm; vertical-align: top; }
  .cant { width: 24mm; }
  .cod { width: 16mm; }
  .num { text-align: right !important; white-space: nowrap; width: 30mm; }
  .gris { color: #555; font-size: 8pt; }

  .total { text-align: right; font-size: 12pt; margin-top: 2mm; padding-top: 1.5mm; border-top: 2px solid #000; }
  .total span { font-size: 9pt; margin-right: 4mm; letter-spacing: 1px; }

  .condicion { margin-top: 2mm; font-size: 10pt; }
  .pago { margin-top: 2.5mm; border: 1px solid #000; padding: 2mm 2.5mm; font-size: 9.5pt; }
  table.pagos { width: 100%; border-collapse: collapse; }
  table.pagos td { padding: .8mm 0; border-bottom: 1px dotted #999; }
  table.pagos tr:last-child td { border-bottom: 0; }

  .obs { margin-top: 2mm; font-size: 9pt; }
  footer { margin-top: 5mm; }
  .leyenda { font-size: 8.5pt; font-style: italic; margin-bottom: 9mm; }
  .firmas { display: flex; justify-content: space-between; gap: 15mm; }
  .firma { flex: 1; border-top: 1px solid #000; padding-top: 1mm; text-align: center; font-size: 8pt; }

  .sello { position: absolute; top: 50%; left: 50%; transform: translate(-50%, -50%) rotate(-20deg);
           font-size: 48pt; font-weight: bold; color: rgba(200, 0, 0, .25);
           border: 5px solid rgba(200, 0, 0, .25); padding: 1mm 6mm; pointer-events: none; }
`;

const documento = (titulo, cuerpo, estilos = ESTILOS) => `
<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="utf-8"/>
  <title>${escapeHtml(titulo)}</title>
  <style>${estilos}</style>
</head>
<body>${cuerpo}</body>
</html>`;

// Las dos copias: en una sola hoja si entran, si no una por hoja. La segunda
// puede ser distinta (el presupuesto: "ORIGINAL" / "DUPLICADO").
const duplicado = (copia, entraEnMedia, segunda = copia) =>
  entraEnMedia
    ? `<div class="hoja media">${copia}${segunda}</div>`
    : `<div class="hoja">${copia}</div><div class="hoja">${segunda}</div>`;

// ── Presupuesto ─────────────────────────────────────────────────────────────

// "2 cajones · 40 kg" para el pollo; "3 maples", "5 bolsas", etc. para el resto.
const cantidadDeLinea = (l) =>
  l.kg != null && l.unidad !== "kg" // el granel (09/12) ya va en kg
    ? `${fmt(l.cantidad)} ${escapeHtml(l.unidad)}<br/><span class="gris">${fmt(l.kg)} kg</span>`
    : `${fmt(l.cantidad)} ${escapeHtml(l.unidad)}`;

// El saldo de la cuenta corriente (2026-11-12, pedido del usuario; sin el tope):
// el de antes, este presupuesto y el que queda. Es la foto guardada al emitir
// (o al editar), así la reimpresión dice lo mismo. Los anteriores no lo tienen.
// Signo del saldo a la vista (12/12, pedido del usuario): deuda en NEGATIVO,
// saldo a favor en POSITIVO. Lo que llega es debe − haber: se da vuelta al mostrarlo.
const vista = (n) => (n ? -n : 0);
const saldoCuentaPresupuesto = (p) => {
  if (p.saldoAnterior == null || p.saldoPosterior == null) return "";
  return `<div class="pago"><table class="pagos"><tbody>
    <tr><td>Saldo anterior de la cuenta</td><td class="num">${pesos(vista(p.saldoAnterior))}</td></tr>
    <tr><td>Este presupuesto</td><td class="num">${pesos(vista(p.total))}</td></tr>
    <tr><td><strong>Saldo de la cuenta</strong></td><td class="num"><strong>${pesos(vista(p.saldoPosterior))}</strong></td></tr>
  </tbody></table></div>`;
};

// "Condiciones de pago: Contado" (o "Contado — Mercado Pago", o "Cuenta corriente").
const condicionPresupuesto = (p, medios) => {
  if (!p.condicionPago) return "";
  if (p.condicionPago === "cuenta_corriente")
    return `<div class="condicion"><strong>Condiciones de pago:</strong> Cuenta corriente</div>${saldoCuentaPresupuesto(p)}`;
  const pagos = p.pagos || [];
  // Lo de siempre (un solo pago en efectivo) es "Contado" a secas.
  if (pagos.length === 1 && pagos[0].medio === "efectivo")
    return `<div class="condicion"><strong>Condiciones de pago:</strong> Contado</div>`;
  if (pagos.length === 1)
    return `<div class="condicion"><strong>Condiciones de pago:</strong> Contado — ${detallePago(pagos[0], medios)}</div>`;
  return `<div class="condicion"><strong>Condiciones de pago:</strong> Contado</div>${tablaPagos(pagos, medios)}`;
};

// `rotulo`: "ORIGINAL" o "DUPLICADO" (2026-11-18, pedido del cliente; las dos
// copias llevan la firma, solo cambia el rótulo).
const copiaPresupuesto = (p, { medios, validezDias, depositos }, rotulo = "") => {
  const filas = (p.lineas || [])
    .map(
      (l) => `
      <tr>
        <td class="cod">${escapeHtml(l.codigo || "")}</td>
        <td class="cant">${cantidadDeLinea(l)}</td>
        <td class="det">${escapeHtml(l.descripcion)}${
          // Desde el 2026-11-02 el depósito es de toda la venta y va una vez arriba;
          // los anteriores lo decían en cada renglón.
          p.deposito
            ? ""
            : l.deposito
            ? `<br/><span class="gris">Sale de: ${escapeHtml(depositos[l.deposito] || l.deposito)}</span>`
            : l.camara
            ? `<br/><span class="gris">Sale de: ${escapeHtml(CAMARAS[l.camara] || l.camara)}</span>`
            : ""
        }</td>
        <td class="num">${pesos(l.precioUnitario)} <span class="gris">/ ${UNIDAD_PRECIO[l.unidadPrecio] || escapeHtml(l.unidadPrecio)}</span></td>
        <td class="num">${pesos(l.importe)}</td>
      </tr>`
    )
    .join("");

  return `
  <div class="copia">
    ${p.estado === "anulado" ? `<div class="sello">ANULADO</div>` : ""}
    ${encabezado("PRESUPUESTO", rotulo, p)}
    ${bloqueCliente(p)}
    ${p.deposito ? `<div class="condicion"><strong>Sale de:</strong> ${escapeHtml(depositos[p.deposito] || p.deposito)}</div>` : ""}

    <table class="detalle">
      <thead>
        <tr>
          <th class="cod">CÓDIGO</th>
          <th class="cant">CANTIDAD</th>
          <th class="det">DETALLE</th>
          <th class="num">PRECIO UNIT.</th>
          <th class="num">IMPORTE</th>
        </tr>
      </thead>
      <tbody>${filas}</tbody>
    </table>

    <div class="total"><span>TOTAL</span> <strong>${pesos(p.total)}</strong></div>
    ${condicionPresupuesto(p, medios)}
    ${p.observaciones ? `<div class="obs"><strong>Observaciones:</strong> ${escapeHtml(p.observaciones)}</div>` : ""}

    <footer>
      <div class="leyenda">El presupuesto tiene una validez de ${validezDias} días.</div>
      <div class="firmas">
        <div class="firma">Retiró conforme</div>
        <div class="firma">Aclaración y DNI</div>
      </div>
    </footer>
  </div>`;
};

// `medios` = constantes.mediosPago; `validezDias` y `depositosAlimento` también
// vienen de las constantes del back (con estos valores por si faltan).
export const imprimirPresupuestoForratuc = (presupuesto, { medios = [], validezDias = 5, depositosAlimento } = {}) => {
  const depositos = depositosAlimento
    ? Object.fromEntries(depositosAlimento.map((d) => [d.key, d.etiqueta]))
    : DEPOSITOS;
  const opciones = { medios, validezDias, depositos };
  const original = copiaPresupuesto(presupuesto, opciones, "ORIGINAL");
  const copiaDuplicado = copiaPresupuesto(presupuesto, opciones, "DUPLICADO");
  // El recuadro del saldo (cuenta corriente) ocupa como dos renglones.
  const conSaldo = presupuesto.condicionPago === "cuenta_corriente" && presupuesto.saldoPosterior != null;
  const entra = (presupuesto.lineas || []).length <= RENGLONES_MEDIA_HOJA - (conSaldo ? 2 : 0);
  imprimirHtml(documento(`Presupuesto ${presupuesto.numero || ""}`, duplicado(original, entra, copiaDuplicado)));
};

// ── Recibo de cuenta corriente ──────────────────────────────────────────────

// Qué comprobantes cancela el cobro (2026-11-06) y lo que queda a cuenta.
const imputacionesRecibo = (r, etiqueta = "presupuesto") => {
  const lista = r.imputaciones || [];
  if (!lista.length) return "";
  const imputado = lista.reduce((a, i) => a + i.importe, 0);
  const aCuenta = Math.round((r.total - imputado) * 100) / 100;
  return `<div class="pago"><table>
      <thead><tr><th>Cancela el ${etiqueta}</th><th class="num">Importe</th></tr></thead>
      <tbody>${lista.map((i) => `<tr><td>${escapeHtml(i.numero)}</td><td class="num">${pesos(i.importe)}</td></tr>`).join("")}
      ${aCuenta > 0 ? `<tr><td>A cuenta (saldo a favor)</td><td class="num">${pesos(aCuenta)}</td></tr>` : ""}</tbody>
    </table></div>`;
};

const copiaRecibo = (r, medios, cliente, op = {}) => `
  <div class="copia">
    ${r.estado === "anulado" ? `<div class="sello">ANULADO</div>` : ""}
    ${encabezado("RECIBO", "COBRO DE CUENTA CORRIENTE", r, op.emisor)}
    ${bloqueCliente({
      clienteNombre: r.clienteNombre,
      clienteCuit: cliente?.cuit,
      clienteDomicilio: [cliente?.direccion, cliente?.localidad].filter(Boolean).join(", "),
      clienteTelefono: cliente?.telefono,
    })}

    <div>Recibimos la suma de <strong>${pesos(r.total)}</strong>${(r.imputaciones || []).length ? "" : " a cuenta del saldo de su cuenta corriente"}, en:</div>
    <div class="pago">${tablaPagos(r.pagos || [], medios)}</div>
    ${imputacionesRecibo(r, op.etiquetaComprobante)}

    <div class="total"><span>TOTAL RECIBIDO</span> <strong>${pesos(r.total)}</strong></div>
    ${r.observaciones ? `<div class="obs"><strong>Observaciones:</strong> ${escapeHtml(r.observaciones)}</div>` : ""}

    <footer>
      <div class="firmas">
        <div class="firma">Firma ${escapeHtml(op.firma || "Forratuc")}</div>
        <div class="firma">Aclaración</div>
      </div>
    </footer>
  </div>`;

// `cliente` (opcional) completa CUIT, domicilio y teléfono en el papel. `emisor`,
// `firma` y `etiquetaComprobante`: para el recibo de otra empresa (la avícola, 2026-12-03).
export const imprimirReciboForratuc = (recibo, { medios = [], cliente = null, emisor, firma, etiquetaComprobante } = {}) => {
  const copia = copiaRecibo(recibo, medios, cliente, { emisor, firma, etiquetaComprobante });
  imprimirHtml(documento(`Recibo ${recibo.numero || ""}`, duplicado(copia, (recibo.pagos || []).length + (recibo.imputaciones || []).length <= 6)));
};

// ── Remito valorizado de una cuenta corriente (2026-12-08) ──────────────────
// Pedido del cliente: desde el movimiento de la cuenta, imprimir el remito con
// los precios. `c` = el comprobante de la cuenta (renglones con descripción,
// cantidad, unidad, precio e importe; el sin precio sale "a confirmar").
const copiaRemitoValorizado = (c, rotulo, cliente, op = {}) => `
  <div class="copia">
    ${c.estado === "anulado" ? `<div class="sello">ANULADO</div>` : ""}
    ${encabezado(op.titulo || "REMITO VALORIZADO", rotulo, c, op.emisor)}
    ${bloqueCliente({
      clienteNombre: c.clienteNombre,
      clienteCuit: cliente?.cuit,
      clienteDomicilio: [cliente?.direccion, cliente?.localidad].filter(Boolean).join(", "),
      clienteTelefono: cliente?.telefono,
    })}
    ${op.nota ? `<div class="obs">${escapeHtml(op.nota)}</div>` : ""}
    ${c.listaPrecioNombre ? `<div class="obs"><strong>Lista de precios:</strong> ${escapeHtml(c.listaPrecioNombre)}</div>` : ""}
    <table class="detalle">
      <thead><tr><th class="cod">Código</th><th>Producto</th><th class="num">Cantidad</th><th class="num">Kg</th><th class="num">Precio</th><th class="num">Importe</th></tr></thead>
      <tbody>
        ${(c.lineas || []).map((l) => `<tr><td>${escapeHtml(l.producto || "")}</td><td>${escapeHtml(l.descripcion || l.producto || "")}</td>
          <td class="num">${l.cantidad != null ? `${fmt(l.cantidad)} ${escapeHtml(l.unidad || "")}` : ""}</td><td class="num">${l.kg ? fmt(l.kg) : ""}</td>
          <td class="num">${l.precioUnitario == null ? (l.clave ? "a confirmar" : "") : pesos(l.precioUnitario)}</td>
          <td class="num">${l.clave && l.precioUnitario == null ? "—" : pesos(l.importe)}</td></tr>`).join("")}
      </tbody>
    </table>
    <div class="total"><span>TOTAL</span> <strong>${pesos(c.total)}</strong></div>
    ${c.vencimiento ? `<div class="obs"><strong>Vence:</strong> ${new Date(c.vencimiento).toLocaleDateString("es-AR", { timeZone: "UTC" })}</div>` : ""}
    ${c.sinPrecio ? `<div class="obs"><strong>Atención:</strong> hay renglones sin precio todavía; el total puede cambiar.</div>` : ""}
    <footer>
      <div class="leyenda">${op.leyenda || "Cargado en la cuenta corriente del cliente."}</div>
      <div class="firmas">
        <div class="firma">Firma ${escapeHtml(op.firma || "Forratuc")}</div>
        <div class="firma">Recibí conforme (firma y aclaración)</div>
      </div>
    </footer>
  </div>`;

// Nota de crédito por mercadería devuelta (2026-12-30): el mismo papel, con lo devuelto y su flete.
export const imprimirNotaCredito = (nc, { cliente = null } = {}) => {
  const c = { ...nc, lineas: (nc.devolucion?.lineas || []).map((l) => ({ ...l, producto: l.codigo })) };
  const op = {
    titulo: "NOTA DE CRÉDITO", leyenda: "Descontado de la cuenta corriente del cliente.",
    nota: [`Devolución de mercadería del presupuesto ${nc.devolucion?.numero || ""}`, nc.observaciones].filter(Boolean).join(" — "),
  };
  imprimirHtml(documento(`Nota de crédito ${nc.numero || ""}`, duplicado(
    copiaRemitoValorizado(c, "ORIGINAL", cliente, op), c.lineas.length <= RENGLONES_MEDIA_HOJA,
    copiaRemitoValorizado(c, "DUPLICADO", cliente, op))));
};

// Nota de crédito o débito a mano (2026-12-30): el importe que se corrige y de qué comprobante.
export const imprimirNotaCuenta = (n, { cliente = null, emisor, firma } = {}) => {
  const credito = n.origen === "nota_credito";
  const titulo = credito ? "NOTA DE CRÉDITO" : "NOTA DE DÉBITO";
  const c = { ...n, lineas: [{ descripcion: `Ajuste del ${n.nota?.numero || ""}: ${n.observaciones || ""}`, importe: n.total }] };
  const op = {
    titulo, emisor, firma,
    leyenda: credito ? "Descontado de la cuenta corriente del cliente." : "Sumado a la cuenta corriente del cliente.",
  };
  imprimirHtml(documento(`${credito ? "Nota de crédito" : "Nota de débito"} ${n.numero || ""}`, duplicado(
    copiaRemitoValorizado(c, "ORIGINAL", cliente, op), true, copiaRemitoValorizado(c, "DUPLICADO", cliente, op))));
};

export const imprimirRemitoValorizado = (comprobante, { cliente = null, emisor, firma } = {}) => {
  const entra = (comprobante.lineas || []).length <= RENGLONES_MEDIA_HOJA;
  imprimirHtml(documento(`Remito ${comprobante.numero || ""}`, duplicado(
    copiaRemitoValorizado(comprobante, "ORIGINAL", cliente, { emisor, firma }), entra,
    copiaRemitoValorizado(comprobante, "DUPLICADO", cliente, { emisor, firma }))));
};

// ── Constancia de ajuste por depósito (2026-11-19) ──────────────────────────
// Pedido del usuario: la mercadería que se saca de un depósito (rota, en mal
// estado, que se reenvía…) tiene que quedar en una constancia FIRMADA. Va por
// duplicado (una queda en el depósito, otra con la mercadería), las dos con las
// firmas de quien entrega y quien recibe.
const UNIDAD_AJUSTE = { bolsa: ["bolsa", "bolsas"], unidad: ["unidad", "unidades"], caja: ["caja", "cajas"], maple: ["maple", "maples"] };
const copiaAjuste = (a, rotulo) => `
  <div class="copia">
    ${a.anulado ? `<div class="sello">ANULADO</div>` : ""}
    ${encabezado("AJUSTE DE STOCK", rotulo, { numero: a.numero, fecha: a.fecha, registradoPor: { nombreUsuario: a.registradoPor } })}
    <section class="cliente">
      <div><strong>Sale de:</strong> ${escapeHtml(a.depositoEtiqueta)} &nbsp;·&nbsp; <strong>Motivo:</strong> ${escapeHtml(a.motivoEtiqueta)}</div>
      ${a.entregadoA ? `<div><strong>Se entrega a:</strong> ${escapeHtml(a.entregadoA)}</div>` : ""}
    </section>
    <table class="detalle">
      <thead><tr><th class="cod">Código</th><th>Producto</th><th class="num">Cantidad</th></tr></thead>
      <tbody>
        ${(a.lineas || []).map((l) => {
          const [uno, varios] = UNIDAD_AJUSTE[l.unidad] || [l.unidad, l.unidad];
          return `<tr><td>${escapeHtml(l.codigo)}</td><td>${escapeHtml(l.nombre)}</td><td class="num">${fmt(l.cantidad)} ${escapeHtml(l.cantidad === 1 ? uno : varios)}</td></tr>`;
        }).join("")}
      </tbody>
    </table>
    ${a.observaciones ? `<div class="obs"><strong>Detalle:</strong> ${escapeHtml(a.observaciones)}</div>` : ""}
    <footer>
      <div class="leyenda">La mercadería detallada se descontó del stock del ${escapeHtml(a.depositoEtiqueta)}${a.creado ? ` el ${new Date(a.creado).toLocaleString("es-AR", { dateStyle: "short", timeStyle: "short" })}` : ""}.${a.entraA ? ` Entró al ${escapeHtml(a.entraA)}.` : ""}</div>
      <div class="firmas">
        <div class="firma">Entregó (firma y aclaración)</div>
        <div class="firma">Recibió (firma y aclaración)</div>
      </div>
    </footer>
  </div>`;

// `ajuste` = lo que devuelve POST/GET /stock-forratuc/alimento/ajustes.
export const imprimirAjusteDeposito = (ajuste) => {
  const entra = (ajuste.lineas || []).length <= RENGLONES_MEDIA_HOJA;
  imprimirHtml(documento(`Ajuste ${ajuste.numero || ""}`, duplicado(copiaAjuste(ajuste, "ORIGINAL"), entra, copiaAjuste(ajuste, "DUPLICADO"))));
};

// ── Pedido de Forratuc a Producción (2026-11-20) ────────────────────────────
// El remito que viaja con la mercadería: lo pedido, lo que manda Producción y,
// ya recibido, lo que llegó. Por duplicado, con firma de quien entrega y de
// quien recibe.
const copiaPedido = (p, rotulo) => {
  const recibido = p.estado === "recibido" || (p.estado === "anulado" && p.estadoAlAnular === "recibido");
  const cant = (n, unidad) => {
    if (n == null) return "";
    const [uno, varios] = UNIDAD_AJUSTE[unidad] || [unidad, unidad];
    return `${fmt(n)} ${escapeHtml(n === 1 ? uno : varios)}`;
  };
  return `
  <div class="copia">
    ${p.estado === "anulado" ? `<div class="sello">ANULADO</div>` : ""}
    ${encabezado("PEDIDO A PRODUCCIÓN", rotulo, { numero: p.numero, fecha: p.fecha, registradoPor: { nombreUsuario: p.pedidoPorNombre } })}
    <section class="cliente">
      <div><strong>Para:</strong> ${p.clienteNombre ? escapeHtml(p.clienteNombre) : "Reposición del depósito"}</div>
      <div><strong>Sale de:</strong> ${escapeHtml(p.origenEtiqueta)} &nbsp;·&nbsp; <strong>Entra a:</strong> ${escapeHtml(p.destinoEtiqueta)}</div>
      ${p.enviadoPorNombre ? `<div><strong>Preparó:</strong> ${escapeHtml(p.enviadoPorNombre)}</div>` : ""}
    </section>
    <table class="detalle">
      <thead><tr><th class="cod">Código</th><th>Producto</th><th class="num">Pedido</th><th class="num">Enviado</th>${recibido ? `<th class="num">Recibido</th>` : `<th class="num" style="width:22%">Control (contado)</th>`}</tr></thead>
      <tbody>
        ${(p.lineas || []).map((l) => `<tr><td>${escapeHtml(l.codigo)}</td><td>${escapeHtml(l.nombre)}</td><td class="num">${cant(l.pedido, l.unidad)}</td><td class="num">${cant(l.enviado, l.unidad)}</td>${recibido ? `<td class="num">${cant(l.recibido, l.unidad)}</td>` : `<td></td>`}</tr>`).join("")}
      </tbody>
    </table>
    ${p.observaciones ? `<div class="obs"><strong>Pedido:</strong> ${escapeHtml(p.observaciones)}</div>` : ""}
    ${p.observacionesEnvio ? `<div class="obs"><strong>Producción:</strong> ${escapeHtml(p.observacionesEnvio)}</div>` : ""}
    ${p.motivoDiferencia ? `<div class="obs"><strong>Diferencia al recibir:</strong> ${escapeHtml(p.motivoDiferencia)}</div>` : ""}
    <footer>
      <div class="leyenda">${recibido ? `Recibido: lo que llegó se descontó del ${escapeHtml(p.origenEtiqueta)} y entró al ${escapeHtml(p.destinoEtiqueta)}.` : p.estado === "pendiente" ? "Pedido pendiente: todavía no lo envió Producción. El stock se mueve cuando Forratuc lo recibe." : "Anotar en Control lo que se cuenta al bajar la mercadería. El stock se mueve cuando Forratuc lo recibe."}</div>
      <div class="firmas">
        <div class="firma">Entregó — Producción (firma y aclaración)</div>
        <div class="firma">Recibió — Forratuc (firma y aclaración)</div>
      </div>
    </footer>
  </div>`;
};

// `pedido` = lo que devuelven las rutas /produccion-forratuc/pedidos.
export const imprimirPedidoProduccion = (pedido) => {
  const entra = (pedido.lineas || []).length <= RENGLONES_MEDIA_HOJA;
  imprimirHtml(documento(`Pedido ${pedido.numero || ""}`, duplicado(copiaPedido(pedido, "ORIGINAL"), entra, copiaPedido(pedido, "DUPLICADO"))));
};

// ── Orden de carga de alimento (2026-11-30) ─────────────────────────────────
// La de `orden de carga.jpeg` (formulario RE-005): a quién va, quién retira y
// la patente, los alimentos en kg con su depósito, el estado del equipo, las
// observaciones y las firmas Autoriza / Carga. Por duplicado.
const siNo = (v) => (v === true ? "Sí" : v === false ? "No" : "");
const copiaOrdenCarga = (o, rotulo) => {
  const cargada = o.estado === "cargada";
  return `
  <div class="copia">
    ${o.estado === "anulada" ? `<div class="sello">ANULADA</div>` : ""}
    ${encabezado("ORDEN DE CARGA", `RE-005 · Revisión 00 · ${rotulo}`, { numero: o.numero, fecha: o.fecha, registradoPor: o.emitidaPor })}
    <section class="cliente">
      <div><strong>Razón social:</strong> ${escapeHtml(o.razonSocial)}${o.cuit ? ` &nbsp;·&nbsp; <strong>CUIT:</strong> ${escapeHtml(o.cuit)}` : ""}</div>
      ${o.domicilio ? `<div><strong>Domicilio:</strong> ${escapeHtml(o.domicilio)}</div>` : ""}
      <div><strong>Retira:</strong> ${escapeHtml(o.retira)}${o.cuitRetira ? ` &nbsp;·&nbsp; <strong>CUIT:</strong> ${escapeHtml(o.cuitRetira)}` : ""}
        ${o.patente ? ` &nbsp;·&nbsp; <strong>Patente:</strong> ${escapeHtml(o.patente)}` : ""}</div>
      ${o.refPresupuesto ? `<div><strong>Presupuesto:</strong> ${escapeHtml(o.refPresupuesto)}</div>` : ""}
    </section>
    <table class="detalle">
      <thead><tr><th>Producto</th><th class="num">Cantidad</th>${cargada ? `<th class="num">Cargado</th>` : ""}<th>Depósito</th></tr></thead>
      <tbody>
        ${(o.lineas || []).map((l) => `<tr><td>ALIMENTO BALANCEADO ${escapeHtml(String(l.nombre).toUpperCase())}</td><td class="num">${fmt(l.kg)} kg</td>${cargada ? `<td class="num">${fmt(l.kgCargados)} kg</td>` : ""}<td>${escapeHtml(l.depositoEtiqueta || DEPOSITOS[l.deposito] || l.deposito)}</td></tr>`).join("")}
      </tbody>
    </table>
    <table class="detalle" style="margin-top:3mm">
      <thead><tr><th colspan="3" style="text-align:center">Estado del equipo</th></tr></thead>
      <tbody><tr>
        <td>Seco: <strong>${siNo(o.equipoSeco)}</strong></td>
        <td>Limpio: <strong>${siNo(o.equipoLimpio)}</strong></td>
        <td>Ausencia de olores extraños: <strong>${siNo(o.sinOlores)}</strong></td>
      </tr></tbody>
    </table>
    <div class="obs" style="min-height:10mm"><strong>Observaciones:</strong> ${escapeHtml([o.observaciones, o.observacionesCarga].filter(Boolean).join(" — "))}</div>
    <footer>
      <div class="firmas">
        <div class="firma">Autoriza</div>
        <div class="firma">Carga</div>
      </div>
    </footer>
  </div>`;
};

// `orden` = lo que devuelven las rutas /ordenes-carga-forratuc.
export const imprimirOrdenCarga = (orden) => {
  const entra = (orden.lineas || []).length <= 6;
  imprimirHtml(documento(`Orden de carga ${orden.numero || ""}`, duplicado(copiaOrdenCarga(orden, "ORIGINAL"), entra, copiaOrdenCarga(orden, "DUPLICADO"))));
};

// ── Rendición y cierre de caja (2026-10-29) ─────────────────────────────────
// La hoja que se rinde con la plata y los tickets (rehecha el 2026-11-02): los
// tres conteos de billetes (inicio, lo que queda para el día siguiente, lo que
// se rinde), ventas por rubro, la rendición del efectivo (inicio + efectivo −
// caja del día siguiente), Mercado Pago con sus tickets y el detalle.

const ESTILOS_CAJA = `
  @page { size: A4; margin: 0; }
  * { box-sizing: border-box; }
  body { font-family: Arial, Helvetica, sans-serif; color: #000; margin: 0; font-size: 9.5pt; }
  .hoja { padding: 11mm 13mm; }
  header { display: flex; justify-content: space-between; align-items: flex-end;
           border-bottom: 2px solid #000; padding-bottom: 2mm; margin-bottom: 4mm; }
  .marca { font-size: 16pt; font-weight: bold; letter-spacing: 1px; }
  .titulo { font-size: 13pt; font-weight: bold; letter-spacing: 1px; }
  .datos { text-align: right; font-size: 9.5pt; line-height: 1.4; }
  h2 { font-size: 10pt; margin: 4mm 0 1.5mm; letter-spacing: 1px; }
  .conteos { display: flex; gap: 4mm; }
  .conteos > div { flex: 1; }
  table { width: 100%; border-collapse: collapse; }
  th, td { border: 1px solid #000; padding: 1mm 1.5mm; }
  th { font-size: 8pt; background: #eee; }
  .num { text-align: right; white-space: nowrap; }
  .sub th { text-align: center; }
  tfoot td { font-weight: bold; }
  .resumen td:first-child { width: 60%; }
  .formula { font-size: 8pt; color: #444; }
  .control-ok { font-weight: bold; }
  .control-mal { font-weight: bold; color: #b00; }
  .anulado td { color: #888; text-decoration: line-through; }
  .firmas { display: flex; gap: 15mm; margin-top: 16mm; }
  .firma { flex: 1; border-top: 1px solid #000; padding-top: 1mm; text-align: center; font-size: 8.5pt; }
`;

const tablaConteo = (titulo, conteo, contado) => `
  <div>
    <table class="sub">
      <thead>
        <tr><th colspan="3">${escapeHtml(titulo)}</th></tr>
        <tr><th>Billetes</th><th>Cantidades</th><th>Subtotal</th></tr>
      </thead>
      <tbody>
        ${conteo.filas
          .map(
            (f) => `<tr><td class="num">${fmt(f.billete)}</td><td class="num">${contado ? fmt(f.cantidad) : ""}</td><td class="num">${
              contado ? pesos(f.subtotal) : ""
            }</td></tr>`
          )
          .join("")}
      </tbody>
      <tfoot><tr><td colspan="2">Total</td><td class="num">${contado ? pesos(conteo.total) : ""}</td></tr></tfoot>
    </table>
  </div>`;

// `caja` = respuesta de GET /caja-forratuc/:id (caja por usuario desde el 20/11; el inicio siempre está contado)
// Dos modos (2026-11-18, pedidos del cliente y del usuario):
//   · "resumen" (el que sale por defecto): los cuadros de billetes, la
//     rendición del efectivo CON los gastos uno por uno, y la rendición de
//     Mercado Pago (los totales, sin la lista de tickets: pedido del usuario).
//     Nada más.
//   · "completa": además ventas por rubro, cobranza, los tickets de Mercado
//     Pago, transferencias y cheques, cuenta corriente y el detalle de
//     comprobantes.
// `titulo` y `sinVentas` (17/12): la misma planilla para la Rendición de pollitos (solo cobros).
export const imprimirCierreCajaForratuc = (caja, { operador = "", modo = "resumen", titulo = "RENDICIÓN Y CIERRE DE CAJA", sinVentas = false } = {}) => {
  const completa = modo === "completa";
  const contado = caja.guardado;
  const fila = (texto, importe, extra = "") =>
    `<tr><td>${texto}${extra ? ` <span class="formula">${extra}</span>` : ""}</td><td class="num">${importe == null ? "" : pesos(importe)}</td></tr>`;
  const control =
    caja.control == null
      ? ""
      : caja.control === 0
      ? `<span class="control-ok">Cierra: ${pesos(0)}</span>`
      : `<span class="control-mal">${caja.control > 0 ? "Sobran" : "Faltan"} ${pesos(Math.abs(caja.control))}</span>`;

  const cuerpo = `
  <div class="hoja">
    <header>
      <div>
        <div class="marca">${escapeHtml(EMISOR.razonSocial)}</div>
        <div class="titulo">${escapeHtml(titulo)}</div>
      </div>
      <div class="datos">
        ${caja.numero ? `<div><strong>Caja:</strong> ${escapeHtml(caja.numero)}${caja.estado === "abierta" ? " (abierta)" : ""}</div>` : ""}
        <div><strong>Fecha:</strong> ${escapeHtml(formatearFechaLocal(`${caja.fecha}T12:00:00.000Z`))}</div>
        <div><strong>Operador:</strong> ${escapeHtml(caja.cerradoPor || operador || "")}</div>
      </div>
    </header>

    <div class="conteos">
      ${["inicio", "cierre", "bolsa"]
        .map((k) => caja.tiposConteo.find((t) => t.key === k))
        .filter(Boolean)
        .map((t) => tablaConteo(t.etiqueta, caja.conteos[t.key], contado || t.key === "inicio"))
        .join("")}
    </div>

    ${completa && !sinVentas ? `<h2>VENTAS</h2>
    <table class="resumen">
      ${caja.ventas.map((v) => fila(escapeHtml(v.etiqueta), v.importe)).join("")}
      <tfoot>${fila("Total ventas", caja.totalVentas)}</tfoot>
    </table>

    <h2>COBRANZA</h2>
    <table class="resumen">
      ${fila("Cobros de cuenta corriente", caja.totalCobranza)}
    </table>` : ""}

    <h2>RENDICIÓN DEL EFECTIVO</h2>
    <table class="resumen">
      ${fila("Caja inicio", caja.conteos.inicio.total)}
      ${sinVentas ? fila("+ Cobrado en efectivo", caja.medios.efectivo.cobranza) : fila("+ Vendido en efectivo", caja.medios.efectivo.ventas)}
      ${!sinVentas && caja.medios.efectivo.cobranza ? fila("+ Cobranza en efectivo", caja.medios.efectivo.cobranza) : ""}
      ${!completa && (caja.gastos || []).length
        ? caja.gastos.map((g) => fila(`− Gasto: ${escapeHtml(g.concepto)}`, g.importe)).join("")
        : fila("− Gastos de caja", caja.totalGastos || 0)}
      ${fila("− Caja para el día siguiente", contado ? caja.conteos.cierre.total : null)}
      <tr><td><strong>A rendir</strong></td><td class="num"><strong>${caja.aRendir == null ? "" : pesos(caja.aRendir)}</strong></td></tr>
      ${fila("Billetes que se rinden", contado ? caja.conteos.bolsa.total : null)}
      <tr><td><strong>Control</strong> <span class="formula">(lo que se rinde − lo que hay que rendir)</span></td><td class="num">${control}</td></tr>
    </table>

    ${completa && (caja.gastos || []).length
      ? `<h2>GASTOS DE CAJA</h2>
        <table class="resumen">
          ${caja.gastos.map((g) => fila(escapeHtml(g.concepto), g.importe)).join("")}
          <tfoot>${fila("Total gastos", caja.totalGastos)}</tfoot>
        </table>`
      : ""}

    <h2>RENDICIÓN DE MERCADO PAGO</h2>
    <table class="resumen">
      ${sinVentas ? "" : fila("Vendido por Mercado Pago", caja.medios.mercadoPago.ventas)}
      ${sinVentas || caja.medios.mercadoPago.cobranza ? fila(sinVentas ? "Cobrado por Mercado Pago" : "Cobranza por Mercado Pago", caja.medios.mercadoPago.cobranza) : ""}
      <tfoot>${fila("Total Mercado Pago", caja.medios.mercadoPago.total)}</tfoot>
    </table>
    ${completa && (caja.ticketsMP || []).length
      ? `<table style="margin-top:1.5mm">
          <thead><tr><th>Ticket (comprobante)</th><th>Cliente</th><th>N° operación</th><th>Importe</th></tr></thead>
          <tbody>${caja.ticketsMP
            .map((t) => `<tr><td>${escapeHtml(t.numero)}</td><td>${escapeHtml(t.cliente || "")}</td><td>${escapeHtml(t.operacion || "")}</td><td class="num">${pesos(t.importe)}</td></tr>`)
            .join("")}</tbody>
        </table>`
      : ""}
    ${!completa ? "" : (caja.otrosPorMedio || []).length
      ? `<h2>TRANSFERENCIAS Y CHEQUES</h2>
        <table class="resumen">${caja.otrosPorMedio.map((m) => fila(`Cobrado con ${escapeHtml(m.etiqueta.toLowerCase())}`, m.importe)).join("")}</table>`
      : caja.otros ? `<table class="resumen" style="margin-top:1.5mm">${fila("Otros medios", caja.otros)}</table>` : ""}
    ${completa && (caja.cheques || []).length
      ? `<table style="margin-top:1.5mm">
          <thead><tr><th>Recibo</th><th>Cliente</th><th>Cheque</th><th>Cobro</th><th>Importe</th></tr></thead>
          <tbody>${caja.cheques
            .map((c) => `<tr><td>${escapeHtml(c.numero)}</td><td>${escapeHtml(c.cliente || "")}</td><td>${escapeHtml(`${c.medio} ${c.banco || ""} ${c.serie ? `serie ${c.serie} ` : ""}${c.numeroCheque ? `n° ${c.numeroCheque}` : ""}`)}</td><td>${c.fechaCobro ? escapeHtml(formatearFechaLocal(c.fechaCobro)) : ""}</td><td class="num">${pesos(c.importe)}</td></tr>`)
            .join("")}</tbody>
        </table>`
      : ""}
    ${completa && !sinVentas ? `<table class="resumen" style="margin-top:1.5mm">${fila("Cuenta corriente (no entra plata)", caja.cuentaCorriente)}</table>` : ""}

    ${completa ? `<h2>DETALLE DE COMPROBANTES</h2>
    <table>
      <thead><tr><th>Comprobante</th><th>Cliente</th><th>Forma de pago</th><th>Operador</th><th>Importe</th></tr></thead>
      <tbody>
        ${
          caja.detalle.length
            ? caja.detalle
                .map(
                  (d) => `<tr class="${d.anulado ? "anulado" : ""}">
                    <td>${d.tipo === "cobro" ? "Recibo" : "Presupuesto"} ${escapeHtml(d.numero)}${d.anulado ? " (anulado)" : ""}</td>
                    <td>${escapeHtml(d.cliente)}</td>
                    <td>${escapeHtml(d.forma)}</td>
                    <td>${escapeHtml(d.operador || "")}</td>
                    <td class="num">${pesos(d.importe)}</td>
                  </tr>`
                )
                .join("")
            : `<tr><td colspan="5">Sin comprobantes en el día.</td></tr>`
        }
      </tbody>
    </table>` : ""}

    ${caja.observaciones ? `<p><strong>Observaciones:</strong> ${escapeHtml(caja.observaciones)}</p>` : ""}

    <div class="firmas">
      <div class="firma">Entregó</div>
      <div class="firma">Recibió</div>
    </div>
  </div>`;

  imprimirHtml(documento(`Cierre de caja ${caja.fecha}`, cuerpo, ESTILOS_CAJA));
};

// ── Productos vendidos del día (2026-11-18) ─────────────────────────────────
// Pedido del cliente: "resumen de los productos vendidos totalizados por
// cantidad y $". Va aparte de la planilla de la caja. `caja.productosVendidos`
// lo arma el back con los presupuestos emitidos del día (sin anulados), por
// rubro; el total coincide con el total de ventas de la planilla.
export const imprimirProductosVendidosForratuc = (caja, { operador = "" } = {}) => {
  const productos = caja.productosVendidos || [];
  const rubros = [...new Set(productos.map((p) => p.rubro))];
  const filas = rubros
    .map((rubro) => {
      const items = productos.filter((p) => p.rubro === rubro);
      const subtotal = items.reduce((a, p) => a + p.importe, 0);
      return `
        <tr class="rubro"><td colspan="4"><strong>${escapeHtml(items[0].rubroEtiqueta)}</strong></td></tr>
        ${items
          .map(
            (p) => `<tr>
              <td>${escapeHtml(p.codigo || "")}</td>
              <td>${escapeHtml(p.descripcion)}</td>
              <td class="num">${fmt(p.cantidad)} ${escapeHtml(p.unidad || "")}${p.kg != null ? ` <span class="formula">(${fmt(p.kg)} kg)</span>` : ""}</td>
              <td class="num">${pesos(p.importe)}</td>
            </tr>`
          )
          .join("")}
        <tr><td colspan="3" class="num"><em>Subtotal ${escapeHtml(items[0].rubroEtiqueta.toLowerCase())}</em></td><td class="num"><em>${pesos(subtotal)}</em></td></tr>`;
    })
    .join("");
  const total = productos.reduce((a, p) => a + p.importe, 0);

  const cuerpo = `
  <div class="hoja">
    <header>
      <div>
        <div class="marca">${escapeHtml(EMISOR.razonSocial)}</div>
        <div class="titulo">PRODUCTOS VENDIDOS</div>
      </div>
      <div class="datos">
        <div><strong>Fecha:</strong> ${escapeHtml(formatearFechaLocal(`${caja.fecha}T12:00:00.000Z`))}</div>
        <div><strong>Operador:</strong> ${escapeHtml(operador || "")}</div>
      </div>
    </header>
    <table>
      <thead><tr><th style="width:18mm">Código</th><th>Producto</th><th style="width:45mm">Cantidad</th><th style="width:32mm">Importe</th></tr></thead>
      <tbody>${filas || `<tr><td colspan="4">Sin ventas en el día.</td></tr>`}</tbody>
      <tfoot><tr><td colspan="3">Total vendido</td><td class="num">${pesos(total)}</td></tr></tfoot>
    </table>
    <p class="formula">Presupuestos emitidos del día, sin los anulados. Contado y cuenta corriente.</p>
  </div>`;

  imprimirHtml(documento(`Productos vendidos ${caja.fecha}`, cuerpo, ESTILOS_CAJA + " .rubro td { background: #f4f4f4; }"));
};

// ── Planilla de conteo por depósito (2026-11-06) ────────────────────────────
// Pedido del usuario: una hoja por depósito con lo que dice el sistema y
// columnas en blanco para lo contado y la diferencia (+/−), para que el
// personal haga el conteo a mano. Entran todos los productos activos, aunque
// estén en cero (un cero que aparece en el depósito también es una diferencia).
// Saltos de página: el margen va en @page (no en el padding de .hoja, que con
// @page sin margen dejaba la 2ª hoja pegada al borde y cortada), el encabezado
// de la tabla se repite en cada hoja y ninguna fila ni las firmas se parten.
const ESTILOS_CONTEO = `${ESTILOS_CAJA}
  @page { size: A4; margin: 10mm 12mm; }
  .hoja { padding: 0; }
  .hoja + .hoja { page-break-before: always; break-before: page; }
  thead { display: table-header-group; }
  tfoot { display: table-footer-group; }
  tr, .firmas, .nota { page-break-inside: avoid; break-inside: avoid; }
  .rubro { page-break-after: avoid; break-after: avoid; }
  td { height: 7.5mm; }
  .rubro td { background: #f3f3f3; font-weight: bold; font-size: 8.5pt; height: auto; }
  .cod { width: 16mm; }
  .uni { width: 16mm; }
  .col { width: 22mm; }
  .obs { width: 42mm; }
  .nota { font-size: 8pt; color: #444; margin-top: 2mm; }
  .gris { color: #555; font-size: 8pt; }
`;

// Las secciones salen de `seccionesConteo` (utils/forratuc/conteoStock.js), las
// mismas que el Excel. Cada una lleva su subtotal: las unidades no se suman entre sí.
const hojaConteo = (deposito, productos, { operador, ahora, extras = [], rubros = null }) => {
  const secciones = seccionesConteo(deposito, productos, extras, rubros);
  const cuerpo = secciones
    .map((sec) => `
      <tr class="rubro"><td colspan="3">${escapeHtml(sec.titulo)}</td><td class="num">${fmt(sec.filas.reduce((x, p) => x + (p.sistema || 0), 0))}</td><td colspan="3"></td></tr>
      ${sec.filas.length
        ? sec.filas.map((p) => `<tr>
          <td>${escapeHtml(p.codigo || "")}</td>
          <td>${escapeHtml(p.etiqueta)}</td>
          <td>${escapeHtml(p.unidad || "")}</td>
          <td class="num">${fmt(p.sistema)}</td>
          <td></td><td></td><td></td>
        </tr>`).join("")
        : `<tr><td></td><td class="gris">Sin stock en el sistema</td><td></td><td class="num">0</td><td></td><td></td><td></td></tr>`}`)
    .join("");
  // Tres renglones en blanco por si aparece algo que el sistema no tiene.
  const enBlanco = "<tr><td></td><td></td><td></td><td></td><td></td><td></td><td></td></tr>".repeat(3);
  return `
  <div class="hoja">
    <header>
      <div>
        <div class="marca">${escapeHtml(EMISOR.razonSocial)}</div>
        <div class="titulo">CONTEO DE STOCK — ${escapeHtml(String(deposito.etiqueta).toUpperCase())}</div>
      </div>
      <div class="datos">
        <div><strong>Impreso:</strong> ${escapeHtml(ahora)}</div>
        <div><strong>Fecha del conteo:</strong> ____ / ____ / ______</div>
        ${operador ? `<div><strong>Imprimió:</strong> ${escapeHtml(operador)}</div>` : ""}
      </div>
    </header>
    <table>
      <thead>
        <tr>
          <th class="cod">Código</th><th>Producto</th><th class="uni">Unidad</th>
          <th class="col">Sistema</th><th class="col">Contado</th><th class="col">Diferencia (+/−)</th><th class="obs">Observaciones</th>
        </tr>
      </thead>
      <tbody>${cuerpo}<tr class="rubro"><td colspan="7">Otros (lo que aparezca y no esté en la lista)</td></tr>${enBlanco}</tbody>
    </table>
    <div class="nota">Diferencia = Contado − Sistema: <strong>+</strong> sobra, <strong>−</strong> falta. "Sistema" es lo que había al imprimir.</div>
    <div class="firmas">
      <div class="firma">Contó (nombre y firma)</div>
      <div class="firma">Controló (nombre y firma)</div>
    </div>
  </div>`;
};

// `stockAlimento` = `alimento` de GET /stock-forratuc; `depositos` = los que se imprimen (uno por hoja);
// `extras` = { [deposito]: secciones } (ver hojaConteo).
export const imprimirConteoDepositos = (stockAlimento, depositos, { operador = "", extras = {}, rubros = null } = {}) => {
  const ahora = new Date().toLocaleString("es-AR", { dateStyle: "short", timeStyle: "short" });
  const hojas = depositos.map((d) => hojaConteo(d, stockAlimento.productos || [], { operador, ahora, extras: extras[d.key] || [], rubros })).join("");
  imprimirHtml(documento(`Conteo de stock ${depositos.length === 1 ? depositos[0].etiqueta : ""}`, hojas, ESTILOS_CONTEO));
};

// ── Historial de movimientos del Stock (2026-11-16) ─────────────────────────
// Lo que se ve en pantalla: el lugar, con el filtro de rubro / producto y todas
// las páginas. El saldo es el de lo filtrado (historialStock.js).
const ESTILOS_HISTORIAL = `${ESTILOS_CONTEO}
  @page { size: A4 landscape; margin: 8mm 10mm; }
  td { height: auto; padding-top: 1mm; padding-bottom: 1mm; font-size: 8.5pt; }
  .sal { width: 20mm; }
`;
export const imprimirHistorialStock = (vista, { lugar, filtros = "", operador = "" } = {}) => {
  const unidades = vista.unidades || [];
  const ahora = new Date().toLocaleString("es-AR", { dateStyle: "short", timeStyle: "short" });
  const filas = (vista.movimientos || [])
    .map((m) => `<tr>
      <td>${escapeHtml(fechaMovimiento(m))}</td>
      <td>${escapeHtml(m.titulo || "")}</td>
      <td>${escapeHtml([...new Set((m.items || []).map((it) => it.rubro))].join(", "))}</td>
      <td>${escapeHtml(m.detalle || "")}${m.usuario ? ` <span class="gris">· ${escapeHtml(m.usuario)}</span>` : ""}</td>
      <td class="num">${escapeHtml(textoDelta(m, unidades, 1))}</td>
      <td class="num">${m.noMueve ? '<span class="gris">no mueve saldo</span>' : escapeHtml(textoDelta(m, unidades, -1))}</td>
      ${unidades.map((u) => `<td class="num"><strong>${fmt(m.saldo?.[u.key])}</strong></td>`).join("")}
    </tr>`)
    .join("");
  const cuerpo = `
  <div class="hoja">
    <header>
      <div>
        <div class="marca">${escapeHtml(EMISOR.razonSocial)}</div>
        <div class="titulo">MOVIMIENTOS DE STOCK — ${escapeHtml(String(lugar).toUpperCase())}</div>
      </div>
      <div class="datos">
        ${filtros ? `<div><strong>Filtro:</strong> ${escapeHtml(filtros)}</div>` : ""}
        <div><strong>Impreso:</strong> ${escapeHtml(ahora)}</div>
        ${operador ? `<div><strong>Imprimió:</strong> ${escapeHtml(operador)}</div>` : ""}
      </div>
    </header>
    <table>
      <thead>
        <tr>
          <th>Fecha</th><th>Operación</th><th>Rubro</th><th>Detalle</th><th class="sal">Entrada</th><th class="sal">Salida</th>
          ${unidades.map((u) => `<th class="sal">Saldo ${escapeHtml(unidadCorta(u.key))}</th>`).join("")}
        </tr>
      </thead>
      <tbody>
        ${filas || `<tr><td colspan="${6 + unidades.length}" class="gris">Sin movimientos.</td></tr>`}
        <tr class="rubro"><td colspan="6">Saldo anterior</td>${unidades.map((u) => `<td class="num">${fmt(vista.saldoAnterior?.[u.key])}</td>`).join("")}</tr>
      </tbody>
    </table>
    <div class="nota">El saldo es el que queda después de cada movimiento, del más nuevo al más viejo; arranca del stock de hoy${filtros ? " de lo filtrado" : ""}.</div>
  </div>`;
  imprimirHtml(documento(`Movimientos ${lugar}`, cuerpo, ESTILOS_HISTORIAL));
};

// ── Planilla de dosificación (2026-11-21) ───────────────────────────────────
// La que la Planta le manda a Producción: el formato de la RAB-003 del molino
// (planilla de dosificacion.jpeg en la raíz): producto, bachadas, envase, la
// "Orden" (a qué granja y galpones va el granel), por insumo el lote, los kg por
// bachada y la producción (bachadas × kg); al pie lo que completa Producción.
const ESTILOS_PLANILLA = `
  @page { size: A4; margin: 0; }
  * { box-sizing: border-box; }
  body { font-family: Arial, Helvetica, sans-serif; color: #000; margin: 0; font-size: 10pt; }
  .hoja { padding: 12mm 14mm; }
  table { width: 100%; border-collapse: collapse; }
  td, th { border: 1px solid #000; padding: 1.6mm 2mm; }
  .cab td { text-align: center; }
  .titulo { background: #fff200; font-weight: bold; letter-spacing: 1px; }
  .marca { font-size: 15pt; font-weight: bold; width: 32%; }
  .sep { height: 5mm; }
  .k { font-weight: bold; white-space: nowrap; width: 1%; }
  .prod { font-weight: bold; text-align: center; }
  th { background: #eee; font-size: 9pt; }
  .num { text-align: right; white-space: nowrap; }
  .total td { font-weight: bold; }
  .pie td { border: 0; border-bottom: 1px solid #000; height: 9mm; vertical-align: bottom; font-size: 9pt; }
  .pie td.l { width: 18%; border-bottom: 0; }
  .sello { position: fixed; top: 45%; left: 50%; transform: translate(-50%, -50%) rotate(-20deg);
           font-size: 48pt; font-weight: bold; color: rgba(200, 0, 0, .25); border: 5px solid rgba(200, 0, 0, .25); padding: 1mm 6mm; }
`;

// `orden` = una orden de elaboración en bachadas; `destinos` = [{ key, etiqueta }].
export const imprimirPlanillaDosificacion = (orden, { destinos = [] } = {}) => {
  const n = (x, d = 2) => Number(x || 0).toLocaleString("es-AR", { maximumFractionDigits: d });
  const granel = orden.envase === "granel";
  const destino = orden.destino === "cliente" // venta a granel (09/12)
    ? `Cliente: ${orden.clienteNombre || ""}`
    : destinos.find((d) => d.key === orden.destino)?.etiqueta || orden.destino || "";
  const ordenTxt = granel
    ? `${destino}${orden.galpones?.length ? ` — galpón ${orden.galpones.join(", ")}` : ""}`
    : "Depósito Producción";
  // El lote: el que anotó Producción en las tandas (si hubo varios, todos).
  const lotes = new Map();
  for (const t of (orden.tandas || []).filter((x) => !x.anulada))
    for (const c of t.consumos || []) if (c.lote) lotes.set(String(c.materiaPrima), [...new Set([...(lotes.get(String(c.materiaPrima)) || []), c.lote])]);
  const filas = (orden.ingredientes || []).map((i) => `
    <tr><td>${escapeHtml(i.nombre)}</td><td>${escapeHtml((lotes.get(String(i.materiaPrima)) || []).join(", "))}</td>
      <td class="num">${n(i.kgBachada)}</td><td class="num">${n((i.kgBachada || 0) * orden.bachadas)}</td></tr>`).join("");
  const vivas = (orden.tandas || []).filter((t) => !t.anulada);
  const producida = vivas.length
    ? (granel ? `${n(vivas.reduce((a, t) => a + (t.kgPesados || 0), 0))} kg pesados` : `${n(vivas.reduce((a, t) => a + (t.bolsas || 0), 0), 0)} bolsas`)
      + ` (${n(vivas.reduce((a, t) => a + (t.bachadas || 0), 0))} bachadas)`
    : "";
  const cuerpo = `
  <div class="hoja">
    ${orden.estado === "anulada" ? `<div class="sello">ANULADA</div>` : ""}
    <table class="cab">
      <tr><td class="marca" rowspan="3">Molino Trigotuc</td><td>${escapeHtml(orden.numero)}</td><td>Página 1 de 1</td></tr>
      <tr><td class="titulo" colspan="2">PLANILLA DE DOSIFICACIÓN</td></tr>
      <tr><td>Emitió: ${escapeHtml(orden.registradoPor?.nombreUsuario || "")}</td><td>Fecha: ${escapeHtml(formatearFechaLocal(orden.fecha))}</td></tr>
    </table>
    <div class="sep"></div>
    <table>
      <tr><td class="k">REF. PEDIDO N°</td><td>${escapeHtml(orden.refPedido || "")}</td><td class="k">ORDEN</td><td>${escapeHtml(ordenTxt)}</td></tr>
    </table>
    <div class="sep"></div>
    <table>
      <tr><td class="k">PRODUCTO</td><td class="prod" colspan="5">${escapeHtml(orden.productoNombre)}</td></tr>
      <tr><td class="k">BACHADAS</td><td class="num">${n(orden.bachadas)}</td><td class="k">BACHADA</td><td class="num">${n(orden.kgBachada)} kg</td>
        <td class="k">ENVASE</td><td>${granel ? "GRANEL" : `BOLSA DE ${n(orden.kgPorBolsa)} KG (≈ ${n(orden.bolsasPedidas, 0)} bolsas)`}</td></tr>
    </table>
    <div class="sep"></div>
    <table>
      <thead><tr><th>INSUMO</th><th>LOTE</th><th>BACHADA (kg)</th><th>PRODUCCIÓN (kg)</th></tr></thead>
      <tbody>${filas}
        <tr class="total"><td colspan="2">TOTAL</td><td class="num">${n(orden.kgBachada)}</td><td class="num">${n(orden.kgBachada * orden.bachadas)}</td></tr>
      </tbody>
    </table>
    <div class="sep"></div>
    <table class="pie">
      <tr><td class="l">ADITIVACIÓN:</td><td></td><td class="l">CANTIDAD PRODUCIDA:</td><td>${escapeHtml(producida)}</td></tr>
      <tr><td class="l">PRODUCCIÓN:</td><td></td><td class="l">FECHA:</td><td></td></tr>
      <tr><td class="l">${granel ? "CAMIÓN / BALANZA:" : "ENVASADO:"}</td><td></td><td class="l">OBSERVACIONES:</td><td>${escapeHtml(orden.observaciones || "")}</td></tr>
      <tr><td class="l">ALTA STOCK:</td><td></td><td class="l"></td><td style="border-bottom:0"></td></tr>
    </table>
  </div>`;
  imprimirHtml(documento(`Planilla ${orden.numero || ""}`, cuerpo, ESTILOS_PLANILLA));
};

// ── Orden de pago a un PROVEEDOR (2026-12-14) ───────────────────────────────
// El mismo papel que el recibo, al revés: la empresa le paga al proveedor. Va por
// duplicado (una queda en la empresa, otra para el proveedor), con su firma.
const EMISORES_PAGO = {
  avicola: { razonSocial: "TRIGOTUC AVÍCOLA", subtitulo: "Pago a proveedores", direccion: "", localidad: "", telefono: "", cuit: "" },
  forratuc: { ...EMISOR, subtitulo: "Pago a proveedores" },
};
const NOMBRE_COMPROBANTE_PROV = { factura: "Factura", nota_debito: "Nota de débito", nota_credito: "Nota de crédito" };
const copiaOrdenPago = (op, medios, proveedor, rotulo) => `
  <div class="copia">
    ${op.estado === "anulado" ? `<div class="sello">ANULADO</div>` : ""}
    ${encabezado("ORDEN DE PAGO", rotulo, op, EMISORES_PAGO[op.empresa] || EMISOR)}
    <section class="cliente">
      <div><strong>Proveedor:</strong> ${escapeHtml(op.proveedorNombre)}</div>
      <div class="extra">
        ${proveedor?.cuit ? `<span><strong>CUIT:</strong> ${escapeHtml(proveedor.cuit)}</span>` : ""}
        ${proveedor?.cbu ? `<span><strong>CBU:</strong> ${escapeHtml(proveedor.cbu)}</span>` : ""}
        ${proveedor?.alias ? `<span><strong>Alias:</strong> ${escapeHtml(proveedor.alias)}</span>` : ""}
      </div>
    </section>
    <div>Se paga la suma de <strong>${pesos(op.total)}</strong>${(op.imputaciones || []).length ? "" : " a cuenta"}, en:</div>
    <div class="pago">${tablaPagos(op.pagos || [], medios)}</div>
    ${(op.imputaciones || []).length ? `
      <table class="detalle">
        <thead><tr><th>Cancela</th><th class="num">Importe</th></tr></thead>
        <tbody>${op.imputaciones.map((i) => `<tr><td>${escapeHtml(i.numero)}</td><td class="num">${pesos(i.importe)}</td></tr>`).join("")}</tbody>
      </table>` : ""}
    <div class="total"><span>TOTAL PAGADO</span> <strong>${pesos(op.total)}</strong></div>
    ${op.observaciones ? `<div class="obs"><strong>Observaciones:</strong> ${escapeHtml(op.observaciones)}</div>` : ""}
    <footer>
      <div class="firmas">
        <div class="firma">Autorizó</div>
        <div class="firma">Recibí conforme (proveedor)</div>
      </div>
    </footer>
  </div>`;

export const imprimirOrdenPago = (op, { medios = [], proveedor = null } = {}) => {
  const entra = (op.pagos || []).length + (op.imputaciones || []).length <= 6;
  imprimirHtml(documento(`Orden de pago ${op.numero || ""}`, duplicado(
    copiaOrdenPago(op, medios, proveedor, "ORIGINAL"), entra, copiaOrdenPago(op, medios, proveedor, "DUPLICADO"))));
};
export { NOMBRE_COMPROBANTE_PROV };
