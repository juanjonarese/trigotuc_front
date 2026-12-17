import React, { useMemo, useState } from "react";
import Swal from "sweetalert2";
import { escapeHtml } from "../utils/escapeHtml";
import { emitirCamionPollitos } from "../services/api";
import { imprimirOrdenesCargaPollitos, imprimirOrdenCamionPollitos, imprimirCamionYClientesPollitos } from "../utils/imprimirOrdenCargaPollitos";
import { normalizarWhatsapp } from "../utils/whatsappUtils";
import { formatearFechaLocal } from "../utils/dateUtils";

/**
 * Camión de pollitos desde el Plan (2026-12-06, puntos 2 y 4 del cliente; EN
 * DESARROLLO: solo superadmin). De UNA carga (un día de nacimiento) se eligen los
 * clientes —todos o algunos: "se imprimen algunos un día antes y otros quedan a la
 * espera"— y se emite una orden por cliente, todas en el mismo viaje. Se puede
 * desde el pase a la nacedora. Después: imprimir las órdenes (una hoja por cliente)
 * y el WhatsApp al camionero / a la incubadora, que lleva SOLO la cantidad a cargar.
 */
const fmt = (n) => Number(n || 0).toLocaleString("es-AR");
const nombre = (c) => c?.razonSocial || c?.nombre || "Cliente";

const mensajeCargaPollitos = (viaje, total, fechaNacimiento) =>
  [
    `*Carga de pollitos ${viaje.numero}*`,
    fechaNacimiento ? `Nacimiento: ${formatearFechaLocal(fechaNacimiento)}` : "",
    [viaje.patente && `Camión ${viaje.patente}`, viaje.chofer && `Chofer ${viaje.chofer}`].filter(Boolean).join(" · "),
    "",
    `Cargar *${fmt(total)} pollitos BB*`,
  ].filter((l, i) => l || i === 3).join("\n");

const CamionPollitosModal = ({ fila, onCerrar, onEmitido }) => {
  const candidatas = useMemo(
    () => fila.lineas.filter((l) => l.destino === "cliente" && !l.orden && !l.proyectada && l.estado === "reservada"),
    [fila]
  );
  // Arranca sin tildar (14/12): se tildan hasta llegar a lo que va a buscar el camión.
  const [elegidas, setElegidas] = useState([]);
  // Cuántos pollitos va a buscar el camión (14/12, pedido del usuario: "tildo órdenes y me
  // va sumando hasta tener la cantidad deseada"). Solo de guía: no se manda al back.
  const [objetivo, setObjetivo] = useState("");
  const [datos, setDatos] = useState({ patente: "", chofer: "", telefonoChofer: "" });
  const [saving, setSaving] = useState(false);
  const [hecho, setHecho] = useState(null); // respuesta del back

  // Punto de retiro (14/12): los que retiran en la INCUBADORA no van en el camión
  // (solo su orden); el resto, a la forrajería en el camión.
  // Por defecto, donde retiró cada cliente la última vez (14/12); se cambia a mano.
  const [enIncubadora, setEnIncubadora] = useState(() =>
    candidatas.filter((l) => l.cliente?.ultimoRetiroPollitos === "incubadora").map((l) => l._id)
  );
  const esIncub = (id) => enIncubadora.includes(id);
  const ponerRetiro = (id, incub) => setEnIncubadora((e) => (incub ? [...new Set([...e, id])] : e.filter((x) => x !== id)));
  const tildadas = candidatas.filter((l) => elegidas.includes(l._id));
  const total = tildadas.filter((l) => !esIncub(l._id)).reduce((a, l) => a + l.cantidad, 0);
  const totalIncub = tildadas.filter((l) => esIncub(l._id)).reduce((a, l) => a + l.cantidad, 0);
  const hayCamion = tildadas.some((l) => !esIncub(l._id));
  const meta = Number(objetivo) || 0;
  const falta = meta - total;
  const alternar = (id) => setElegidas((e) => (e.includes(id) ? e.filter((x) => x !== id) : [...e, id]));

  const emitir = async (confirmarFaltante = false) => {
    setSaving(true);
    try {
      // En el orden de la lista.
      const reservas = candidatas.filter((l) => elegidas.includes(l._id)).map((l) => l._id);
      const retiroIncubadora = reservas.filter((id) => esIncub(id));
      const r = await emitirCamionPollitos({ reservas, retiroIncubadora, ...(hayCamion ? datos : {}), ...(confirmarFaltante ? { confirmarFaltante: true } : {}) });
      setHecho(r);
      onEmitido?.();
    } catch (err) {
      // No alcanza el stock (17/12, pedido del usuario: "que salga el mensaje pero que les
      // permita emitir"): se avisa y se puede emitir igual; las que no entran quedan pendientes.
      if (err.codigo === "falta_stock") {
        setSaving(false);
        const { isConfirmed } = await Swal.fire({
          icon: "warning", title: "No alcanza el stock",
          html: `${escapeHtml(err.message)}<br><br>Si emitís igual, se emiten todas las órdenes y se entregan las de la forrajería mientras alcance el stock. <b>Las que no entran quedan pendientes</b>: después se entregan o se corrigen en Órdenes de carga.`,
          showCancelButton: true, confirmButtonText: "Emitir igual", cancelButtonText: "Volver a revisar",
        });
        if (isConfirmed) return emitir(true);
        return;
      }
      Swal.fire("No se pudo emitir", err.message, "warning");
    } finally {
      setSaving(false);
    }
  };

  const whatsapp = (tel) => {
    const texto = mensajeCargaPollitos(hecho.viaje, hecho.total, fila.fechaNacimiento);
    window.open(`https://wa.me/${normalizarWhatsapp(tel)}?text=${encodeURIComponent(texto)}`, "_blank", "noopener");
  };

  return (
    <>
      <div className="modal d-block" tabIndex="-1" style={{ zIndex: 1065 }}>
        <div className="modal-dialog">
          <div className="modal-content">
            <div className="modal-header">
              <h5 className="modal-title"><i className="bi bi-truck me-2"></i>Camión de pollitos</h5>
              <button type="button" className="btn-close" onClick={onCerrar} disabled={saving}></button>
            </div>

            {!hecho ? (
              <form onSubmit={(e) => { e.preventDefault(); emitir(false); }}>
                <div className="modal-body">
                  <div className="small text-muted mb-2">
                    Nacimiento {formatearFechaLocal(fila.fechaNacimiento)}
                    {!fila.nacio && " · todavía no nacieron: la orden queda pendiente y se entrega cuando nazcan"}
                  </div>
                  {candidatas.length === 0 ? (
                    <div className="alert alert-light border small">No hay clientes sin orden en esta carga.</div>
                  ) : (
                    <>
                      <div className="mb-2">
                        <label className="form-label small fw-semibold mb-1">¿Cuántos pollitos va a buscar el camión?</label>
                        <input type="number" min="0" className="form-control form-control-sm" placeholder="Ej. 15000 (opcional)"
                          value={objetivo} onChange={(e) => setObjetivo(e.target.value)} />
                      </div>
                      <div className={`alert py-2 small mb-2 ${!meta ? "alert-light border" : falta === 0 ? "alert-success" : falta > 0 ? "alert-info" : "alert-warning"}`}>
                        <div className="d-flex justify-content-between">
                          <span>Sumado: <strong className="fs-6">{fmt(total)}</strong>{meta ? <> de {fmt(meta)}</> : ""}</span>
                          {meta > 0 && (
                            <span className="fw-semibold">
                              {falta === 0 ? "Completo" : falta > 0 ? `Faltan ${fmt(falta)}` : `Se pasa ${fmt(-falta)}`}
                            </span>
                          )}
                        </div>
                        {meta > 0 && (
                          <div className="progress mt-1" style={{ height: 6 }}>
                            <div className={`progress-bar ${falta < 0 ? "bg-warning" : "bg-success"}`} style={{ width: `${Math.min(100, (total / meta) * 100)}%` }}></div>
                          </div>
                        )}
                      </div>
                      <div className="d-flex justify-content-between small mb-1">
                        <span className="fw-semibold">Tildá los clientes que van en este camión</span>
                        <button type="button" className="btn btn-link btn-sm p-0"
                          onClick={() => setElegidas(elegidas.length === candidatas.length ? [] : candidatas.map((l) => l._id))}>
                          {elegidas.length === candidatas.length ? "Ninguno" : "Todos"}
                        </button>
                      </div>
                      <ul className="list-group small mb-3">
                        {candidatas.map((l) => (
                          <li key={l._id} className="list-group-item d-flex align-items-center gap-2 flex-wrap">
                            <input type="checkbox" className="form-check-input m-0" checked={elegidas.includes(l._id)} onChange={() => alternar(l._id)} id={`cam-${l._id}`} />
                            <label htmlFor={`cam-${l._id}`} className="flex-grow-1 mb-0">{nombre(l.cliente)}</label>
                            {elegidas.includes(l._id) && (
                              <div className="btn-group btn-group-sm" role="group" title="Dónde retira">
                                <button type="button" className={`btn ${!esIncub(l._id) ? "btn-primary" : "btn-outline-primary"}`}
                                  onClick={() => ponerRetiro(l._id, false)}>
                                  <i className="bi bi-truck me-1"></i>Forrajería
                                </button>
                                <button type="button" className={`btn ${esIncub(l._id) ? "btn-secondary" : "btn-outline-secondary"}`}
                                  onClick={() => ponerRetiro(l._id, true)}>
                                  <i className="bi bi-house me-1"></i>Incubadora
                                </button>
                              </div>
                            )}
                            <strong style={{ minWidth: 60 }} className="text-end">{fmt(l.cantidad)}</strong>
                          </li>
                        ))}
                      </ul>
                      {totalIncub > 0 && (
                        <div className="small text-muted mb-2">
                          <i className="bi bi-house me-1"></i>Retiran en la incubadora: <strong>{fmt(totalIncub)}</strong> (solo su orden, no van en el camión)
                        </div>
                      )}
                      {hayCamion && (
                      <div className="row g-2">
                        <div className="col-4">
                          <input className="form-control form-control-sm text-uppercase" placeholder="Patente" value={datos.patente}
                            onChange={(e) => setDatos((d) => ({ ...d, patente: e.target.value }))} />
                        </div>
                        <div className="col-4">
                          <input className="form-control form-control-sm" placeholder="Chofer" value={datos.chofer}
                            onChange={(e) => setDatos((d) => ({ ...d, chofer: e.target.value }))} />
                        </div>
                        <div className="col-4">
                          <input className="form-control form-control-sm" placeholder="Celular del chofer" value={datos.telefonoChofer}
                            onChange={(e) => setDatos((d) => ({ ...d, telefonoChofer: e.target.value }))} />
                        </div>
                      </div>
                      )}
                    </>
                  )}
                </div>
                <div className="modal-footer">
                  <span className="me-auto small" title="Si la carga ya nació, las órdenes de la forrajería quedan entregadas y se descuenta el stock">En el camión: <strong>{fmt(total)}</strong>{totalIncub ? <> · incubadora {fmt(totalIncub)}</> : ""}</span>
                  <button type="button" className="btn btn-secondary" onClick={onCerrar} disabled={saving}>Cancelar</button>
                  <button type="submit" className="btn btn-success" disabled={saving || elegidas.length === 0}>
                    {saving ? "Emitiendo…" : `Emitir ${elegidas.length} orden${elegidas.length === 1 ? "" : "es"}`}
                  </button>
                </div>
              </form>
            ) : (
              <>
                <div className="modal-body">
                  <div className="alert alert-success small mb-3">
                    {hecho.viaje
                      ? <>Camión <strong>{hecho.viaje.numero}</strong>: {fmt(hecho.total)} pollitos a la forrajería.</>
                      : <>Sin camión: todos retiran en la incubadora.</>}
                    {hecho.totalIncubadora > 0 && <> Retiran en la incubadora: {fmt(hecho.totalIncubadora)}.</>}
                    {hecho.sinEntregar?.length > 0 && (
                      <div className="mt-1 text-danger">
                        <i className="bi bi-exclamation-triangle me-1"></i>
                        No alcanzó el stock: <strong>{hecho.sinEntregar.join(", ")}</strong> quedaron pendientes (se entregan o se corrigen en Órdenes de carga).
                      </div>
                    )}
                    {hecho.entregadas > 0
                      ? <div className="mt-1">Las de la forrajería quedaron <strong>entregadas</strong>: los pollitos ya se descontaron del stock.</div>
                      : hecho.viaje && <div className="mt-1">La carga todavía no nació: las órdenes quedan pendientes y se entregan cuando nazcan.</div>}
                  </div>
                  <ul className="list-group small mb-3">
                    {hecho.ordenes.map((o) => (
                      <li key={o._id} className="list-group-item d-flex justify-content-between">
                        <span>
                          {o.numero} · {nombre(o.cliente)}{" "}
                          {o.puntoRetiro === "incubadora"
                            ? <span className="badge bg-secondary">retira en la incubadora</span>
                            : <span className="badge bg-primary">en el camión</span>}{" "}
                          {o.estado === "entregada" && <span className="badge bg-success">entregada</span>}
                        </span>
                        <span>{fmt(o.cantidad)} · código <strong>{o.codigoRetiro}</strong></span>
                      </li>
                    ))}
                  </ul>
                  <div className="d-grid gap-2">
                    {hecho.viaje && (
                      <>
                        <button className="btn btn-success"
                          onClick={() => imprimirCamionYClientesPollitos({ ...hecho.viaje, fechaNacimiento: hecho.viaje.fechaNacimiento || fila.fechaNacimiento }, hecho.total, hecho.ordenes)}>
                          <i className="bi bi-printer-fill me-1"></i>Imprimir todo (la del camión + una por cliente)
                        </button>
                        <button className="btn btn-outline-primary"
                          onClick={() => imprimirOrdenCamionPollitos({ ...hecho.viaje, fechaNacimiento: hecho.viaje.fechaNacimiento || fila.fechaNacimiento }, hecho.total)}>
                          <i className="bi bi-truck me-1"></i>Imprimir la orden del camión (solo el total, para el camionero)
                        </button>
                      </>
                    )}
                    <button className={`btn ${hecho.viaje ? "btn-outline-secondary" : "btn-success"}`} onClick={() => imprimirOrdenesCargaPollitos(hecho.ordenes)}>
                      <i className="bi bi-printer me-1"></i>Imprimir las órdenes de los clientes (una hoja por cliente)
                    </button>
                    {hecho.viaje && (
                      <>
                        <button className="btn text-white" style={{ background: "#25D366" }} onClick={() => whatsapp(hecho.viaje.telefonoChofer)}>
                          <i className="bi bi-whatsapp me-1"></i>WhatsApp al camionero
                        </button>
                        <button className="btn btn-outline-success" onClick={() => whatsapp("")}>
                          <i className="bi bi-whatsapp me-1"></i>WhatsApp a la incubadora (elegís el contacto)
                        </button>
                      </>
                    )}
                  </div>
                  <div className="form-text">El WhatsApp lleva solo la cantidad de pollitos a cargar.</div>
                </div>
                <div className="modal-footer">
                  <button className="btn btn-secondary" onClick={onCerrar}>Cerrar</button>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
      <div className="modal-backdrop show" style={{ zIndex: 1060 }}></div>
    </>
  );
};

export default CamionPollitosModal;
