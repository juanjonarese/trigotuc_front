import React, { useEffect, useMemo, useState } from "react";
import Swal from "sweetalert2";
import { obtenerCompensacionDisponible, registrarCompensacion } from "../services/api";
import { nombreEmpresa } from "../utils/empresas";
import { formatearFechaLocal } from "../utils/dateUtils";
import { escapeHtml } from "../utils/escapeHtml";

const pesos = (n) => Number(n || 0).toLocaleString("es-AR", { style: "currency", currency: "ARS" });
const r2 = (n) => Math.round(n * 100) / 100;

/**
 * Compensación entre las cuentas de un cliente (2026-12-20, solo superadmin): el saldo
 * a favor en una empresa cancela lo que debe en la otra. Se ELIGEN los comprobantes
 * que cancela y cuánto de cada uno (pedido del usuario); el importe es la suma.
 * No entra ni sale plata. Back: services/compensacionCuenta.services.js.
 */
const CompensarModal = ({ clienteId, clienteNombre, onClose, onHecho }) => {
  const [disp, setDisp] = useState(null);
  const [par, setPar] = useState(0);
  const [imputar, setImputar] = useState({}); // { [comprobanteId]: "importe" }
  const [observaciones, setObservaciones] = useState("");
  const [guardando, setGuardando] = useState(false);

  useEffect(() => {
    obtenerCompensacionDisponible(clienteId)
      .then(setDisp)
      .catch((e) => { Swal.fire("Error", e.message, "error"); onClose(); });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clienteId]);

  // Las combinaciones posibles: a favor en una empresa y deuda en la otra.
  const pares = useMemo(() => (disp
    ? Object.keys(disp).flatMap((d) => Object.keys(disp)
      .filter((h) => h !== d && disp[d].aFavor > 0.005 && disp[h].debe > 0.005)
      .map((h) => ({ desde: d, hacia: h })))
    : []), [disp]);
  const actual = pares[par] || null;
  const aFavor = actual ? disp[actual.desde].aFavor : 0;
  const pendientes = actual ? disp[actual.hacia].pendientes : [];
  const total = r2(Object.values(imputar).reduce((a, v) => a + (Number(v) || 0), 0));
  const leQueda = r2(aFavor - total);

  const elegirPar = (i) => { setPar(i); setImputar({}); };
  const tildar = (p, si) => {
    const nuevo = { ...imputar };
    if (si) {
      const libre = r2(aFavor - total);
      nuevo[p._id] = String(r2(Math.max(0, Math.min(libre, p.pendiente))));
    } else delete nuevo[p._id];
    setImputar(nuevo);
  };

  const guardar = async () => {
    if (!actual) return;
    if (!(total > 0)) return Swal.fire("Elegí los comprobantes", "Tildá los comprobantes que cancela la compensación.", "warning");
    if (total > aFavor + 0.005) return Swal.fire("Pasa el saldo a favor", `Tiene ${pesos(aFavor)} a favor en ${nombreEmpresa(actual.desde)} y elegiste ${pesos(total)}.`, "warning");
    const excedido = pendientes.find((p) => Number(imputar[p._id] || 0) > p.pendiente + 0.005);
    if (excedido) return Swal.fire("Importe de más", `Al ${excedido.numero} le faltan ${pesos(excedido.pendiente)}.`, "warning");
    setGuardando(true);
    try {
      const c = await registrarCompensacion({
        cliente: clienteId, desde: actual.desde, hacia: actual.hacia, observaciones: observaciones.trim() || undefined,
        imputaciones: Object.entries(imputar).filter(([, v]) => Number(v) > 0).map(([id, v]) => ({ comprobante: id, importe: Number(v) })),
      });
      Swal.fire({ icon: "success", title: c.numero, timer: 3500, showConfirmButton: false,
        html: `${pesos(c.importe)} del saldo a favor de ${escapeHtml(nombreEmpresa(c.desde))}: cancela ${c.imputaciones.map((i) => escapeHtml(i.numero)).join(", ")} de ${escapeHtml(nombreEmpresa(c.hacia))}.` });
      onHecho?.(c);
    } catch (e) {
      setGuardando(false);
      Swal.fire("Error", e.message, "error");
    }
  };

  return (
    <>
      <div className="modal d-block" tabIndex="-1" role="dialog">
        <div className="modal-dialog modal-lg" role="document">
          <div className="modal-content">
            <div className="modal-header">
              <h5 className="modal-title"><i className="bi bi-arrow-left-right me-2"></i>Compensar cuentas{clienteNombre ? ` — ${clienteNombre}` : ""}</h5>
              <button type="button" className="btn-close" onClick={onClose} disabled={guardando}></button>
            </div>
            <div className="modal-body">
              {!disp ? (
                <div className="text-center py-4"><span className="spinner-border"></span></div>
              ) : pares.length === 0 ? (
                <div className="text-muted">No tiene saldo a favor en una empresa y deuda en la otra: no hay nada para compensar.</div>
              ) : (
                <>
                  <label className="form-label fw-semibold small mb-1">Qué se compensa</label>
                  <select className="form-select mb-3" value={par} onChange={(e) => elegirPar(Number(e.target.value))}>
                    {pares.map((p, i) => (
                      <option key={i} value={i}>
                        Saldo a favor en {nombreEmpresa(p.desde)} ({pesos(disp[p.desde].aFavor)}) → lo que debe en {nombreEmpresa(p.hacia)} ({pesos(disp[p.hacia].debe)})
                      </option>
                    ))}
                  </select>

                  <label className="form-label fw-semibold small mb-1">Qué comprobantes de {nombreEmpresa(actual.hacia)} cancela</label>
                  <table className="table table-sm align-middle mb-1">
                    <thead className="table-light">
                      <tr>
                        <th style={{ width: "2rem" }}></th><th>Comprobante</th><th>Fecha</th>
                        <th className="text-end">Total</th><th className="text-end">Pendiente</th>
                        <th className="text-end" style={{ width: "11rem" }}>Cancela</th>
                      </tr>
                    </thead>
                    <tbody>
                      {pendientes.map((p) => {
                        const elegido = imputar[p._id] !== undefined;
                        return (
                          <tr key={p._id} className={elegido ? "" : "text-muted"}>
                            <td>
                              <input type="checkbox" className="form-check-input" checked={elegido}
                                onChange={(e) => tildar(p, e.target.checked)} />
                            </td>
                            <td className="fw-semibold">
                              {p.numero}
                              {p.pagado > 0 && <span className="badge bg-warning text-dark ms-2">pago parcial</span>}
                            </td>
                            <td className="small">{formatearFechaLocal(p.fecha)}</td>
                            <td className="text-end small">{pesos(p.total)}</td>
                            <td className="text-end fw-semibold">{pesos(p.pendiente)}</td>
                            <td className="text-end">
                              <div className="input-group input-group-sm">
                                <span className="input-group-text">$</span>
                                <input type="number" min="0" step="0.01" className="form-control text-end"
                                  value={imputar[p._id] ?? ""} disabled={!elegido}
                                  onChange={(e) => setImputar({ ...imputar, [p._id]: e.target.value })} />
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                  <div className="small text-end mb-3">
                    Compensa <strong>{pesos(total)}</strong>
                    {leQueda >= 0
                      ? <span className="ms-2 text-success">· le quedan {pesos(leQueda)} a favor en {nombreEmpresa(actual.desde)}</span>
                      : <span className="ms-2 text-danger fw-semibold">· pasa el saldo a favor por {pesos(-leQueda)}</span>}
                  </div>

                  <label className="form-label fw-semibold small mb-1">Observaciones</label>
                  <input className="form-control mb-2" value={observaciones} onChange={(e) => setObservaciones(e.target.value)} />
                  <div className="small text-muted">
                    No entra ni sale plata. Queda un movimiento "Compensación" en cada empresa y queda informado que{" "}
                    {nombreEmpresa(actual.desde)} le debe a {nombreEmpresa(actual.hacia)} lo compensado. Se anula desde cualquiera de los dos movimientos.
                  </div>
                </>
              )}
            </div>
            <div className="modal-footer">
              <button className="btn btn-outline-secondary" onClick={onClose} disabled={guardando}>Cancelar</button>
              {pares.length > 0 && (
                <button className="btn btn-primary" onClick={guardar} disabled={guardando || !(total > 0) || leQueda < -0.005}>
                  {guardando ? <span className="spinner-border spinner-border-sm me-1"></span> : <i className="bi bi-arrow-left-right me-1"></i>}
                  Compensar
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

export default CompensarModal;
