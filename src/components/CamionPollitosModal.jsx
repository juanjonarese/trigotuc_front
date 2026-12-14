import React, { useMemo, useState } from "react";
import Swal from "sweetalert2";
import { emitirCamionPollitos } from "../services/api";
import { imprimirOrdenesCargaPollitos, imprimirOrdenCamionPollitos } from "../utils/imprimirOrdenCargaPollitos";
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
  const [elegidas, setElegidas] = useState(() => candidatas.map((l) => l._id));
  const [datos, setDatos] = useState({ patente: "", chofer: "", telefonoChofer: "" });
  const [saving, setSaving] = useState(false);
  const [hecho, setHecho] = useState(null); // respuesta del back

  const total = candidatas.filter((l) => elegidas.includes(l._id)).reduce((a, l) => a + l.cantidad, 0);
  const alternar = (id) => setElegidas((e) => (e.includes(id) ? e.filter((x) => x !== id) : [...e, id]));

  const emitir = async () => {
    setSaving(true);
    try {
      // En el orden de la lista.
      const reservas = candidatas.filter((l) => elegidas.includes(l._id)).map((l) => l._id);
      const r = await emitirCamionPollitos({ reservas, ...datos });
      setHecho(r);
      onEmitido?.();
    } catch (err) {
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
              <form onSubmit={(e) => { e.preventDefault(); emitir(); }}>
                <div className="modal-body">
                  <div className="small text-muted mb-2">
                    Nacimiento {formatearFechaLocal(fila.fechaNacimiento)}
                    {!fila.nacio && " · todavía no nacieron: la orden queda pendiente y se entrega cuando nazcan"}
                    <span className="badge bg-warning text-dark ms-2">En desarrollo</span>
                  </div>
                  {candidatas.length === 0 ? (
                    <div className="alert alert-light border small">No hay clientes sin orden en esta carga.</div>
                  ) : (
                    <>
                      <div className="d-flex justify-content-between small mb-1">
                        <span className="fw-semibold">Clientes que van en este camión</span>
                        <button type="button" className="btn btn-link btn-sm p-0"
                          onClick={() => setElegidas(elegidas.length === candidatas.length ? [] : candidatas.map((l) => l._id))}>
                          {elegidas.length === candidatas.length ? "Ninguno" : "Todos"}
                        </button>
                      </div>
                      <ul className="list-group small mb-3">
                        {candidatas.map((l) => (
                          <li key={l._id} className="list-group-item d-flex align-items-center gap-2">
                            <input type="checkbox" className="form-check-input m-0" checked={elegidas.includes(l._id)} onChange={() => alternar(l._id)} id={`cam-${l._id}`} />
                            <label htmlFor={`cam-${l._id}`} className="flex-grow-1 mb-0">{nombre(l.cliente)}</label>
                            <strong>{fmt(l.cantidad)}</strong>
                          </li>
                        ))}
                      </ul>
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
                    </>
                  )}
                </div>
                <div className="modal-footer">
                  <span className="me-auto small">Total: <strong>{fmt(total)}</strong> pollitos</span>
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
                    Camión <strong>{hecho.viaje.numero}</strong>: {hecho.ordenes.length} orden{hecho.ordenes.length === 1 ? "" : "es"}, {fmt(hecho.total)} pollitos.
                  </div>
                  <ul className="list-group small mb-3">
                    {hecho.ordenes.map((o) => (
                      <li key={o._id} className="list-group-item d-flex justify-content-between">
                        <span>{o.numero} · {nombre(o.cliente)}</span>
                        <span>{fmt(o.cantidad)} · código <strong>{o.codigoRetiro}</strong></span>
                      </li>
                    ))}
                  </ul>
                  <div className="d-grid gap-2">
                    <button className="btn btn-primary"
                      onClick={() => imprimirOrdenCamionPollitos({ ...hecho.viaje, fechaNacimiento: hecho.viaje.fechaNacimiento || fila.fechaNacimiento }, hecho.total)}>
                      <i className="bi bi-truck me-1"></i>Imprimir la orden del camión (solo el total, para la incubadora)
                    </button>
                    <button className="btn btn-outline-secondary" onClick={() => imprimirOrdenesCargaPollitos(hecho.ordenes)}>
                      <i className="bi bi-printer me-1"></i>Imprimir las órdenes de los clientes (una hoja por cliente)
                    </button>
                    <button className="btn text-white" style={{ background: "#25D366" }} onClick={() => whatsapp(hecho.viaje.telefonoChofer)}>
                      <i className="bi bi-whatsapp me-1"></i>WhatsApp al camionero
                    </button>
                    <button className="btn btn-outline-success" onClick={() => whatsapp("")}>
                      <i className="bi bi-whatsapp me-1"></i>WhatsApp a la incubadora (elegís el contacto)
                    </button>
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
