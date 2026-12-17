import React, { useState, useEffect } from "react";
import Swal from "sweetalert2";
import { CajaPorUsuarioPage } from "./ForratucCajaPage";
import { formatearFechaLocal } from "../../utils/dateUtils";
import { escapeHtml } from "../../utils/escapeHtml";
import {
  obtenerMiCajaPollitos, abrirCajaPollitos, obtenerCajaPollitos, listarCajasPollitos,
  guardarConteoCajaPollitos, cerrarCajaPollitos, reabrirCajaPollitos,
  obtenerPorCobrarPollitos, cobrarOrdenPollitos, anularCobroRendicionPollitos,
} from "../../services/api";

/**
 * Rendición de pollitos (2026-12-17, pedido del cliente: "es una caja diferente a la
 * de Forratuc, la manejan ellos pero son cajas distintas; cuando se hagan las entregas
 * con precio a los clientes tienen que rendir esa plata en el día").
 *
 * La misma pantalla que la Caja de Forratuc (`CajaPorUsuarioPage`): cada usuario abre
 * SU caja de pollitos, cobra y la cierra con el conteo. Arriba, las órdenes de pollitos
 * con algo por cobrar y el botón Cobrar (RCA- de la cuenta corriente de la Avícola,
 * imputado a esa orden). El que no paga, queda en su cuenta corriente.
 */
const pesos = (n) =>
  new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS" }).format(Number(n || 0));
const fmt = (n) => new Intl.NumberFormat("es-AR").format(Number(n || 0));

// ── Cobrar una orden ─────────────────────────────────────────────────────────
const CobrarModal = ({ orden, onCerrar, onCobrado }) => {
  const [montos, setMontos] = useState({ efectivo: String(orden.pendiente), mercado_pago: "", transferencia: "" });
  const [operaciones, setOperaciones] = useState({ mercado_pago: "", transferencia: "" });
  const [observaciones, setObservaciones] = useState("");
  const [saving, setSaving] = useState(false);
  const total = Object.values(montos).reduce((a, v) => a + (Number(v) || 0), 0);
  const dif = Math.round((total - orden.pendiente) * 100) / 100;

  const registrar = async (e) => {
    e.preventDefault();
    const pagos = Object.entries(montos)
      .filter(([, v]) => Number(v) > 0)
      .map(([medio, v]) => ({ medio, importe: Number(v), ...(operaciones[medio] !== undefined ? { operacion: operaciones[medio].trim() } : {}) }));
    if (!pagos.length) return Swal.fire("Falta el importe", "Cargá cuánto paga.", "warning");
    const sinOperacion = pagos.find((p) => p.medio !== "efectivo" && !p.operacion);
    if (sinOperacion)
      return Swal.fire("Falta el n° de operación", `Cargá el número de operación de ${sinOperacion.medio === "mercado_pago" ? "Mercado Pago" : "la transferencia"}.`, "warning");
    setSaving(true);
    try {
      const r = await cobrarOrdenPollitos({ comprobante: orden.comprobante, pagos, observaciones: observaciones.trim() });
      Swal.fire({
        icon: "success", title: `Cobro ${r.cobro.numero}`,
        text: dif > 0 ? `Pagó ${pesos(dif)} de más: quedan a cuenta del cliente.` : dif < 0 ? `Quedan ${pesos(-dif)} en su cuenta corriente.` : "Orden paga.",
        timer: 2200, showConfirmButton: false,
      });
      onCobrado();
    } catch (err) {
      Swal.fire("No se pudo cobrar", err.message, "error");
    } finally {
      setSaving(false);
    }
  };

  const Medio = ({ medio, etiqueta, conOperacion }) => (
    <div className="row g-2 align-items-center mb-2">
      <label className="col-4 col-form-label col-form-label-sm">{etiqueta}</label>
      <div className="col-4">
        <div className="input-group input-group-sm">
          <span className="input-group-text">$</span>
          <input type="number" min="0" step="0.01" className="form-control text-end sin-flechas"
            value={montos[medio]} onChange={(e) => setMontos((m) => ({ ...m, [medio]: e.target.value }))} />
        </div>
      </div>
      <div className="col-4">
        {conOperacion && (
          <input className="form-control form-control-sm" placeholder="N° de operación" data-minusculas
            value={operaciones[medio]} onChange={(e) => setOperaciones((o) => ({ ...o, [medio]: e.target.value }))} />
        )}
      </div>
    </div>
  );

  return (
    <div className="modal d-block" tabIndex="-1" style={{ background: "rgba(0,0,0,.4)" }}>
      <div className="modal-dialog">
        <form className="modal-content" onSubmit={registrar}>
          <div className="modal-header">
            <h5 className="modal-title"><i className="bi bi-cash-coin me-2 text-success"></i>Cobrar {orden.numero}</h5>
            <button type="button" className="btn-close" onClick={onCerrar} disabled={saving}></button>
          </div>
          <div className="modal-body">
            <div className="alert alert-light border small py-2">
              <strong>{orden.cliente.razonSocial}</strong> · {fmt(orden.pollitos)} pollitos × {pesos(orden.precioUnitario)} = {pesos(orden.total)}
              {orden.pagado > 0 && <> · ya pagó {pesos(orden.pagado)}</>}
              <div className="fw-semibold mt-1">Falta: {pesos(orden.pendiente)}</div>
            </div>
            {/* Llamados como función (no como componente) para que los inputs no pierdan el foco. */}
            {Medio({ medio: "efectivo", etiqueta: "Efectivo" })}
            {Medio({ medio: "mercado_pago", etiqueta: "Mercado Pago", conOperacion: true })}
            {Medio({ medio: "transferencia", etiqueta: "Transferencia", conOperacion: true })}
            <label className="form-label small mb-1 mt-2">Observaciones</label>
            <input className="form-control form-control-sm" value={observaciones} onChange={(e) => setObservaciones(e.target.value)} />
            <div className={`small mt-3 ${dif === 0 ? "text-success" : dif > 0 ? "text-primary" : "text-warning"}`}>
              Cobra {pesos(total)}.{" "}
              {dif === 0 ? "Queda paga." : dif > 0 ? `${pesos(dif)} de más: quedan a cuenta del cliente.` : `Quedan ${pesos(-dif)} en su cuenta corriente.`}
            </div>
          </div>
          <div className="modal-footer">
            <button type="button" className="btn btn-secondary" onClick={onCerrar} disabled={saving}>Cancelar</button>
            <button type="submit" className="btn btn-success" disabled={saving || total <= 0}>
              {saving ? "Registrando…" : "Registrar cobro"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

// ── Arriba: las órdenes de pollitos por cobrar ──────────────────────────────
const PorCobrar = ({ mia, alCambiar }) => {
  const [datos, setDatos] = useState(null);
  const [dias, setDias] = useState(30);
  const [busca, setBusca] = useState("");
  const [cobrando, setCobrando] = useState(null);
  const abierta = !!mia?.abierta;

  // Se recarga también cuando cambia la caja (un cobro o una anulación).
  useEffect(() => {
    let vivo = true;
    obtenerPorCobrarPollitos(dias)
      .then((d) => { if (vivo) setDatos(d); })
      .catch((err) => Swal.fire("Error", err.message || "No se pudieron leer las órdenes por cobrar.", "error"));
    return () => { vivo = false; };
  }, [dias, mia]);

  const q = busca.trim().toUpperCase();
  const lista = (datos?.ordenes || []).filter((o) => !q || o.cliente.razonSocial.toUpperCase().includes(q) || o.numero.includes(q));
  const totalPendiente = lista.reduce((a, o) => a + (o.sinPrecio ? 0 : o.pendiente), 0);

  return (
    <div className="card border-0 shadow-sm mb-4">
      <div className="card-header bg-white d-flex flex-wrap gap-2 align-items-center justify-content-between">
        <span className="fw-semibold">
          <i className="bi bi-egg-fried me-2 text-warning"></i>Órdenes de pollitos por cobrar
          {datos && <span className="text-muted fw-normal small ms-2">{lista.length} · {pesos(totalPendiente)}</span>}
        </span>
        <div className="d-flex flex-wrap gap-2 align-items-center">
          <input className="form-control form-control-sm" style={{ width: 200 }} placeholder="Buscar cliente u orden"
            value={busca} onChange={(e) => setBusca(e.target.value)} />
          <select className="form-select form-select-sm" style={{ width: "auto" }} value={dias} onChange={(e) => setDias(Number(e.target.value))}>
            <option value={7}>Últimos 7 días</option>
            <option value={30}>Últimos 30 días</option>
            <option value={90}>Últimos 90 días</option>
          </select>
        </div>
      </div>
      {!abierta && (
        <div className="alert alert-warning small m-2 mb-0 py-2">
          <i className="bi bi-lock me-1"></i>Para cobrar, primero abrí tu caja de pollitos (abajo).
        </div>
      )}
      <div className="table-responsive">
        <table className="table table-sm table-hover align-middle mb-0">
          <thead className="table-light">
            <tr>
              <th>Orden</th><th>Fecha</th><th>Cliente</th>
              <th className="text-end">Pollitos</th><th className="text-end">Precio</th><th className="text-end">Total</th>
              <th className="text-end">Pagado</th><th className="text-end">Falta</th><th></th>
            </tr>
          </thead>
          <tbody>
            {!datos ? (
              <tr><td colSpan={9} className="text-center py-3"><div className="spinner-border spinner-border-sm"></div></td></tr>
            ) : lista.length === 0 ? (
              <tr><td colSpan={9} className="text-center text-muted small py-3">No hay órdenes de pollitos por cobrar.</td></tr>
            ) : lista.map((o) => (
              <tr key={o.comprobante}>
                <td className="text-nowrap">
                  <strong>{o.numero}</strong>
                  {o.viaje && <span className="badge bg-primary-subtle text-primary ms-1">{o.viaje}</span>}
                  {o.estado === "pendiente" && <span className="badge bg-secondary ms-1">sin entregar</span>}
                </td>
                <td className="small text-nowrap">{formatearFechaLocal(o.fecha)}</td>
                <td>{o.cliente.razonSocial}</td>
                <td className="text-end">{fmt(o.pollitos)}</td>
                <td className="text-end text-nowrap">{o.sinPrecio ? <span className="badge bg-warning text-dark">falta precio</span> : pesos(o.precioUnitario)}</td>
                <td className="text-end text-nowrap">{o.sinPrecio ? "—" : pesos(o.total)}</td>
                <td className="text-end text-nowrap small">{o.pagado ? pesos(o.pagado) : "—"}</td>
                <td className="text-end text-nowrap fw-semibold">{o.sinPrecio ? "—" : pesos(o.pendiente)}</td>
                <td className="text-end">
                  <button className="btn btn-sm btn-success" disabled={!abierta || o.sinPrecio}
                    title={o.sinPrecio ? "Falta el precio de Pollitos BB en la lista de la Avícola del cliente" : !abierta ? "Abrí tu caja de pollitos" : "Cobrar"}
                    onClick={() => setCobrando(o)}>
                    <i className="bi bi-cash-coin me-1"></i>Cobrar
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {cobrando && (
        <CobrarModal orden={cobrando} onCerrar={() => setCobrando(null)}
          onCobrado={() => { setCobrando(null); alCambiar(); }} />
      )}
    </div>
  );
};

// ── Dentro de la caja: sus cobros, con Anular ───────────────────────────────
const CobrosDeLaCaja = ({ caja, esMia, esSuper, onCaja }) => {
  const cobros = caja.detalle.filter((d) => d.tipo === "cobro");
  const puedeAnular = esSuper || (esMia && caja.estado === "abierta");

  const anular = async (d) => {
    const { value: motivo, isConfirmed } = await Swal.fire({
      title: `¿Anular el cobro ${escapeHtml(d.numero)}?`,
      html: `${escapeHtml(d.cliente)} · ${escapeHtml(pesos(d.importe))}<br>La orden vuelve a quedar por cobrar.`,
      input: "text", inputPlaceholder: "Motivo", icon: "warning",
      showCancelButton: true, confirmButtonText: "Anular", cancelButtonText: "Volver", confirmButtonColor: "#dc3545",
      inputValidator: (v) => (!String(v || "").trim() ? "Escribí el motivo" : undefined),
    });
    if (!isConfirmed) return;
    try {
      onCaja(await anularCobroRendicionPollitos(d.id, motivo));
    } catch (err) {
      Swal.fire("No se pudo anular", err.message, "error");
    }
  };

  return (
    <div className="card border-0 shadow-sm mb-3">
      <div className="card-header bg-white fw-semibold">Cobros de esta caja</div>
      {cobros.length === 0 ? (
        <div className="card-body small text-muted">Todavía no se cobró nada con esta caja.</div>
      ) : (
        <div className="table-responsive">
          <table className="table table-sm align-middle mb-0">
            <thead className="table-light">
              <tr><th>Recibo</th><th>Cliente</th><th>Forma de pago</th><th className="text-end">Importe</th><th></th></tr>
            </thead>
            <tbody>
              {cobros.map((d) => (
                <tr key={d.id || d.numero} className={d.anulado ? "text-muted text-decoration-line-through" : ""}>
                  <td className="text-nowrap">{d.numero}</td>
                  <td>{d.cliente}</td>
                  <td className="small">{d.forma}</td>
                  <td className="text-end text-nowrap">{pesos(d.importe)}</td>
                  <td className="text-end">
                    {d.anulado ? <span className="badge bg-secondary">anulado</span> : puedeAnular && d.id && (
                      <button className="btn btn-sm btn-outline-danger border-0" title="Anular" onClick={() => anular(d)}>
                        <i className="bi bi-x-circle"></i>
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

const CONFIG_POLLITOS = {
  titulo: "Rendición de pollitos",
  icono: "bi-egg-fried",
  permisoTodas: "forratuc.rendicion-pollitos.todas",
  textoAbierta: "Ya podés cobrar los pollitos.",
  textoCerrada: "Para cobrar los pollitos tenés que abrirla (es otra caja, aparte de la de Forratuc).",
  tituloPapel: "RENDICIÓN DE POLLITOS",
  sinVentas: true,
  Arriba: PorCobrar,
  DetalleCaja: CobrosDeLaCaja,
  api: {
    mia: obtenerMiCajaPollitos, abrir: abrirCajaPollitos, obtener: obtenerCajaPollitos, listar: listarCajasPollitos,
    guardar: guardarConteoCajaPollitos, cerrar: cerrarCajaPollitos, reabrir: reabrirCajaPollitos,
  },
};

const RendicionPollitosPage = () => <CajaPorUsuarioPage config={CONFIG_POLLITOS} />;

export default RendicionPollitosPage;
