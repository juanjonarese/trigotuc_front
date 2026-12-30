import React, { useMemo, useState } from "react";
import Swal from "sweetalert2";
import { registrarNotaCuenta } from "../services/api";
import { nombreEmpresa } from "../utils/empresas";
import { formatearFechaLocal } from "../utils/dateUtils";
import { avisarPedidoAjuste } from "../utils/pedidoAjuste";

const pesos = (n) => Number(n || 0).toLocaleString("es-AR", { style: "currency", currency: "ARS" });
const r2 = (n) => Math.round(n * 100) / 100;

/**
 * Nota de crédito o débito a mano (2026-12-30, pedido del cliente: "ajuste a
 * presupuesto positivo o negativo"): corrige el importe de un presupuesto en cuenta
 * corriente (Forratuc) o de una orden de carga (Avícola) sin tocarlo. Si no la carga
 * el superadmin, queda pendiente de su autorización.
 * Back: services/notaCuenta.services.js. `cuenta` = la de cuentas corrientes del grupo.
 */
const NotaCuentaModal = ({ cuenta, empresaInicial = "", onClose, onHecho }) => {
  // Lo que se puede ajustar, con lo que vale hoy (su total + débitos − créditos y devoluciones).
  const comprobantes = useMemo(() => {
    const cambio = new Map();
    for (const m of cuenta.movimientos) {
      const id = m.documento.nota?.documento || m.documento.devolucion?.presupuesto;
      if (id) cambio.set(String(id), (cambio.get(String(id)) || 0) + (m.debe || 0) - (m.haber || 0));
    }
    return cuenta.movimientos
      .filter((m) => (m.empresa === "forratuc" ? m.tipo === "presupuesto"
        : ["orden_carga", "orden_pollitos"].includes(m.documento.origen) && !m.documento.sinPrecio))
      .map((m) => ({ _id: String(m._id), empresa: m.empresa, numero: m.numero, fecha: m.fecha, concepto: m.concepto,
        total: m.debe, vale: r2(m.debe + (cambio.get(String(m._id)) || 0)) }))
      .reverse(); // el más nuevo primero
  }, [cuenta]);
  const empresas = [...new Set(comprobantes.map((c) => c.empresa))];

  const [empresa, setEmpresa] = useState(empresas.includes(empresaInicial) ? empresaInicial : empresas[0] || "");
  const [tipo, setTipo] = useState("credito");
  const [documento, setDocumento] = useState("");
  const [importe, setImporte] = useState("");
  const [motivo, setMotivo] = useState("");
  const [guardando, setGuardando] = useState(false);

  const elegido = comprobantes.find((c) => c._id === documento) || null;
  const n = Number(importe) || 0;
  const pasa = tipo === "credito" && elegido && n > elegido.vale + 0.005;
  const listo = elegido && n > 0 && motivo.trim() && !pasa;

  const guardar = async () => {
    if (!listo) return;
    setGuardando(true);
    try {
      const nota = await registrarNotaCuenta({ empresa, tipo, documento, importe: n, motivo: motivo.trim() });
      if (await avisarPedidoAjuste(nota, "La nota")) return onHecho?.(null);
      onHecho?.({ ...nota, empresa });
    } catch (e) {
      setGuardando(false);
      Swal.fire("Error", e.message, "error");
    }
  };

  return (
    <>
      <div className="modal d-block" tabIndex="-1" role="dialog">
        <div className="modal-dialog" role="document">
          <div className="modal-content">
            <div className="modal-header">
              <h5 className="modal-title"><i className="bi bi-plus-slash-minus me-2"></i>Nota de crédito / débito — {cuenta.cliente.razonSocial}</h5>
              <button type="button" className="btn-close" onClick={onClose} disabled={guardando} aria-label="Cerrar"></button>
            </div>
            <div className="modal-body">
              {comprobantes.length === 0 ? (
                <div className="text-muted">
                  No tiene presupuestos en cuenta corriente ni órdenes de carga con precio: no hay nada para ajustar.
                </div>
              ) : (
                <>
                  <div className="btn-group w-100 mb-1">
                    <button type="button" className={`btn ${tipo === "credito" ? "btn-danger" : "btn-outline-secondary"}`} onClick={() => setTipo("credito")}>Crédito</button>
                    <button type="button" className={`btn ${tipo === "debito" ? "btn-success" : "btn-outline-secondary"}`} onClick={() => setTipo("debito")}>Débito</button>
                  </div>
                  <div className="small text-muted mb-3">
                    {tipo === "credito" ? "Se le cobró de más: baja lo que debe." : "Se le cobró de menos: sube lo que debe."}
                  </div>

                  {empresas.length > 1 && (
                    <>
                      <label className="form-label fw-semibold small mb-1" htmlFor="nota-empresa">Empresa</label>
                      <select id="nota-empresa" className="form-select mb-3" value={empresa} onChange={(e) => { setEmpresa(e.target.value); setDocumento(""); }}>
                        {empresas.map((e) => <option key={e} value={e}>{nombreEmpresa(e)}</option>)}
                      </select>
                    </>
                  )}

                  <label className="form-label fw-semibold small mb-1" htmlFor="nota-documento">Qué {empresa === "forratuc" ? "presupuesto" : "orden de carga"} ajusta</label>
                  <select id="nota-documento" className="form-select mb-3" value={documento} onChange={(e) => setDocumento(e.target.value)}>
                    <option value="">Elegí…</option>
                    {comprobantes.filter((c) => c.empresa === empresa).map((c) => (
                      <option key={c._id} value={c._id}>
                        {c.numero} · {formatearFechaLocal(c.fecha)} · {pesos(c.total)}{c.vale !== c.total ? ` (con sus notas, ${pesos(c.vale)})` : ""}
                      </option>
                    ))}
                  </select>

                  <label className="form-label fw-semibold small mb-1" htmlFor="nota-importe">Importe de la nota</label>
                  <div className="input-group mb-1">
                    <span className="input-group-text">$</span>
                    <input id="nota-importe" type="number" min="0" step="0.01" className={`form-control ${pasa ? "is-invalid" : ""}`} value={importe} onChange={(e) => setImporte(e.target.value)} />
                  </div>
                  <div className={`small mb-3 ${pasa ? "text-danger fw-semibold" : "text-muted"}`}>
                    {!elegido ? "Solo la diferencia, no el total del comprobante."
                      : pasa ? `No puede pasar lo que vale el ${elegido.numero}: ${pesos(elegido.vale)}.`
                      : `El ${elegido.numero} pasa de ${pesos(elegido.vale)} a ${pesos(r2(elegido.vale + (tipo === "credito" ? -n : n)))}.`}
                  </div>

                  <label className="form-label fw-semibold small mb-1" htmlFor="nota-motivo">Motivo</label>
                  <input id="nota-motivo" className="form-control mb-2" value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="Ej.: precio mal cargado" />
                  <div className="small text-muted">
                    No mueve stock ni caja. Si el cliente devolvió mercadería, cargala como devolución en Stock.
                  </div>
                </>
              )}
            </div>
            <div className="modal-footer">
              <button className="btn btn-outline-secondary" onClick={onClose} disabled={guardando}>Cancelar</button>
              {comprobantes.length > 0 && (
                <button className="btn btn-primary" onClick={guardar} disabled={guardando || !listo}>
                  {guardando ? <span className="spinner-border spinner-border-sm me-1"></span> : <i className="bi bi-check-lg me-1"></i>}
                  Guardar nota de {tipo === "credito" ? "crédito" : "débito"}
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
      <div className="modal-backdrop show"></div>
    </>
  );
};

export default NotaCuentaModal;
