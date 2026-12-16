import React, { useCallback, useEffect, useMemo, useState } from "react";
import Swal from "sweetalert2";
import {
  obtenerConstantesRepartoForratuc,
  obtenerPresupuestosParaRepartoForratuc,
  listarRepartosForratuc,
  crearRepartoForratuc,
  editarRepartoForratuc,
  cargarRepartoForratuc,
  anularRepartoForratuc,
} from "../../services/api";
import { formatearFechaLocal, obtenerFechaHoy } from "../../utils/dateUtils";
import { mensajeCamionero, imprimirReparto, totalCarga } from "../../utils/forratuc/repartoForratuc";
import { normalizarWhatsapp } from "../../utils/whatsappUtils";
import { tienePermiso } from "../../utils/permisos";

/**
 * Reparto en camión (2026-12-06, punto 13 del cliente; EN DESARROLLO: solo superadmin).
 * Forratuc (`lado="forratuc"`) junta presupuestos ya emitidos en un camión, en el
 * orden del recorrido, y le manda el resumen al camionero por WhatsApp; Producción
 * (`lado="produccion"`) ve la orden, la imprime y marca el camión cargado.
 * No mueve stock: ya lo movió cada presupuesto.
 */
const fmt = (n) => Number(n || 0).toLocaleString("es-AR", { maximumFractionDigits: 3 });
const pesos = (n) => new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS" }).format(Number(n || 0));
const ESTADO = {
  pendiente: ["bg-warning text-dark", "Pendiente"],
  cargado: ["bg-success", "Cargado"],
  anulado: ["bg-secondary", "Anulado"],
};
const idDe = (p) => String(p.presupuesto || p._id);

// El total por producto de lo elegido (lo mismo que arma el back).
const totalesDe = (paradas) => {
  const m = new Map();
  for (const p of paradas)
    for (const l of p.lineas) {
      const t = m.get(l.clave) || { descripcion: l.descripcion, unidad: l.unidad, cantidad: 0 };
      t.cantidad += l.cantidad;
      m.set(l.clave, t);
    }
  return [...m.values()].sort((a, b) => b.cantidad - a.cantidad);
};

const RepartosForratuc = ({ lado = "forratuc" }) => {
  const esForratuc = lado === "forratuc";
  const [constantes, setConstantes] = useState(null);
  const [repartos, setRepartos] = useState([]);
  const [verTodos, setVerTodos] = useState(false);
  const [cargando, setCargando] = useState(true);
  const [modal, setModal] = useState(null); // { id?, fecha, camion, patente, chofer, telefonoChofer, observaciones, elegidos[], pool[] }
  const [buscar, setBuscar] = useState("");
  const [saving, setSaving] = useState(false);

  const puedeArmar = esForratuc && tienePermiso("forratuc.repartos");
  const puedeCargar = !esForratuc && tienePermiso("forratuc.repartos.cargar");

  const cargar = useCallback(async () => {
    setCargando(true);
    try {
      const hoy = obtenerFechaHoy();
      const desde = new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10);
      setRepartos(await listarRepartosForratuc(verTodos ? { desde, hasta: hoy } : { abiertos: "1" }));
    } catch (err) {
      Swal.fire("Error", err.message || "No se pudieron leer los repartos.", "error");
    } finally {
      setCargando(false);
    }
  }, [verTodos]);
  useEffect(() => { cargar(); }, [cargar]);
  useEffect(() => {
    if (puedeArmar) obtenerConstantesRepartoForratuc().then(setConstantes).catch(() => setConstantes(null));
  }, [puedeArmar]);

  const set = (c) => setModal((m) => ({ ...m, ...c }));

  // Choferes dados de alta (16/12): al elegir uno se completa su celular.
  const choferPorNombre = (nombre) =>
    (constantes?.choferes || []).find((c) => c.nombre.toUpperCase() === String(nombre || "").trim().toUpperCase());
  const escribirChofer = (nombre) => {
    const c = choferPorNombre(nombre);
    set(c ? { chofer: c.nombre, telefonoChofer: c.telefono || "" } : { chofer: nombre });
  };
  // Un camión con su chofer asignado (Altas → Camiones) lo propone, si todavía no hay chofer.
  const elegirCamion = (id) => {
    const cam = (constantes?.camiones || []).find((c) => String(c._id) === id);
    const asignado = cam?.choferes?.length
      ? (constantes?.choferes || []).find((c) => String(c._id) === cam.choferes[0]) : null;
    setModal((m) => ({
      ...m, camion: id,
      ...(asignado && !m.chofer.trim() ? { chofer: asignado.nombre, telefonoChofer: asignado.telefono || "" } : {}),
    }));
  };

  // Los que se pueden sumar: los disponibles de ese depósito + los que ya están elegidos.
  const juntar = (elegidas, disponibles) =>
    [...elegidas, ...disponibles.filter((d) => !elegidas.some((p) => idDe(p) === idDe(d)))];

  const abrir = async (r = null) => {
    try {
      const deposito = constantes?.depositoCarga || "";
      const disponibles = await obtenerPresupuestosParaRepartoForratuc(deposito);
      // Editando: sus presupuestos también se pueden elegir (no salen en "disponibles").
      const propios = r ? r.paradas.filter((p) => !p.anulado) : [];
      const pool = juntar(propios, disponibles);
      setBuscar("");
      setModal({
        deposito,
        id: r?._id || null,
        numero: r?.numero,
        fecha: r ? String(r.fecha).slice(0, 10) : obtenerFechaHoy(),
        camion: r?.camion ? String(r.camion) : "",
        patente: r && !r.camion ? r.patente : "",
        chofer: r?.chofer || "",
        telefonoChofer: r?.telefonoChofer || "",
        observaciones: r?.observaciones || "",
        elegidos: propios.map(idDe),
        pool,
      });
    } catch (err) {
      Swal.fire("Error", err.message || "No se pudieron leer los presupuestos.", "error");
    }
  };

  const porId = useMemo(() => new Map((modal?.pool || []).map((p) => [idDe(p), p])), [modal?.pool]);
  const elegidas = useMemo(() => (modal?.elegidos || []).map((id) => porId.get(id)).filter(Boolean), [modal?.elegidos, porId]);
  const sinElegir = useMemo(() => {
    const q = buscar.trim().toLowerCase();
    return (modal?.pool || [])
      .filter((p) => !modal.elegidos.includes(idDe(p)))
      .filter((p) => !q || `${p.numero} ${p.clienteNombre} ${p.domicilio}`.toLowerCase().includes(q));
  }, [modal, buscar]);

  const cambiarDeposito = async (deposito) => {
    try {
      const disponibles = await obtenerPresupuestosParaRepartoForratuc(deposito);
      setModal((m) => ({ ...m, deposito, pool: juntar(m.elegidos.map((id) => m.pool.find((p) => idDe(p) === id)).filter(Boolean), disponibles) }));
    } catch (err) {
      Swal.fire("Error", err.message || "No se pudieron leer los presupuestos.", "error");
    }
  };

  const mover = (i, d) => set({
    elegidos: (() => {
      const a = [...modal.elegidos];
      const j = i + d;
      if (j < 0 || j >= a.length) return a;
      [a[i], a[j]] = [a[j], a[i]];
      return a;
    })(),
  });

  const guardar = async () => {
    setSaving(true);
    try {
      const datos = {
        fecha: modal.fecha, presupuestos: modal.elegidos, camion: modal.camion || null,
        patente: modal.camion ? "" : modal.patente, chofer: modal.chofer, telefonoChofer: modal.telefonoChofer,
        observaciones: modal.observaciones,
      };
      const r = modal.id ? await editarRepartoForratuc(modal.id, datos) : await crearRepartoForratuc(datos);
      setModal(null);
      await cargar();
      const res = await Swal.fire({
        icon: "success", title: `Reparto ${r.numero} ${modal.id ? "guardado" : "armado"}`,
        text: "Le aparece al Depósito Producción para preparar la carga.",
        showDenyButton: true, showCancelButton: true,
        confirmButtonText: "WhatsApp al camionero", denyButtonText: "Imprimir", cancelButtonText: "Cerrar",
        confirmButtonColor: "#25D366",
      });
      if (res.isConfirmed) whatsapp(r);
      else if (res.isDenied) imprimirReparto(r);
    } catch (err) {
      Swal.fire("No se pudo guardar", err.message, "warning");
    } finally {
      setSaving(false);
    }
  };

  const whatsapp = (r) => {
    const tel = normalizarWhatsapp(r.telefonoChofer);
    window.open(`https://wa.me/${tel}?text=${encodeURIComponent(mensajeCamionero(r))}`, "_blank", "noopener");
  };

  const marcarCargado = async (r) => {
    if (r.anulados?.length)
      return Swal.fire("Hay un presupuesto anulado", `Se anuló ${r.anulados.join(", ")}: Forratuc tiene que sacarlo del reparto.`, "warning");
    const { value, isConfirmed } = await Swal.fire({
      title: `¿Camión del reparto ${r.numero} cargado?`, input: "text", inputLabel: "Observaciones (opcional)",
      showCancelButton: true, confirmButtonText: "Sí, cargado", cancelButtonText: "No", confirmButtonColor: "#198754",
    });
    if (!isConfirmed) return;
    try {
      await cargarRepartoForratuc(r._id, { observacionesCarga: value || "" });
      await cargar();
    } catch (err) {
      Swal.fire("No se pudo confirmar", err.message, "warning");
    }
  };

  const anular = async (r) => {
    const { value: motivo, isConfirmed } = await Swal.fire({
      title: `¿Anular el reparto ${r.numero}?`, text: "Los presupuestos quedan libres para otro camión.", input: "text",
      inputLabel: "Motivo", showCancelButton: true, confirmButtonText: "Sí, anular", cancelButtonText: "No", confirmButtonColor: "#d33",
      inputValidator: (v) => (!v?.trim() ? "Escribí el motivo." : undefined),
    });
    if (!isConfirmed) return;
    try {
      await anularRepartoForratuc(r._id, motivo.trim());
      await cargar();
    } catch (err) {
      Swal.fire("No se pudo anular", err.message, "warning");
    }
  };

  return (
    <div>
      <div className="d-flex flex-wrap align-items-center gap-2 mb-3">
        <div className="small text-muted">
          {esForratuc
            ? "Juntá en un camión los presupuestos ya emitidos, en el orden del recorrido. Al camionero le va el resumen por WhatsApp y al Depósito Producción, la orden."
            : "Los repartos que armó Forratuc: prepará la carga (el total por producto arriba de la orden) y marcá el camión cargado."}
        </div>
        <div className="ms-auto d-flex gap-2 align-items-center">
          <div className="form-check form-switch mb-0">
            <input id="repTodos" type="checkbox" className="form-check-input" checked={verTodos} onChange={(e) => setVerTodos(e.target.checked)} />
            <label htmlFor="repTodos" className="form-check-label small">Ver también cargados y anulados (30 días)</label>
          </div>
          {puedeArmar && (
            <button className="btn btn-primary btn-sm" onClick={() => abrir()} disabled={!constantes}>
              <i className="bi bi-plus-lg me-1"></i>Armar reparto
            </button>
          )}
        </div>
      </div>

      {cargando ? (
        <div className="text-muted small">Cargando…</div>
      ) : repartos.length === 0 ? (
        <div className="alert alert-light border small">
          {verTodos ? "No hay repartos en los últimos 30 días." : "No hay repartos pendientes."}
        </div>
      ) : (
        <div className="table-responsive">
          <table className="table table-sm table-hover align-middle">
            <thead><tr><th>N°</th><th>Fecha</th><th>Camión</th><th>Clientes</th><th>Carga</th>{esForratuc && <th className="text-end">Importe</th>}<th>Estado</th><th></th></tr></thead>
            <tbody>
              {repartos.map((r) => (
                <tr key={r._id}>
                  <td className="fw-semibold">{r.numero}</td>
                  <td>{formatearFechaLocal(r.fecha)}</td>
                  <td className="small">{r.patente || "—"}{r.chofer && <div className="text-muted">{r.chofer}</div>}</td>
                  <td className="small">
                    {r.paradas.filter((p) => !p.anulado).map((p) => p.clienteNombre).join(" → ")}
                    {r.anulados?.length > 0 && <div className="text-danger">Anulado: {r.anulados.join(", ")} (sacalo del reparto)</div>}
                  </td>
                  <td className="small">
                    <div className="fw-bold">Total: {totalCarga(r).map((t) => `${fmt(t.cantidad)} ${t.unidad}`).join(" + ")}</div>
                    <div className="text-muted">{r.totales.map((t) => `${fmt(t.cantidad)} ${t.descripcion}`).join(" · ")}</div>
                  </td>
                  {/* El depósito no ve precios (16/12, pedido del cliente). */}
                  {esForratuc && <td className="text-end">{pesos(r.totalImporte)}</td>}
                  <td><span className={`badge ${ESTADO[r.estado]?.[0]}`}>{ESTADO[r.estado]?.[1]}</span></td>
                  <td className="text-end text-nowrap">
                    {puedeCargar && r.estado === "pendiente" && (
                      <button className="btn btn-success btn-sm me-1" onClick={() => marcarCargado(r)}>
                        <i className="bi bi-truck me-1"></i>Cargado
                      </button>
                    )}
                    {esForratuc && r.estado !== "anulado" && (
                      <button className="btn btn-sm me-1 text-white" style={{ background: "#25D366" }} title="WhatsApp al camionero" onClick={() => whatsapp(r)}>
                        <i className="bi bi-whatsapp"></i>
                      </button>
                    )}
                    <button className="btn btn-outline-secondary btn-sm me-1" title="Imprimir la orden" onClick={() => imprimirReparto(r)}>
                      <i className="bi bi-printer"></i>
                    </button>
                    {puedeArmar && r.estado === "pendiente" && (
                      <button className="btn btn-outline-primary btn-sm me-1" title="Editar" onClick={() => abrir(r)}>
                        <i className="bi bi-pencil"></i>
                      </button>
                    )}
                    {puedeArmar && r.estado !== "anulado" && (
                      <button className="btn btn-outline-danger btn-sm" title="Anular" onClick={() => anular(r)}>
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

      {/* ── Armar / editar el reparto ── */}
      {modal && constantes && (
        <>
          <div className="modal d-block" tabIndex="-1">
            <div className="modal-dialog modal-xl">
              <form className="modal-content" onSubmit={(e) => { e.preventDefault(); guardar(); }}>
                <div className="modal-header">
                  <h5 className="modal-title">{modal.id ? `Editar reparto ${modal.numero}` : "Armar reparto"}</h5>
                  <button type="button" className="btn-close" onClick={() => setModal(null)} disabled={saving}></button>
                </div>
                <div className="modal-body">
                  <div className="row g-2 mb-3">
                    <div className="col-md-2">
                      <label className="form-label small fw-semibold mb-1">Fecha</label>
                      <input type="date" className="form-control form-control-sm" value={modal.fecha} onChange={(e) => set({ fecha: e.target.value })} required />
                    </div>
                    <div className="col-md-3">
                      <label className="form-label small fw-semibold mb-1">Camión</label>
                      <select className="form-select form-select-sm" value={modal.camion} onChange={(e) => elegirCamion(e.target.value)}>
                        <option value="">— Otro (patente a mano) —</option>
                        {constantes.camiones.map((c) => <option key={c._id} value={c._id}>{c.patente} · {c.marca}</option>)}
                      </select>
                      {!modal.camion && (
                        <input className="form-control form-control-sm mt-1 text-uppercase" placeholder="Patente" value={modal.patente}
                          onChange={(e) => set({ patente: e.target.value })} />
                      )}
                    </div>
                    <div className="col-md-3">
                      <label className="form-label small fw-semibold mb-1">Chofer</label>
                      {/* Busca en los choferes dados de alta; se puede escribir otro. */}
                      <input className="form-control form-control-sm" list="repartoChoferes" placeholder="Buscá o escribí"
                        value={modal.chofer} onChange={(e) => escribirChofer(e.target.value)} />
                      <datalist id="repartoChoferes">
                        {(constantes.choferes || []).map((c) => (
                          <option key={c._id} value={c.nombre}>{c.telefono ? `Cel. ${c.telefono}` : "sin celular"}</option>
                        ))}
                      </datalist>
                    </div>
                    <div className="col-md-2">
                      <label className="form-label small fw-semibold mb-1">Celular del chofer</label>
                      <input className="form-control form-control-sm" value={modal.telefonoChofer} placeholder="Para el WhatsApp"
                        onChange={(e) => set({ telefonoChofer: e.target.value })} />
                    </div>
                    <div className="col-md-2">
                      <label className="form-label small fw-semibold mb-1">Observaciones</label>
                      <input className="form-control form-control-sm" value={modal.observaciones} onChange={(e) => set({ observaciones: e.target.value })} />
                    </div>
                  </div>

                  <div className="row g-3">
                    {/* Presupuestos para elegir */}
                    <div className="col-lg-5">
                      <div className="d-flex align-items-center gap-2 mb-1">
                        <span className="fw-semibold small">Presupuestos emitidos (últimos {constantes.diasDisponibles} días) del</span>
                        <select className="form-select form-select-sm w-auto" value={modal.deposito} onChange={(e) => cambiarDeposito(e.target.value)}>
                          {constantes.depositos.map((d) => <option key={d.key} value={d.key}>{d.etiqueta}</option>)}
                          <option value="">Todos los depósitos</option>
                        </select>
                      </div>
                      <input className="form-control form-control-sm mb-2" placeholder="Buscar por número, cliente o domicilio…"
                        value={buscar} onChange={(e) => setBuscar(e.target.value)} />
                      <div className="list-group small" style={{ maxHeight: 380, overflowY: "auto" }}>
                        {sinElegir.length === 0 && <div className="text-muted p-2">No hay más presupuestos para sumar.</div>}
                        {sinElegir.length > 150 && <div className="text-muted p-2">Hay {sinElegir.length}: se muestran 150. Buscá por cliente o número.</div>}
                        {sinElegir.slice(0, 150).map((p) => (
                          <button key={idDe(p)} type="button" className="list-group-item list-group-item-action"
                            onClick={() => set({ elegidos: [...modal.elegidos, idDe(p)] })}>
                            <div className="d-flex justify-content-between">
                              <strong>{p.clienteNombre}</strong>
                              <span className="text-muted">{p.numero}{p.fecha && ` · ${formatearFechaLocal(p.fecha)}`}</span>
                            </div>
                            <div className="text-muted">{p.lineas.map((l) => `${fmt(l.cantidad)} ${l.descripcion}`).join(" · ")}</div>
                            {p.domicilio && <div className="text-muted"><i className="bi bi-geo-alt me-1"></i>{p.domicilio}</div>}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* El camión, en el orden del recorrido */}
                    <div className="col-lg-7">
                      <div className="fw-semibold small mb-1">En el camión, en el orden del recorrido ({elegidas.length})</div>
                      {elegidas.length === 0 ? (
                        <div className="alert alert-light border small">Tocá los presupuestos de la izquierda para sumarlos.</div>
                      ) : (
                        <ol className="list-group list-group-numbered small mb-2" style={{ maxHeight: 260, overflowY: "auto" }}>
                          {elegidas.map((p, i) => (
                            <li key={idDe(p)} className="list-group-item d-flex align-items-start gap-2">
                              <div className="flex-grow-1">
                                <strong>{p.clienteNombre}</strong> <span className="text-muted">{p.numero} · {p.condicion}</span>
                                <div className="text-muted">{p.lineas.map((l) => `${fmt(l.cantidad)} ${l.descripcion}`).join(" · ")}</div>
                              </div>
                              <div className="btn-group btn-group-sm">
                                <button type="button" className="btn btn-outline-secondary" disabled={i === 0} onClick={() => mover(i, -1)} title="Antes"><i className="bi bi-arrow-up"></i></button>
                                <button type="button" className="btn btn-outline-secondary" disabled={i === elegidas.length - 1} onClick={() => mover(i, 1)} title="Después"><i className="bi bi-arrow-down"></i></button>
                                <button type="button" className="btn btn-outline-danger" onClick={() => set({ elegidos: modal.elegidos.filter((x) => x !== idDe(p)) })} title="Sacar"><i className="bi bi-x-lg"></i></button>
                              </div>
                            </li>
                          ))}
                        </ol>
                      )}
                      {elegidas.length > 0 && (
                        <div className="border rounded p-2 small bg-light">
                          <div className="fw-semibold mb-1">Carga total por producto</div>
                          {totalesDe(elegidas).map((t) => (
                            <div key={t.descripcion + t.unidad} className="d-flex justify-content-between">
                              <span>{t.descripcion}</span><strong>{fmt(t.cantidad)} {t.unidad}</strong>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
                <div className="modal-footer">
                  <span className="small text-muted me-auto">No mueve stock: ya lo movió cada presupuesto al emitirse.</span>
                  <button type="button" className="btn btn-secondary" onClick={() => setModal(null)} disabled={saving}>Cancelar</button>
                  <button type="submit" className="btn btn-primary" disabled={saving || elegidas.length === 0}>
                    {saving ? "Guardando…" : modal.id ? "Guardar" : "Armar reparto"}
                  </button>
                </div>
              </form>
            </div>
          </div>
          <div className="modal-backdrop show"></div>
        </>
      )}
    </div>
  );
};

export default RepartosForratuc;
