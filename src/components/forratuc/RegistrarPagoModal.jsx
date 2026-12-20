import React, { useState, useEffect, useMemo } from "react";
import Swal from "sweetalert2";
import BuscadorCliente from "../BuscadorCliente";
import PagosForratuc from "./PagosForratuc";
import { pagoVacio, pagosParaEnviar, sumaPagos } from "../../utils/forratuc/pagosForratuc";
import { obtenerFechaHoy, formatearFechaLocal } from "../../utils/dateUtils";
import { imprimirReciboForratuc } from "../../utils/forratuc/imprimirForratuc";
import { obtenerCuentaClienteForratuc, registrarCobroForratuc, obtenerPollitosClienteForratuc } from "../../services/api";
import { imprimirReciboAvicola } from "../../utils/imprimirCtaCteAvicola";
import { manejarAutorizacion } from "../../utils/forratuc/autorizacionForratuc";

const pesos = (n) =>
  new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS" }).format(Number(n || 0));
const r2 = (n) => Math.round(n * 100) / 100;

// Reparte el importe entre los comprobantes, en el orden en que vienen (los que
// tienen un pago parcial primero, después el más viejo).
const repartir = (importe, pendientes) => {
  let resta = r2(importe);
  const salida = {};
  for (const p of pendientes) {
    if (resta <= 0) break;
    const va = Math.min(resta, p.pendiente);
    salida[p._id] = String(va);
    resta = r2(resta - va);
  }
  return salida;
};

/**
 * Registrar un pago a cuenta corriente de Forratuc (recibo REC-0001). Lo usan
 * Cuentas corrientes y Pagos (2026-10-30).
 *
 * Desde el 2026-11-06 (pedido del usuario) el pago elige QUÉ COMPROBANTES
 * cancela: se listan los presupuestos pendientes del cliente (el que quedó con
 * saldo, primero), el importe se reparte solo y se corrige a mano. Lo que sobra
 * queda A CUENTA (saldo a favor). Se cobra también con transferencia, cheque y
 * e-cheq (`mediosCobro`).
 */
// La Avícola lo usa también (2026-12-03, cuenta corriente de la avícola) pasándole
// sus funciones: `obtenerCuenta`, `registrar`, `imprimir`, el campo del id en la
// imputación y cómo se llama el comprobante. Sin esas props, Forratuc como siempre.
const RegistrarPagoModal = ({
  clientes, mediosPago, clienteInicial = "", onClose, onRegistrado,
  obtenerCuenta = obtenerCuentaClienteForratuc, registrar = registrarCobroForratuc,
  imprimir = imprimirReciboForratuc, campoImputacion = "presupuesto", etiquetaComprobante = "Comprobante",
  // Pago a PROVEEDORES (2026-12-14): el mismo modal con otra persona y otro papel.
  campoPersona = "cliente", textos = {}, datosExtra = {},
}) => {
  const T = {
    persona: "Cliente", faltaPersona: "Elegí a quién se le cobra.", comoPago: "Cómo pagó",
    documento: "Recibo", boton: "Registrar e imprimir recibo", saldoEsDeuda: false, ...textos,
  };
  const [cobro, setCobro] = useState(() => ({
    cliente: clienteInicial, fecha: obtenerFechaHoy(), pagos: [pagoVacio()], observaciones: "",
  }));
  const [cuentaDe, setCuentaDe] = useState(null); // { cliente, saldo, pendientes, saldoAFavor }
  const [imputar, setImputar] = useState({});     // { [presupuestoId]: "importe" }
  const [manual, setManual] = useState(false);    // el usuario tocó el reparto
  const [saving, setSaving] = useState(false);

  // Cuenta del cliente elegido (saldo y comprobantes pendientes). Se guarda con
  // su cliente: al cambiar de cliente la anterior deja de valer sola.
  useEffect(() => {
    if (!cobro.cliente) return;
    let vigente = true;
    obtenerCuenta(cobro.cliente)
      .then((c) => vigente && setCuentaDe({
        cliente: cobro.cliente, saldo: c.saldo, pendientes: c.pendientes || [], saldoAFavor: c.saldoAFavor || 0,
      }))
      .catch(() => {});
    return () => { vigente = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cobro.cliente]);
  const cuenta = cobro.cliente && cuentaDe?.cliente === cobro.cliente ? cuentaDe : null;
  const pendientes = useMemo(() => cuenta?.pendientes || [], [cuenta]);
  const saldo = cuenta?.saldo ?? null;

  // Pollitos en el mismo cobro (2026-12-20, pedido del cliente): solo en el cobro de
  // Forratuc. Lo pendiente de pollitos del cliente en la Avícola; lo que se tilda va a un
  // recibo de la Avícola en la caja de pollitos (se rinde aparte). No se reparte solo.
  const conPollitos = registrar === registrarCobroForratuc && campoPersona === "cliente";
  const [pollitosDe, setPollitosDe] = useState(null); // { cliente, lista }
  const [imputarPollitos, setImputarPollitos] = useState({}); // { [comprobanteId]: "importe" }
  useEffect(() => {
    if (!conPollitos || !cobro.cliente) return;
    let vigente = true;
    obtenerPollitosClienteForratuc(cobro.cliente)
      .then((lista) => vigente && setPollitosDe({ cliente: cobro.cliente, lista: lista || [] }))
      .catch(() => vigente && setPollitosDe({ cliente: cobro.cliente, lista: [] }));
    return () => { vigente = false; };
  }, [conPollitos, cobro.cliente]);
  const pendientesPollitos = pollitosDe?.cliente === cobro.cliente ? pollitosDe.lista : [];
  const totalPollitos = r2(Object.values(imputarPollitos).reduce((a, v) => a + (Number(v) || 0), 0));

  const total = sumaPagos(cobro.pagos);
  // Lo de Forratuc es lo que pagó menos lo que va a pollitos.
  const totalPropio = r2(total - totalPollitos);
  // Mientras no lo toque, el reparto sigue al importe.
  const reparto = manual ? imputar : repartir(Math.max(0, totalPropio), pendientes);
  const imputado = r2(Object.values(reparto).reduce((a, v) => a + (Number(v) || 0), 0));
  const aCuenta = r2(totalPropio - imputado);

  const tocar = (id, valor) => {
    setImputar({ ...reparto, [id]: valor });
    setManual(true);
  };
  const tildar = (p, si) => {
    const nuevo = { ...reparto };
    if (si) {
      const libre = r2(totalPropio - imputado);
      nuevo[p._id] = String(libre > 0 ? Math.min(libre, p.pendiente) : p.pendiente);
    } else delete nuevo[p._id];
    setImputar(nuevo);
    setManual(true);
  };
  const tildarPollitos = (p, si) => {
    const nuevo = { ...imputarPollitos };
    if (si) nuevo[p._id] = String(p.pendiente);
    else delete nuevo[p._id];
    setImputarPollitos(nuevo);
  };
  const elegirCliente = (id) => {
    setCobro((c) => ({ ...c, cliente: id }));
    setImputar({});
    setImputarPollitos({});
    setManual(false);
  };

  const guardar = async () => {
    if (!cobro.cliente) return Swal.fire(`Falta el ${T.persona.toLowerCase()}`, T.faltaPersona, "warning");
    if (!(total > 0)) return Swal.fire("Falta el importe", "Cargá cuánto pagó.", "warning");
    if (aCuenta < 0) return Swal.fire("Se imputa de más", `Los comprobantes elegidos suman ${pesos(imputado + totalPollitos)} y el pago es de ${pesos(total)}.`, "warning");
    const excedido = pendientes.find((p) => Number(reparto[p._id] || 0) > p.pendiente + 0.005)
      || pendientesPollitos.find((p) => Number(imputarPollitos[p._id] || 0) > p.pendiente + 0.005);
    if (excedido) return Swal.fire("Importe de más", `Al comprobante ${excedido.numero} le faltan ${pesos(excedido.pendiente)}.`, "warning");
    return enviar({
      ...datosExtra,
      [campoPersona]: cobro.cliente,
      fecha: cobro.fecha,
      pagos: pagosParaEnviar(cobro.pagos, mediosPago),
      imputaciones: Object.entries(reparto)
        .filter(([, v]) => Number(v) > 0)
        .map(([id, v]) => ({ [campoImputacion]: id, importe: Number(v) })),
      ...(totalPollitos > 0 && {
        pollitos: Object.entries(imputarPollitos).filter(([, v]) => Number(v) > 0)
          .map(([id, v]) => ({ comprobante: id, importe: Number(v) })),
      }),
      observaciones: cobro.observaciones.trim() || undefined,
    });
  };

  // Con fecha anterior a hoy, Forratuc pide autorización (2026-12-04): el
  // superadmin confirma y se reintenta; los demás la piden.
  const enviar = async (datos) => {
    setSaving(true);
    try {
      const recibo = await registrar(datos);
      const cli = clientes.find((c) => c._id === cobro.cliente);
      // Con pollitos (20/12): dos recibos, el de Forratuc (si hubo) y el de la Avícola.
      const pollitos = recibo.cobroPollitos || null;
      const hayPropio = !pollitos || recibo.recibo;
      if (hayPropio) imprimir(recibo, { medios: mediosPago, cliente: cli, [campoPersona]: cli });
      else imprimirReciboAvicola(pollitos, { medios: mediosPago, cliente: cli });
      const resumen = hayPropio
        ? ((recibo.imputaciones || []).length
          ? `Cancela ${recibo.imputaciones.map((i) => i.numero).join(", ")}${aCuenta > 0 ? ` y ${pesos(aCuenta)} a cuenta` : ""}.`
          : `${pesos(recibo.total)} a cuenta.`)
        : "";
      const textoPollitos = pollitos
        ? `${hayPropio ? "<br/>" : ""}Pollitos: recibo <strong>${pollitos.numero}</strong> de la Avícola por ${pesos(pollitos.total)} (${pollitos.imputaciones.map((i) => i.numero).join(", ")}), en tu caja de pollitos.`
        : "";
      if (pollitos && hayPropio) {
        // El navegador puede frenar una segunda ventana: el de pollitos, con el botón.
        const r = await Swal.fire({
          icon: "success", title: `${T.documento} ${recibo.numero} + ${pollitos.numero}`,
          html: `${resumen}${textoPollitos}<br/><span class="text-muted">Se abrió la impresión del de Forratuc.</span>`,
          confirmButtonText: "Imprimir el de pollitos", showCancelButton: true, cancelButtonText: "Listo",
        });
        if (r.isConfirmed) imprimirReciboAvicola(pollitos, { medios: mediosPago, cliente: cli });
      } else {
        Swal.fire({ icon: "success", title: `${T.documento} ${hayPropio ? recibo.numero : pollitos.numero}`, html: `${resumen}${textoPollitos}<br/><span class="text-muted">Se abrió la impresión.</span>`, timer: 3500, showConfirmButton: false });
      }
      onRegistrado?.(recibo);
    } catch (err) {
      setSaving(false);
      if (registrar === registrarCobroForratuc && await manejarAutorizacion(err, (extra) => enviar({ ...datos, ...extra }))) return;
      Swal.fire("Error", err.message || "No se pudo registrar el pago.", "error");
    }
  };

  return (
    <>
      <div className="modal d-block" tabIndex="-1" role="dialog">
        <div className="modal-dialog modal-xl" role="document">
          <div className="modal-content">
            <div className="modal-header">
              <h5 className="modal-title"><i className="bi bi-cash-coin me-2"></i>Registrar pago</h5>
              <button type="button" className="btn-close" onClick={onClose} disabled={saving}></button>
            </div>
            <div className="modal-body">
              <div className="row g-3 mb-3">
                <div className="col-12 col-md-7">
                  <label className="form-label fw-semibold small mb-1">{T.persona}</label>
                  <BuscadorCliente clientes={clientes} value={cobro.cliente} onChange={elegirCliente} />
                  {saldo != null && (
                    <div className="small mt-1">
                      {T.saldoEsDeuda
                        ? <>Le debemos: <strong className={saldo > 0 ? "text-danger" : ""}>{pesos(saldo)}</strong></>
                        : <>Saldo actual: <strong className={saldo > 0 ? "text-danger" : ""}>{pesos(saldo ? -saldo : 0)}</strong></>}{/* deuda en negativo (12/12) */}
                      {totalPropio > 0 && <> · queda en <strong>{pesos(saldo - totalPropio)}</strong></>}
                      {cuenta.saldoAFavor > 0 && <span className="text-success ms-2">(tiene {pesos(cuenta.saldoAFavor)} a favor)</span>}
                    </div>
                  )}
                </div>
                <div className="col-6 col-md-3">
                  <label className="form-label fw-semibold small mb-1">Fecha</label>
                  <input type="date" className="form-control" value={cobro.fecha}
                    onChange={(e) => setCobro((c) => ({ ...c, fecha: e.target.value }))} />
                  {registrar === registrarCobroForratuc && cobro.fecha < obtenerFechaHoy() && (
                    <div className="form-text text-warning-emphasis">Fecha anterior a hoy: necesita autorización del superadmin.</div>
                  )}
                </div>
              </div>

              <label className="form-label fw-semibold small mb-1">{T.comoPago}</label>
              <PagosForratuc medios={mediosPago} pagos={cobro.pagos}
                onChange={(pagos) => setCobro((c) => ({ ...c, pagos }))} />

              {/* ── Qué comprobantes cancela ── */}
              {cuenta && (
                <div className="mt-3">
                  <div className="d-flex flex-wrap align-items-center gap-2 mb-1">
                    <label className="form-label fw-semibold small mb-0">Qué comprobantes cancela</label>
                    {manual && (
                      <button type="button" className="btn btn-sm btn-link p-0" onClick={() => { setManual(false); setImputar({}); }}>
                        repartir solo (del más viejo al más nuevo)
                      </button>
                    )}
                  </div>
                  {pendientes.length === 0 ? (
                    <div className="small text-muted">No tiene comprobantes pendientes: el pago queda a cuenta.</div>
                  ) : (
                    <table className="table table-sm align-middle mb-1">
                      <thead className="table-light">
                        <tr>
                          <th style={{ width: "2rem" }}></th><th>{etiquetaComprobante}</th><th>Fecha</th>
                          <th className="text-end">Total</th><th className="text-end">Pagado</th><th className="text-end">Pendiente</th>
                          <th className="text-end" style={{ width: "11rem" }}>Cancela</th>
                        </tr>
                      </thead>
                      <tbody>
                        {pendientes.map((p) => {
                          const elegido = reparto[p._id] !== undefined;
                          const valor = reparto[p._id] ?? "";
                          const salda = elegido && Math.abs(Number(valor) - p.pendiente) < 0.005;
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
                              <td className="text-end small">{p.pagado > 0 ? pesos(p.pagado) : "—"}</td>
                              <td className="text-end fw-semibold">{pesos(p.pendiente)}</td>
                              <td className="text-end">
                                <div className="input-group input-group-sm">
                                  <span className="input-group-text">$</span>
                                  <input type="number" min="0" step="0.01" className={`form-control text-end ${salda ? "border-success" : ""}`}
                                    value={valor} disabled={!elegido} onChange={(e) => tocar(p._id, e.target.value)} />
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  )}
                  {/* Pollitos de la Avícola en el mismo cobro (20/12). */}
                  {conPollitos && pendientesPollitos.length > 0 && (
                    <div className="border rounded p-2 mb-2" style={{ background: "#fff8e1" }}>
                      <div className="fw-semibold small mb-1">
                        <i className="bi bi-egg me-1"></i>Pollitos que debe en la Avícola
                        <span className="fw-normal text-muted ms-2">
                          tildá los que paga ahora: van a un recibo de la Avícola en tu <strong>caja de pollitos</strong> (se rinden aparte; efectivo, Mercado Pago o transferencia)
                        </span>
                      </div>
                      <table className="table table-sm align-middle mb-0">
                        <tbody>
                          {pendientesPollitos.map((p) => {
                            const elegido = imputarPollitos[p._id] !== undefined;
                            return (
                              <tr key={p._id} className={elegido ? "" : "text-muted"}>
                                <td style={{ width: "2rem" }}>
                                  <input type="checkbox" className="form-check-input" checked={elegido}
                                    onChange={(e) => tildarPollitos(p, e.target.checked)} />
                                </td>
                                <td className="fw-semibold">{p.numero}</td>
                                <td className="small">{formatearFechaLocal(p.fecha)}</td>
                                <td className="text-end small">{pesos(p.total)}</td>
                                <td className="text-end fw-semibold">{pesos(p.pendiente)}</td>
                                <td className="text-end" style={{ width: "11rem" }}>
                                  <div className="input-group input-group-sm">
                                    <span className="input-group-text">$</span>
                                    <input type="number" min="0" step="0.01" className="form-control text-end"
                                      value={imputarPollitos[p._id] ?? ""} disabled={!elegido}
                                      onChange={(e) => setImputarPollitos({ ...imputarPollitos, [p._id]: e.target.value })} />
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                  {total > 0 && (
                    <div className="small text-end">
                      {totalPollitos > 0 && <span className="me-2">Pollitos <strong>{pesos(totalPollitos)}</strong> ·</span>}
                      Cancela <strong>{pesos(imputado)}</strong>
                      {aCuenta > 0 && <span className="ms-2 text-success">· {pesos(aCuenta)} quedan a cuenta (saldo a favor)</span>}
                      {aCuenta < 0 && <span className="ms-2 text-danger fw-semibold">· se imputan {pesos(-aCuenta)} de más</span>}
                    </div>
                  )}
                </div>
              )}

              <label className="form-label fw-semibold small mt-3 mb-1">Observaciones</label>
              <textarea className="form-control" rows={2} value={cobro.observaciones}
                onChange={(e) => setCobro((c) => ({ ...c, observaciones: e.target.value }))} />
            </div>
            <div className="modal-footer">
              <button className="btn btn-outline-secondary" onClick={onClose} disabled={saving}>Cancelar</button>
              <button className="btn btn-success" onClick={guardar} disabled={saving}>
                {saving ? <span className="spinner-border spinner-border-sm me-1"></span> : <i className="bi bi-printer me-1"></i>}
                {T.boton}
              </button>
            </div>
          </div>
        </div>
      </div>
      <div className="modal-backdrop show"></div>
    </>
  );
};

export default RegistrarPagoModal;
