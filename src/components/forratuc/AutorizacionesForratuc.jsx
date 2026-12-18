import React, { useEffect, useState } from "react";
import Swal from "sweetalert2";
import { escapeHtml } from "../../utils/escapeHtml";
import { cadaTanto } from "../../utils/sondeo";
import { obtenerAutorizacionesForratuc, resolverAutorizacionForratuc } from "../../services/api";

/**
 * Pedidos de autorización de Forratuc (2026-12-04): venta en cuenta corriente a
 * un cliente bloqueado (mora o tope) y cobro con fecha anterior a hoy.
 *   - El superadmin ve los pendientes (de `tipo`, o todos) y los acepta o rechaza.
 *   - Los demás ven los suyos de los últimos días (con la respuesta) y pueden
 *     cancelar el que espera. Aceptado, se vuelve a emitir: vale ese día y una vez.
 * Se carga solo; `recargar` (un número) lo fuerza desde la página.
 */
const pesos = (n) =>
  new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS" }).format(Number(n || 0));
const fechaHora = (d) => (d ? new Date(d).toLocaleString("es-AR", { dateStyle: "short", timeStyle: "short" }) : "");
const fechaDia = (d) => (d ? new Date(d).toISOString().slice(0, 10).split("-").reverse().join("/") : "");

const ESTADO = {
  pendiente: { texto: "Esperando", clase: "bg-warning text-dark" },
  aprobada: { texto: "Aceptada: volvé a emitir (vale hoy)", clase: "bg-success" },
  usada: { texto: "Usada", clase: "bg-secondary" },
  rechazada: { texto: "Rechazada", clase: "bg-danger" },
  cancelada: { texto: "Cancelada", clase: "bg-secondary" },
};

const queSePide = (a) =>
  a.tipo === "venta_bloqueada"
    ? <>Venta en cuenta corriente a <strong>{a.clienteNombre}</strong> por hasta <strong>{pesos(a.importe)}</strong></>
    : a.tipo === "orden_carga_bloqueada"
    ? <>Orden de carga del frigorífico para <strong>{a.clienteNombre}</strong> por hasta <strong>{pesos(a.importe)}</strong></>
    : <>Cobro de <strong>{a.clienteNombre}</strong> con fecha <strong>{fechaDia(a.fecha)}</strong></>;

const AutorizacionesForratuc = ({ tipo, recargar = 0 }) => {
  const esSuperadmin = localStorage.getItem("rolUsuario") === "superadmin";
  const [lista, setLista] = useState([]);
  const [trabajando, setTrabajando] = useState(null);

  const cargar = async () => {
    try {
      const todas = await obtenerAutorizacionesForratuc(esSuperadmin ? "pendiente" : undefined);
      const delTipo = (Array.isArray(todas) ? todas : []).filter((a) => !tipo || a.tipo === tipo);
      // Los demás: las suyas de los últimos 3 días, para ver la respuesta.
      const desde = Date.now() - 3 * 86400000;
      setLista(esSuperadmin ? delTipo : delTipo.filter((a) => +new Date(a.createdAt) >= desde).slice(0, 8));
    } catch {
      setLista([]);
    }
  };
  useEffect(() => {
    cargar();
    return cadaTanto(cargar, 60000);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tipo, recargar]);

  const resolver = async (a, accion) => {
    let data = {};
    if (accion === "rechazar") {
      const r = await Swal.fire({
        title: "Rechazar el pedido",
        input: "text",
        inputPlaceholder: "Motivo (opcional, le llega al que lo pidió)",
        showCancelButton: true,
        confirmButtonText: "Rechazar",
        confirmButtonColor: "#dc3545",
        cancelButtonText: "Volver",
      });
      if (!r.isConfirmed) return;
      data = { motivo: r.value?.trim() || undefined };
    }
    setTrabajando(a._id);
    try {
      await resolverAutorizacionForratuc(a._id, accion, data);
      if (accion === "aprobar")
        Swal.fire({ toast: true, position: "top-end", timer: 3000, showConfirmButton: false, icon: "success",
          title: `Aceptado: ${escapeHtml(a.solicitadoPor?.nombreUsuario || "")} ya puede emitir.` });
      cargar();
    } catch (e) {
      Swal.fire("Error", e.message || "No se pudo.", "error");
    } finally {
      setTrabajando(null);
    }
  };

  if (lista.length === 0) return null;
  return (
    <div className="card border-warning mb-3">
      <div className="card-header bg-warning-subtle fw-semibold small">
        <i className="bi bi-shield-exclamation me-1"></i>
        {esSuperadmin ? `Pedidos de autorización (${lista.length})` : "Tus pedidos de autorización"}
      </div>
      <ul className="list-group list-group-flush">
        {lista.map((a) => {
          const est = ESTADO[a.estado] || ESTADO.pendiente;
          return (
            <li key={a._id} className="list-group-item small">
              <div className="d-flex flex-wrap align-items-start gap-2">
                <div className="flex-grow-1">
                  <div>{queSePide(a)}</div>
                  <div className="text-muted">
                    {esSuperadmin ? <>Pide <strong>{a.solicitadoPor?.nombreUsuario || "—"}</strong> · </> : null}
                    {fechaHora(a.createdAt)} · Motivo: <em>{a.motivo}</em>
                  </div>
                  {a.detalle && <div className="text-danger-emphasis mt-1">{a.detalle}</div>}
                  {a.motivoRechazo && <div className="text-danger mt-1">Rechazo: {a.motivoRechazo}</div>}
                  {a.usadaEn && <div className="text-muted mt-1">Usada en {a.usadaEn}</div>}
                </div>
                {esSuperadmin ? (
                  <div className="d-flex gap-1">
                    <button className="btn btn-sm btn-success" disabled={trabajando === a._id} onClick={() => resolver(a, "aprobar")}>
                      <i className="bi bi-check-lg me-1"></i>Aceptar
                    </button>
                    <button className="btn btn-sm btn-outline-danger" disabled={trabajando === a._id} onClick={() => resolver(a, "rechazar")}>
                      Rechazar
                    </button>
                  </div>
                ) : (
                  <div className="d-flex align-items-center gap-1">
                    <span className={`badge ${est.clase}`}>{est.texto}</span>
                    {a.estado === "pendiente" && (
                      <button className="btn btn-sm btn-outline-secondary" disabled={trabajando === a._id} onClick={() => resolver(a, "cancelar")}>
                        Cancelar
                      </button>
                    )}
                  </div>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
};

export default AutorizacionesForratuc;
