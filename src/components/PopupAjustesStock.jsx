import React, { useCallback, useEffect, useState } from "react";
import Swal from "sweetalert2";
import {
  listarSolicitudesAjuste, aprobarSolicitudAjuste, rechazarSolicitudAjuste,
  obtenerAutorizacionesForratuc, resolverAutorizacionForratuc,
} from "../services/api";
import { esSuperadmin } from "../utils/pedidoAjuste";
import { DetalleVenta } from "./forratuc/AutorizacionesForratuc";
import { tienePermiso } from "../utils/permisos";
import { cadaTanto } from "../utils/sondeo";

/**
 * Popup de PEDIDOS DE AJUSTE DE STOCK para el superadmin (2026-12-14, pedido del
 * usuario: "cuando alguien quiera ajustar el stock, que le llegue al superadmin
 * un popup con el pedido"). Montado en el Layout: sale en cualquier pantalla.
 *
 * Pregunta cada 30 s por los pendientes. Si hay uno que todavía no vio, abre el
 * popup con todos: qué se ajusta, dónde, quién, por qué y cada renglón
 * (había → queda). Aprobar APLICA el ajuste; rechazar pide el motivo. "Más
 * tarde" lo cierra hasta que llegue otro; mientras queden pendientes hay un
 * botón abajo a la izquierda para volver a abrirlo.
 *
 * Desde el 16/12 (pedido del usuario: "el cliente que no cumple las condiciones de
 * pago, para una nueva operación tienen que pedir autorización, como con el ajuste
 * de stock") muestra también los pedidos de AUTORIZACIÓN DE CRÉDITO (autorizacionForratuc:
 * venta en cta. cte. o orden de carga a un cliente bloqueado, cobro con fecha anterior).
 * La venta por presupuesto y la orden de carga se EMITEN al autorizarlas (28/12: lo
 * cargado viaja en el pedido). Los demás no se aplican al aprobar: quien lo pidió vuelve a emitir (vale ese
 * día y una vez).
 *
 * Desde el 28/12 lo ve también quien tenga el permiso de autorizar devoluciones de
 * clientes: a él le salen solo esas (`puedeResolver`, lo dice el back).
 */
const CADA_MS = 30000;
const CLAVE_VISTOS = "ajustesStockVistos";

const leerVistos = () => {
  try { return new Set(JSON.parse(sessionStorage.getItem(CLAVE_VISTOS) || "[]")); } catch { return new Set(); }
};
const guardarVistos = (ids) => {
  try { sessionStorage.setItem(CLAVE_VISTOS, JSON.stringify([...ids])); } catch { /* sin storage: se vuelve a mostrar */ }
};

const fmt = (n) => Number(n || 0).toLocaleString("es-AR", { maximumFractionDigits: 2 });
const pesos = (n) => Number(n || 0).toLocaleString("es-AR", { style: "currency", currency: "ARS" });
const fechaDia = (d) => (d ? new Date(d).toLocaleDateString("es-AR", { timeZone: "UTC" }) : "");
const QUE_SE_PIDE = {
  venta_bloqueada: (a) => `Venta en cuenta corriente a ${a.clienteNombre} por hasta ${pesos(a.importe)}`,
  orden_carga_bloqueada: (a) => `Orden de carga del frigorífico para ${a.clienteNombre} por hasta ${pesos(a.importe)}`,
  cobro_fecha_anterior: (a) => `Cobro de ${a.clienteNombre} con fecha ${fechaDia(a.fecha)}`,
};
const fechaHora = (d) => (d ? new Date(d).toLocaleString("es-AR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) : "");

const PopupAjustesStock = () => {
  const superadmin = esSuperadmin();
  const soy = tienePermiso("forratuc.stock.autorizar-devoluciones"); // el superadmin tiene todo
  const [pendientes, setPendientes] = useState([]);
  const [creditos, setCreditos] = useState([]); // autorizaciones de crédito pendientes (16/12)
  const [abierto, setAbierto] = useState(false);
  const [ocupado, setOcupado] = useState(null); // id del que se está resolviendo

  const cargar = useCallback(async () => {
    try {
      const [lista, autos] = await Promise.all([
        listarSolicitudesAjuste(),
        superadmin ? obtenerAutorizacionesForratuc("pendiente").catch(() => []) : [],
      ]);
      const arr = (Array.isArray(lista) ? lista : []).filter((s) => s.puedeResolver && s.estado === "pendiente");
      const cred = (Array.isArray(autos) ? autos : []).filter((a) => a.estado === "pendiente");
      setPendientes(arr);
      setCreditos(cred);
      const vistos = leerVistos();
      if ([...arr, ...cred].some((s) => !vistos.has(s._id))) setAbierto(true);
      if (arr.length + cred.length === 0) setAbierto(false);
    } catch { /* sin conexión: se reintenta en el próximo turno */ }
  }, [superadmin]);

  useEffect(() => {
    if (!soy) return undefined;
    cargar();
    return cadaTanto(cargar, CADA_MS);
  }, [soy, cargar]);

  const total = pendientes.length + creditos.length;
  if (!soy || total === 0) return null;

  const masTarde = () => {
    guardarVistos(new Set([...leerVistos(), ...pendientes.map((s) => s._id), ...creditos.map((a) => a._id)]));
    setAbierto(false);
  };

  const aprobar = async (s) => {
    const { isConfirmed } = await Swal.fire({
      icon: "question", title: `¿Aprobar el ${s.numero}?`, text: `Se aplica ya: ${s.titulo} — ${s.vista?.lugar || ""}.`,
      showCancelButton: true, confirmButtonText: "Sí, aprobar y aplicar", cancelButtonText: "Volver", confirmButtonColor: "#198754",
    });
    if (!isConfirmed) return;
    setOcupado(s._id);
    try {
      const r = await aprobarSolicitudAjuste(s._id);
      Swal.fire({ icon: "success", title: `${s.numero} aprobado`, text: r.resultado ? `Quedó aplicado: ${r.resultado}.` : "Quedó aplicado.", timer: 2200, showConfirmButton: false });
    } catch (err) {
      Swal.fire("No se pudo aplicar", err.message, "warning");
    } finally {
      setOcupado(null);
      cargar();
    }
  };

  const rechazar = async (s) => {
    const { value, isConfirmed } = await Swal.fire({
      title: `¿Rechazar el ${s.numero}?`, input: "text", inputLabel: "Por qué no se aprueba (le llega a quien lo pidió)",
      inputValidator: (v) => (!v?.trim() ? "Escribí el motivo." : undefined),
      showCancelButton: true, confirmButtonText: "Rechazar", cancelButtonText: "Volver", confirmButtonColor: "#dc3545",
    });
    if (!isConfirmed) return;
    setOcupado(s._id);
    try {
      await rechazarSolicitudAjuste(s._id, value.trim());
    } catch (err) {
      Swal.fire("No se pudo rechazar", err.message, "warning");
    } finally {
      setOcupado(null);
      cargar();
    }
  };

  // Autorización de crédito: aprobar = puede volver a emitir hoy, una vez.
  const resolverCredito = async (a, accion) => {
    let data = {};
    if (accion === "aprobar") {
      const { isConfirmed } = await Swal.fire({
        icon: "question", title: "¿Autorizar?", text: `${QUE_SE_PIDE[a.tipo]?.(a) || a.detalle}. ${a.datos ? (a.tipo === "orden_carga_bloqueada" ? "La orden se emite en el acto." : "El presupuesto se emite en el acto.") : `${a.solicitadoPor?.nombreUsuario || "Quien lo pidió"} va a poder emitirlo hoy, una vez.`}`,
        showCancelButton: true, confirmButtonText: "Sí, autorizar", cancelButtonText: "Volver", confirmButtonColor: "#198754",
      });
      if (!isConfirmed) return;
    } else {
      const r = await Swal.fire({
        title: "¿Rechazar el pedido?", input: "text", inputPlaceholder: "Motivo (opcional, le llega a quien lo pidió)",
        showCancelButton: true, confirmButtonText: "Rechazar", cancelButtonText: "Volver", confirmButtonColor: "#dc3545",
      });
      if (!r.isConfirmed) return;
      data = { motivo: r.value?.trim() || undefined };
    }
    setOcupado(a._id);
    try {
      const res = await resolverAutorizacionForratuc(a._id, accion, data);
      if (accion === "aprobar") {
        Swal.fire({ icon: "success", title: "Autorizado", text: res?.presupuesto || res?.despacho
          ? `Se emitió ${res.despacho ? "la orden" : "el presupuesto"} ${res.usadaEn}. A ${a.solicitadoPor?.nombreUsuario || "quien lo pidió"} le llega el aviso.`
          : `A ${a.solicitadoPor?.nombreUsuario || "quien lo pidió"} le llega el aviso: ya puede emitir.`, timer: 2200, showConfirmButton: false });
      }
    } catch (err) {
      Swal.fire("No se pudo", err.message, "warning");
    } finally {
      setOcupado(null);
      cargar();
    }
  };

  return (
    <>
      {!abierto && (
        <button type="button" className="btn btn-warning shadow position-fixed d-flex align-items-center gap-2"
          style={{ left: 16, bottom: 16, zIndex: 1040 }} onClick={() => setAbierto(true)}>
          <i className="bi bi-shield-exclamation"></i>
          {total} {total === 1 ? "pedido" : "pedidos"} por autorizar
        </button>
      )}

      {abierto && (
        <>
          <div className="modal d-block" tabIndex="-1" role="dialog" style={{ zIndex: 1060 }}>
            <div className="modal-dialog modal-lg modal-dialog-scrollable" role="document">
              <div className="modal-content">
                <div className="modal-header bg-warning-subtle">
                  <h5 className="modal-title">
                    <i className="bi bi-shield-exclamation me-2 text-warning"></i>
                    {total === 1 ? "Pedido de autorización" : `${total} pedidos de autorización`}
                  </h5>
                  <button type="button" className="btn-close" onClick={masTarde} aria-label="Cerrar"></button>
                </div>
                <div className="modal-body">
                  {/* Crédito (16/12): cliente que no cumple las condiciones de pago. */}
                  {creditos.map((a) => (
                    <div key={a._id} className="card mb-3 border-danger">
                      <div className="card-body">
                        <div className="d-flex flex-wrap justify-content-between gap-2 mb-2">
                          <div>
                            <div className="fw-bold"><i className="bi bi-person-lock me-1 text-danger"></i>{QUE_SE_PIDE[a.tipo]?.(a) || a.tipo}</div>
                            {a.detalle && <div className="small text-danger">{a.detalle}</div>}
                          </div>
                          <div className="small text-muted text-end">
                            Pide <strong className="text-body">{a.solicitadoPor?.nombreUsuario || "—"}</strong>
                            <div>{fechaHora(a.createdAt)}</div>
                          </div>
                        </div>
                        {a.motivo && <div className="small mb-2"><span className="text-muted">Motivo:</span> {a.motivo}</div>}
                        <DetalleVenta vista={a.vista} />
                        <div className="small text-muted mb-2">
                          {a.datos
                            ? `Si lo autorizás, ${a.tipo === "orden_carga_bloqueada" ? "la orden" : "el presupuesto"} se emite en el acto a nombre de quien lo pidió.`
                            : "Si lo autorizás, quien lo pidió vuelve a emitir: vale hoy y una sola vez."}
                        </div>
                        {a.error && (
                          <div className="alert alert-danger py-1 px-2 small mb-2">
                            <i className="bi bi-exclamation-triangle me-1"></i>La última vez no se pudo emitir: {a.error}
                          </div>
                        )}
                        <div className="d-flex gap-2 justify-content-end">
                          <button type="button" className="btn btn-outline-danger btn-sm" disabled={!!ocupado} onClick={() => resolverCredito(a, "rechazar")}>
                            <i className="bi bi-x-lg me-1"></i>Rechazar
                          </button>
                          <button type="button" className="btn btn-success btn-sm" disabled={!!ocupado} onClick={() => resolverCredito(a, "aprobar")}>
                            {ocupado === a._id
                              ? <span className="spinner-border spinner-border-sm me-1"></span>
                              : <i className="bi bi-check-lg me-1"></i>}
                            Autorizar
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                  {pendientes.map((s) => (
                    <div key={s._id} className="card mb-3 border-warning">
                      <div className="card-body">
                        <div className="d-flex flex-wrap justify-content-between gap-2 mb-2">
                          <div>
                            <div className="fw-bold">{s.titulo} <span className="text-muted fw-normal">· {s.numero}</span></div>
                            <div className="small"><i className="bi bi-geo-alt me-1"></i>{s.vista?.lugar}</div>
                          </div>
                          <div className="small text-muted text-end">
                            Pide <strong className="text-body">{s.solicitadoPor?.nombreUsuario || "—"}</strong>
                            <div>{fechaHora(s.createdAt)}</div>
                          </div>
                        </div>
                        {s.vista?.aviso && (
                          <div className="alert alert-danger fw-semibold py-2 mb-2">
                            <i className="bi bi-exclamation-triangle-fill me-2"></i>{s.vista.aviso}
                          </div>
                        )}
                        {s.vista?.credito && <div className="alert alert-info small py-2 mb-2"><i className="bi bi-cash-coin me-1"></i>{s.vista.credito}</div>}
                        {s.motivo && <div className="small mb-2"><span className="text-muted">Motivo:</span> {s.motivo}</div>}
                        <div className="table-responsive">
                          <table className="table table-sm align-middle mb-2 small">
                            <thead className="table-light">
                              <tr><th>{s.encabezado || "Producto"}</th><th className="text-end">Había</th><th className="text-end">Cambia</th><th className="text-end">Queda</th></tr>
                            </thead>
                            <tbody>
                              {(s.vista?.lineas || []).map((l, i) => (
                                <tr key={i}>
                                  <td>{l.nombre}</td>
                                  <td className="text-end">{fmt(l.antes)}</td>
                                  <td className={`text-end fw-semibold ${l.cambio < 0 ? "text-danger" : "text-success"}`}>
                                    {l.cambio > 0 ? "+" : ""}{fmt(l.cambio)} {l.unidad}
                                  </td>
                                  <td className="text-end">{fmt(l.despues)}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                        <div className="small text-muted mb-2">
                          {s.nota || 'Lo de "había" es al momento del pedido; al aprobar se aplica la misma diferencia sobre el stock de ese momento.'}
                        </div>
                        {s.error && (
                          <div className="alert alert-danger py-1 px-2 small mb-2">
                            <i className="bi bi-exclamation-triangle me-1"></i>La última vez no se pudo aplicar: {s.error}
                          </div>
                        )}
                        <div className="d-flex gap-2 justify-content-end">
                          <button type="button" className="btn btn-outline-danger btn-sm" disabled={!!ocupado} onClick={() => rechazar(s)}>
                            <i className="bi bi-x-lg me-1"></i>Rechazar
                          </button>
                          <button type="button" className="btn btn-success btn-sm" disabled={!!ocupado} onClick={() => aprobar(s)}>
                            {ocupado === s._id
                              ? <span className="spinner-border spinner-border-sm me-1"></span>
                              : <i className="bi bi-check-lg me-1"></i>}
                            Aprobar
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
                <div className="modal-footer">
                  <button type="button" className="btn btn-outline-secondary" onClick={masTarde}>Más tarde</button>
                </div>
              </div>
            </div>
          </div>
          <div className="modal-backdrop show" style={{ zIndex: 1055 }}></div>
        </>
      )}
    </>
  );
};

export default PopupAjustesStock;
