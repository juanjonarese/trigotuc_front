import { escapeHtml } from "./escapeHtml";
import { formatearFechaLocal } from "./dateUtils";
import { imprimirHtml } from "./imprimirHtml";

/**
 * Orden de carga de pollitos (OCP) impresa (2026-12-02, pedido de administración:
 * "no me da la opción de imprimirla"). Mismo diseño que la orden de carga de
 * Granja (`OrdenCargaDetallePage`), en A4, ORIGINAL y DUPLICADO en la misma hoja.
 * Desde el 17/12 (pedido del cliente) la del CLIENTE lleva el precio (`orden.precio`,
 * de su renglón en la cuenta corriente de la Avícola); la del CAMIÓN, nunca.
 * Con la orden pendiente lleva el código de retiro, que es el que se pide al
 * entregar.
 */
const fmt = (n) => Number(n || 0).toLocaleString("es-AR");
const pesos = (n) => Number(n || 0).toLocaleString("es-AR", { style: "currency", currency: "ARS" });

const ESTADOS = { pendiente: "Pendiente", entregada: "Entregada", anulada: "Anulada" };

const copia = (o, etiqueta) => {
  const c = o.cliente || {};
  const nombre = escapeHtml(c.razonSocial || c.nombre || "Cliente");
  const campo = (label, valor) =>
    valor ? `<div class="campo"><label>${label}</label><span>${escapeHtml(String(valor))}</span></div>` : "";
  const tandas = (o.lineas || []).length
    ? `<tr><td>Tandas de origen</td><td class="der">${o.lineas
        .map((l) => `#${escapeHtml(String(l.numeroTanda ?? ""))} (${fmt(l.pollitos)})`)
        .join(" · ")}</td></tr>`
    : "";

  return `
  <section class="copia">
    <div class="cab">
      <div>
        <div class="empresa">TRIGOTUC AVÍCOLA</div>
        <div class="sub">Orden de carga — Pollitos BB</div>
      </div>
      <div class="num">
        <div class="etiqueta">${etiqueta}</div>
        <div class="n">${escapeHtml(o.numero || "")}</div>
        <div class="sub">Emisión: ${formatearFechaLocal(o.fechaEmision)}</div>
        <div class="sub">Estado: ${ESTADOS[o.estado] || escapeHtml(o.estado || "")}</div>
      </div>
    </div>

    <h3>Cliente</h3>
    <div class="grilla">
      <div class="campo"><label>Nombre / Razón social</label><span>${nombre}</span></div>
      ${campo("CUIT", c.cuit)}
      ${campo("Dirección", c.direccion)}
      ${campo("Teléfono", c.telefono)}
    </div>

    <h3>Detalle</h3>
    <table>
      <tr><td>Pollitos BB pedidos</td><td class="der fuerte">${fmt(o.cantidad)}</td></tr>
      ${o.puntoRetiro ? `<tr><td>Retira en</td><td class="der fuerte">${o.puntoRetiro === "incubadora" ? "INCUBADORA" : `FORRAJERÍA${o.viaje?.numero ? ` (camión ${escapeHtml(o.viaje.numero)})` : ""}`}</td></tr>` : ""}
      ${o.cantidadReal != null ? `<tr><td>Pollitos entregados</td><td class="der fuerte">${fmt(o.cantidadReal)}</td></tr>` : ""}
      ${o.precio && !o.precio.sinPrecio && o.precio.precioUnitario != null ? `<tr><td>Precio por pollito</td><td class="der">${pesos(o.precio.precioUnitario)}</td></tr><tr><td>Total</td><td class="der fuerte">${pesos(o.precio.total)}</td></tr>` : ""}
      ${tandas}
      ${o.estado === "pendiente" && o.codigoRetiro ? `<tr><td>Código de retiro</td><td class="der codigo">${escapeHtml(o.codigoRetiro)}</td></tr>` : ""}
    </table>
    ${o.observaciones ? `<div class="obs"><label>Observaciones</label>${escapeHtml(o.observaciones)}</div>` : ""}

    <div class="firmas">
      <div class="firma"><div class="linea"></div><span>Firma empresa</span></div>
      <div class="firma"><div class="linea"></div><span>Firma cliente / conformidad</span></div>
    </div>
  </section>`;
};

// La hoja de las dos órdenes (cliente y granja): mismo estilo.
const hojaA4 = (titulo, cuerpo) => `<!DOCTYPE html>
<html lang="es"><head><meta charset="UTF-8"><title>${titulo}</title>
<style>
  @page { size: A4; margin: 10mm; }
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body { font-family: Arial, sans-serif; font-size: 12px; color: #222; }
  .copia { height: 136mm; padding: 6mm 4mm; overflow: hidden; }
  .copia + .copia { border-top: 1px dashed #999; }
  .cab { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #333; padding-bottom: 8px; margin-bottom: 10px; }
  .empresa { font-size: 20px; font-weight: 800; letter-spacing: 1px; }
  .sub { font-size: 11px; color: #666; margin-top: 3px; }
  .num { text-align: right; }
  .num .etiqueta { font-size: 10px; font-weight: 700; letter-spacing: 1px; color: #444; }
  .num .n { font-size: 18px; font-weight: 700; color: #1a7a1a; }
  h3 { font-size: 10px; text-transform: uppercase; letter-spacing: 1px; color: #888; border-bottom: 1px solid #eee; padding-bottom: 3px; margin: 8px 0 6px; }
  .grilla { display: grid; grid-template-columns: 1fr 1fr; gap: 6px 12px; }
  .campo label, .obs label { font-size: 9px; color: #888; text-transform: uppercase; display: block; }
  .campo span { font-weight: 600; }
  table { width: 100%; border-collapse: collapse; }
  td { border: 1px solid #ddd; padding: 6px 8px; }
  .der { text-align: right; }
  .fuerte { font-weight: 700; font-size: 14px; }
  .codigo { font-family: monospace; font-size: 16px; font-weight: 700; letter-spacing: 2px; }
  .obs { margin-top: 8px; }
  .firmas { display: flex; justify-content: space-around; margin-top: 34px; }
  .firma { text-align: center; }
  .firma .linea { border-top: 1px solid #333; width: 180px; margin: 0 auto 4px; }
  .firma span { font-size: 10px; color: #666; }
</style></head>
<body>${cuerpo}</body></html>`;

export const imprimirOrdenCargaPollitos = (orden) =>
  imprimirHtml(
    hojaA4(`Orden de carga ${escapeHtml(orden.numero || "")}`, copia(orden, "ORIGINAL") + copia(orden, "DUPLICADO"))
  );

// Las órdenes de un camión (2026-12-06): una hoja por cliente, cada una con
// ORIGINAL y DUPLICADO, en un solo documento.
export const imprimirOrdenesCargaPollitos = (ordenes) =>
  imprimirHtml(
    hojaA4(
      "Órdenes de carga",
      ordenes
        .map((o, i) => `<div style="${i < ordenes.length - 1 ? "page-break-after: always;" : ""}">${copia(o, "ORIGINAL")}${copia(o, "DUPLICADO")}</div>`)
        .join("")
    )
  );

/**
 * Orden de carga de pollitos A GRANJA PROPIA (2026-12-02, pedido de
 * administración: "no tengo cómo darle una orden a los chicos de incubadora").
 * Es el envío "a engorde" del Plan de Pollitos (pedido de Ingreso de pollitos,
 * origen incubación). Mismo papel que la de cliente: A4, ORIGINAL y DUPLICADO.
 *   envio: { granja (nombre), galpon (texto, ej. "C5"), cantidad, fechaIngreso,
 *            fechaNacimiento (texto), estado, lineasPollitos[], observaciones }
 */
const ESTADOS_ENVIO = { pendiente: "En camino", confirmado: "Recibido", cancelado: "Cancelado" };

const copiaGranja = (e, etiqueta) => {
  const tandas = (e.lineasPollitos || []).length
    ? `<tr><td>Tandas de origen</td><td class="der">${e.lineasPollitos
        .map((l) => `#${escapeHtml(String(l.numeroTanda ?? ""))}${l.numeroLote ? ` · plantel #${escapeHtml(String(l.numeroLote))}` : ""} (${fmt(l.pollitos)})`)
        .join(" · ")}</td></tr>`
    : "";
  return `
  <section class="copia">
    <div class="cab">
      <div>
        <div class="empresa">TRIGOTUC AVÍCOLA</div>
        <div class="sub">Orden de carga — Pollitos BB a granja propia</div>
      </div>
      <div class="num">
        <div class="etiqueta">${etiqueta}</div>
        <div class="n">${escapeHtml(e.granja || "")}</div>
        <div class="sub">Fecha de ingreso: ${e.fechaIngreso ? formatearFechaLocal(e.fechaIngreso) : "—"}</div>
        ${e.estado ? `<div class="sub">Estado: ${ESTADOS_ENVIO[e.estado] || escapeHtml(e.estado)}</div>` : ""}
      </div>
    </div>

    <h3>Destino</h3>
    <div class="grilla">
      <div class="campo"><label>Granja</label><span>${escapeHtml(e.granja || "")}</span></div>
      <div class="campo"><label>Galpón</label><span>${escapeHtml(String(e.galpon ?? ""))}</span></div>
    </div>

    <h3>Detalle</h3>
    <table>
      <tr><td>Pollitos BB a cargar</td><td class="der fuerte">${fmt(e.cantidad)}</td></tr>
      ${e.fechaNacimiento ? `<tr><td>Nacimiento</td><td class="der">${escapeHtml(e.fechaNacimiento)}</td></tr>` : ""}
      ${tandas}
    </table>
    ${e.observaciones ? `<div class="obs"><label>Observaciones</label>${escapeHtml(e.observaciones)}</div>` : ""}

    <div class="firmas">
      <div class="firma"><div class="linea"></div><span>Entregó (incubadora)</span></div>
      <div class="firma"><div class="linea"></div><span>Recibió (granja)</span></div>
    </div>
  </section>`;
};

export const imprimirOrdenCargaGranja = (envio) =>
  imprimirHtml(
    hojaA4(
      `Orden de carga a granja ${escapeHtml(envio.granja || "")} ${escapeHtml(String(envio.galpon ?? ""))}`,
      copiaGranja(envio, "ORIGINAL") + copiaGranja(envio, "DUPLICADO")
    )
  );

/**
 * Orden del CAMIÓN por el total de la carga (2026-12-14, pedido del usuario: "el
 * camión a veces tiene que buscar pollitos de otro sector; necesita una orden por
 * el total, el camionero no necesita saber a qué cliente van"). Es la que va a la
 * incubadora: número de viaje (VP-), día de nacimiento, camión y la cantidad
 * total. SIN clientes. Las órdenes de cada cliente siguen igual.
 */
const copiaCamion = (viaje, total, etiqueta) => {
  const campo = (label, valor) =>
    valor ? `<div class="campo"><label>${label}</label><span>${escapeHtml(String(valor))}</span></div>` : "";
  return `
  <section class="copia">
    <div class="cab">
      <div>
        <div class="empresa">TRIGOTUC AVÍCOLA</div>
        <div class="sub">Orden de carga del camión — Pollitos BB</div>
      </div>
      <div class="num">
        <div class="etiqueta">${etiqueta}</div>
        <div class="n">${escapeHtml(viaje.numero || "")}</div>
        <div class="sub">Emisión: ${formatearFechaLocal(viaje.fechaEmision || new Date())}</div>
      </div>
    </div>

    <h3>Camión</h3>
    <div class="grilla">
      ${campo("Patente", viaje.patente)}
      ${campo("Chofer", viaje.chofer)}
      ${campo("Celular", viaje.telefonoChofer)}
      ${viaje.fechaNacimiento ? campo("Nacimiento", formatearFechaLocal(viaje.fechaNacimiento)) : ""}
    </div>

    <h3>Carga</h3>
    <table>
      <tr><td>Pollitos BB a cargar (total)</td><td class="der" style="font-size:22px;font-weight:800;">${fmt(total)}</td></tr>
    </table>

    <div class="firmas">
      <div class="firma"><div class="linea"></div><span>Entregó (incubadora)</span></div>
      <div class="firma"><div class="linea"></div><span>Recibió (chofer)</span></div>
    </div>
  </section>`;
};

export const imprimirOrdenCamionPollitos = (viaje, total) =>
  imprimirHtml(
    hojaA4(`Camión ${escapeHtml(viaje.numero || "")}`, copiaCamion(viaje, total, "ORIGINAL") + copiaCamion(viaje, total, "DUPLICADO"))
  );

// Todo junto (14/12): primero la hoja del camión (solo el total) y después una
// hoja por cliente, en un solo documento.
export const imprimirCamionYClientesPollitos = (viaje, total, ordenes) =>
  imprimirHtml(
    hojaA4(
      `Camión ${escapeHtml(viaje.numero || "")}`,
      [
        copiaCamion(viaje, total, "ORIGINAL") + copiaCamion(viaje, total, "DUPLICADO"),
        ...ordenes.map((o) => copia(o, "ORIGINAL") + copia(o, "DUPLICADO")),
      ]
        .map((h, i, a) => `<div style="${i < a.length - 1 ? "page-break-after: always;" : ""}">${h}</div>`)
        .join("")
    )
  );
