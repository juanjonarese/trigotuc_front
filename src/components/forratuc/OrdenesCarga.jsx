import React, { useCallback, useEffect, useState } from "react";
import Swal from "sweetalert2";
import {
  obtenerConstantesOrdenCargaAlimento,
  listarOrdenesCargaAlimento,
  crearOrdenCargaAlimento,
  cargarOrdenCargaAlimento,
  anularOrdenCargaAlimento,
  presupuestarOrdenCargaAlimento,
  obtenerListasPreciosForratuc,
  obtenerClientes,
} from "../../services/api";
import { manejarAutorizacion } from "../../utils/forratuc/autorizacionForratuc";
import { imprimirPresupuestoForratuc } from "../../utils/forratuc/imprimirForratuc";
import BuscadorCliente from "../BuscadorCliente";
import { clienteDeEmpresa } from "../../utils/empresas";
import { formatearFechaLocal, obtenerFechaHoy } from "../../utils/dateUtils";
import { imprimirOrdenCarga } from "../../utils/forratuc/imprimirForratuc";
const pesos = (n) => Number(n || 0).toLocaleString("es-AR", { style: "currency", currency: "ARS" });
const FORMAS = [["efectivo", "Efectivo"], ["mercado_pago", "Mercado Pago"], ["cuenta_corriente", "Cuenta corriente"]];
import { tienePermiso } from "../../utils/permisos";

/**
 * Órdenes de carga de alimento (2026-11-30, EN DESARROLLO: solo superadmin).
 * `orden de carga.jpeg` en la raíz (RE-005). La emite Forratuc
 * (`lado="forratuc"`: a un cliente del padrón o a una granja propia) y la carga
 * Producción (`lado="produccion"`: kg reales + estado del equipo). No mueve
 * stock (decisión del usuario, por ahora).
 */
const fmt = (n) => Number(n || 0).toLocaleString("es-AR");
const ESTADO = {
  pendiente: ["bg-warning text-dark", "Pendiente"],
  cargada: ["bg-success", "Cargada"],
  anulada: ["bg-secondary", "Anulada"],
};
// `item` = "a:<alimento>" (alimento a granel) o "p:<producto>" (20/12: aceite y expeller
// a granel, productos de depósito por kg, con stock). Lo mismo que `clave` en el back.
const lineaVacia = () => ({ item: "", kg: "", deposito: "planta" });
const deItem = (item) => (item.startsWith("p:") ? { producto: item.slice(2) } : { alimento: item.slice(2) });
// Para cargar y presupuestar: el renglón de la orden con lo que lo identifica.
const idLinea = (l) => ({ alimento: l.alimento || null, producto: l.producto || null, clave: l.clave });

const OrdenesCarga = ({ lado = "forratuc" }) => {
  const esForratuc = lado === "forratuc";
  const [constantes, setConstantes] = useState(null);
  const [ordenes, setOrdenes] = useState([]);
  const [verTodas, setVerTodas] = useState(false);
  const [cargando, setCargando] = useState(true);
  const [clientes, setClientes] = useState([]);
  const [modal, setModal] = useState(null); // { tipo: "nueva" | "cargar", ... }
  const [saving, setSaving] = useState(false);

  const cargar = useCallback(async () => {
    setCargando(true);
    try {
      const hoy = obtenerFechaHoy();
      const desde = new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10);
      setOrdenes(await listarOrdenesCargaAlimento(verTodas ? { desde, hasta: hoy } : { abiertas: "1" }));
    } catch (err) {
      Swal.fire("Error", err.message || "No se pudieron leer las órdenes de carga.", "error");
    } finally {
      setCargando(false);
    }
  }, [verTodas]);

  useEffect(() => { cargar(); }, [cargar]);
  useEffect(() => {
    obtenerConstantesOrdenCargaAlimento().then(setConstantes).catch(() => setConstantes(null));
    if (esForratuc)
      obtenerClientes()
        .then((cls) => setClientes((Array.isArray(cls) ? cls : cls?.clientes || []).filter((c) => clienteDeEmpresa(c, "forratuc"))))
        .catch(() => setClientes([]));
  }, [esForratuc]);

  const set = (c) => setModal((m) => ({ ...m, ...c }));
  const setLinea = (i, c) => setModal((m) => ({ ...m, lineas: m.lineas.map((l, j) => (j === i ? { ...l, ...c } : l)) }));

  const nueva = () => setModal({
    tipo: "nueva", fecha: obtenerFechaHoy(), tipoDestino: "cliente", cliente: "", destino: "",
    retira: "", cuitRetira: "", patente: "", refPresupuesto: "", observaciones: "", lineas: [lineaVacia()],
  });

  const emitir = async () => {
    setSaving(true);
    try {
      const o = await crearOrdenCargaAlimento({
        ...modal,
        lineas: modal.lineas.filter((l) => l.item || l.kg).map(({ item, ...l }) => ({ ...l, ...deItem(item || ""), kg: Number(l.kg) })),
      });
      setModal(null);
      await cargar();
      const r = await Swal.fire({ icon: "success", title: `Orden ${o.numero} emitida`, text: "Le aparece a Producción para cargar.",
        showCancelButton: true, confirmButtonText: "Imprimir", cancelButtonText: "Cerrar" });
      if (r.isConfirmed) imprimirOrdenCarga(o);
    } catch (err) {
      Swal.fire("No se pudo emitir", err.message, "warning");
    } finally {
      setSaving(false);
    }
  };

  const confirmarCarga = async () => {
    setSaving(true);
    try {
      const o = await cargarOrdenCargaAlimento(modal.orden.id, {
        lineas: modal.lineas.map((l) => ({ alimento: l.alimento, producto: l.producto, kgCargados: Number(l.kgCargados) })),
        equipoSeco: modal.equipoSeco, equipoLimpio: modal.equipoLimpio, sinOlores: modal.sinOlores,
        observacionesCarga: modal.observacionesCarga,
      });
      setModal(null);
      await cargar();
      const r = await Swal.fire({ icon: "success", title: `Orden ${o.numero} cargada`, showCancelButton: true,
        confirmButtonText: "Imprimir", cancelButtonText: "Cerrar" });
      if (r.isConfirmed) imprimirOrdenCarga(o);
    } catch (err) {
      Swal.fire("No se pudo confirmar", err.message, "warning");
    } finally {
      setSaving(false);
    }
  };

  // Venta a granel (09/12): con la orden cargada, el presupuesto por los kg que
  // cargó Producción, a precio por kg de la lista del cliente (se corrige acá).
  const abrirPresupuesto = async (o) => {
    let precios = {};
    try {
      const listas = await obtenerListasPreciosForratuc();
      const cli = clientes.find((c) => c._id === String(o.cliente));
      const lista = (cli?.listaPrecioForratuc && listas.find((l) => l._id === String(cli.listaPrecioForratuc?._id || cli.listaPrecioForratuc)))
        || listas.find((l) => l.porDefecto);
      precios = lista?.preciosResueltos || {};
    } catch { /* sin listas: se cargan a mano */ }
    setModal({
      tipo: "presupuesto", orden: o, formaPago: "cuenta_corriente", observaciones: "",
      lineas: o.lineas.filter((l) => l.kgCargados > 0).map((l) => {
        const enLista = l.producto ? precios[l.producto] : precios[`granel:${l.alimento}`];
        return { ...idLinea(l), nombre: l.nombre, kg: l.kgCargados, precio: enLista != null ? String(enLista) : "" };
      }),
    });
  };

  const presupuestar = async (extra = {}) => {
    setSaving(true);
    const enviar = (mas = {}) => presupuestarOrdenCargaAlimento(modal.orden.id, {
      formaPago: modal.formaPago,
      precios: Object.fromEntries(modal.lineas.map((l) => [l.clave, Number(l.precio)])),
      observaciones: modal.observaciones, ...extra, ...mas,
    });
    const listo = async ({ presupuesto }) => {
      setModal(null);
      await cargar();
      const r = await Swal.fire({ icon: "success", title: `Presupuesto ${presupuesto.numero} emitido`, showCancelButton: true,
        confirmButtonText: "Imprimir", cancelButtonText: "Cerrar" });
      if (r.isConfirmed) imprimirPresupuestoForratuc(presupuesto);
    };
    try {
      await listo(await enviar());
    } catch (err) {
      const reintentar = async (mas) => {
        try { await listo(await enviar(mas)); } catch (e) { Swal.fire("No se pudo emitir", e.message, "warning"); }
      };
      if (!(await manejarAutorizacion(err, reintentar))) Swal.fire("No se pudo emitir", err.message, "warning");
    } finally {
      setSaving(false);
    }
  };

  const anular = async (o) => {
    const { value: motivo, isConfirmed } = await Swal.fire({
      title: `¿Anular la orden ${o.numero}?`, input: "text", inputLabel: "Motivo", showCancelButton: true,
      confirmButtonText: "Sí, anular", cancelButtonText: "No", confirmButtonColor: "#d33",
      inputValidator: (v) => (!v?.trim() ? "Escribí el motivo." : undefined),
    });
    if (!isConfirmed) return;
    try {
      await anularOrdenCargaAlimento(o.id, motivo.trim());
      await cargar();
    } catch (err) {
      Swal.fire("No se pudo anular", err.message, "warning");
    }
  };

  const puedeEmitir = esForratuc && tienePermiso("forratuc.ordenes-carga");
  const puedeCargar = !esForratuc && tienePermiso("forratuc.ordenes-carga.cargar");
  const puedePresupuestar = esForratuc && tienePermiso("forratuc.presupuestos");
  const sino = (campo) => (
    <div className="btn-group btn-group-sm">
      {[[true, "Sí"], [false, "No"]].map(([v, t]) => (
        <button key={t} type="button" className={`btn ${modal[campo] === v ? (v ? "btn-success" : "btn-danger") : "btn-outline-secondary"}`}
          onClick={() => set({ [campo]: v })}>{t}</button>
      ))}
    </div>
  );

  return (
    <div>
      <div className="d-flex flex-wrap align-items-center gap-2 mb-3">
        <div className="small text-muted">
          {esForratuc
            ? "La orden que lleva el chofer para cargar a granel (alimento, aceite, expeller). Producción la ve para cargar el camión."
            : "Las órdenes que emitió Forratuc: cargá el camión y confirmá con lo que salió y el estado del equipo."}
        </div>
        <div className="ms-auto d-flex gap-2 align-items-center">
          <div className="form-check form-switch mb-0">
            <input id="ocTodas" type="checkbox" className="form-check-input" checked={verTodas} onChange={(e) => setVerTodas(e.target.checked)} />
            <label htmlFor="ocTodas" className="form-check-label small">Ver también cargadas y anuladas (30 días)</label>
          </div>
          {puedeEmitir && (
            <button className="btn btn-primary btn-sm" onClick={nueva} disabled={!constantes}>
              <i className="bi bi-plus-lg me-1"></i>Nueva orden de carga
            </button>
          )}
        </div>
      </div>

      {cargando ? (
        <div className="text-muted small">Cargando…</div>
      ) : ordenes.length === 0 ? (
        <div className="alert alert-light border small">
          {verTodas ? "No hay órdenes en los últimos 30 días." : "No hay órdenes de carga pendientes."}
        </div>
      ) : (
        <div className="table-responsive">
          <table className="table table-sm table-hover align-middle">
            <thead><tr><th>N°</th><th>Fecha</th><th>Para</th><th>Retira</th><th className="text-end">Kg</th><th>Estado</th><th></th></tr></thead>
            <tbody>
              {ordenes.map((o) => (
                <tr key={o.id}>
                  <td className="fw-semibold">{o.numero}</td>
                  <td>{formatearFechaLocal(o.fecha)}</td>
                  <td>
                    {o.razonSocial}
                    <div className="small text-muted">{o.lineas.map((l) => l.nombre).join(" · ")}</div>
                  </td>
                  <td className="small">{o.retira}{o.patente && <div className="text-muted">{o.patente}</div>}</td>
                  <td className="text-end">
                    {fmt(o.kgTotal)}
                    {o.kgCargadosTotal != null && o.kgCargadosTotal !== o.kgTotal && (
                      <div className="small text-warning-emphasis">cargó {fmt(o.kgCargadosTotal)}</div>
                    )}
                  </td>
                  <td>
                    <span className={`badge ${ESTADO[o.estado]?.[0]}`}>{ESTADO[o.estado]?.[1]}</span>
                    {o.presupuestoNumero && <div className="small text-success">Presup. {o.presupuestoNumero}</div>}
                  </td>
                  <td className="text-end text-nowrap">
                    {puedeCargar && o.estado === "pendiente" && (
                      <button className="btn btn-success btn-sm me-1"
                        onClick={() => setModal({
                          tipo: "cargar", orden: o, equipoSeco: null, equipoLimpio: null, sinOlores: null, observacionesCarga: "",
                          lineas: o.lineas.map((l) => ({ ...idLinea(l), nombre: l.nombre, kg: l.kg, kgCargados: String(l.kg) })),
                        })}>
                        <i className="bi bi-truck me-1"></i>Cargar
                      </button>
                    )}
                    {puedePresupuestar && o.estado === "cargada" && o.tipoDestino === "cliente" && !o.presupuesto && (
                      <button className="btn btn-primary btn-sm me-1" title="Presupuesto con los kg cargados" onClick={() => abrirPresupuesto(o)}>
                        <i className="bi bi-receipt me-1"></i>Hacer presupuesto
                      </button>
                    )}
                    <button className="btn btn-outline-secondary btn-sm me-1" title="Imprimir" onClick={() => imprimirOrdenCarga(o)}>
                      <i className="bi bi-printer"></i>
                    </button>
                    {puedeEmitir && o.estado !== "anulada" && !o.presupuesto && (
                      <button className="btn btn-outline-danger btn-sm" title="Anular" onClick={() => anular(o)}>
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

      {/* ── Nueva orden (Forratuc) ── */}
      {modal?.tipo === "nueva" && constantes && (
        <>
          <div className="modal d-block" tabIndex="-1">
            <div className="modal-dialog modal-lg">
              <form className="modal-content" onSubmit={(e) => { e.preventDefault(); emitir(); }}>
                <div className="modal-header">
                  <h5 className="modal-title">Nueva orden de carga</h5>
                  <button type="button" className="btn-close" onClick={() => setModal(null)} disabled={saving}></button>
                </div>
                <div className="modal-body">
                  <div className="row g-3">
                    <div className="col-md-4">
                      <label className="form-label small fw-semibold mb-1">Fecha</label>
                      <input type="date" className="form-control" value={modal.fecha} onChange={(e) => set({ fecha: e.target.value })} required />
                    </div>
                    <div className="col-md-8">
                      <label className="form-label small fw-semibold mb-1">Para</label>
                      <div className="btn-group w-100">
                        {[["cliente", "bi-person", "Un cliente"], ["granja", "bi-house", "Una granja propia"]].map(([k, ic, t]) => (
                          <button key={k} type="button" className={`btn btn-sm ${modal.tipoDestino === k ? "btn-primary" : "btn-outline-primary"}`}
                            onClick={() => set({ tipoDestino: k })}><i className={`bi ${ic} me-1`}></i>{t}</button>
                        ))}
                      </div>
                    </div>
                    <div className="col-12">
                      {modal.tipoDestino === "cliente" ? (
                        <>
                          <label className="form-label small fw-semibold mb-1">Cliente</label>
                          <BuscadorCliente clientes={clientes} value={modal.cliente} onChange={(id) => set({ cliente: id })}
                            placeholder="Buscá por nombre, CUIT o teléfono..." />
                          <div className="form-text">La razón social, el domicilio y el CUIT salen del padrón.</div>
                        </>
                      ) : (
                        <>
                          <label className="form-label small fw-semibold mb-1">Granja</label>
                          <select className="form-select" value={modal.destino} onChange={(e) => set({ destino: e.target.value })} required>
                            <option value="">— Elegí —</option>
                            {constantes.granjas.map((g) => <option key={g.key} value={g.key}>{g.etiqueta}</option>)}
                          </select>
                        </>
                      )}
                    </div>
                    <div className="col-md-5">
                      <label className="form-label small fw-semibold mb-1">Retira (chofer)</label>
                      <input className="form-control" value={modal.retira} onChange={(e) => set({ retira: e.target.value })} required />
                    </div>
                    <div className="col-md-4">
                      <label className="form-label small fw-semibold mb-1">CUIT de quien retira</label>
                      <input className="form-control" value={modal.cuitRetira} placeholder="20-12345678-9"
                        onChange={(e) => set({ cuitRetira: e.target.value })} />
                    </div>
                    <div className="col-md-3">
                      <label className="form-label small fw-semibold mb-1">Patente</label>
                      <input className="form-control text-uppercase" value={modal.patente} onChange={(e) => set({ patente: e.target.value })} />
                    </div>
                    <div className="col-12">
                      <label className="form-label small fw-semibold mb-1">Productos</label>
                      {modal.lineas.map((l, i) => (
                        <div key={i} className="row g-2 mb-2">
                          <div className="col-md-6">
                            <select className="form-select form-select-sm" value={l.item}
                              onChange={(e) => {
                                // El producto solo va en sus depósitos: si el elegido no está, el primero suyo.
                                const p = (constantes.productos || []).find((x) => `p:${x.clave}` === e.target.value);
                                const deposito = p?.depositos?.length && !p.depositos.includes(l.deposito) ? p.depositos[0] : l.deposito;
                                setLinea(i, { item: e.target.value, deposito });
                              }}>
                              <option value="">— Producto —</option>
                              {(constantes.productos || []).length > 0 && (
                                <optgroup label="Por kg, con stock (aceite, expeller…)">
                                  {constantes.productos.map((p) => <option key={p.clave} value={`p:${p.clave}`}>{p.codigo ? `${p.codigo} · ` : ""}{p.nombre}</option>)}
                                </optgroup>
                              )}
                              <optgroup label="Alimento a granel">
                                {constantes.alimentos.map((a) => <option key={a.key} value={`a:${a.key}`}>{a.nombre}</option>)}
                              </optgroup>
                            </select>
                          </div>
                          <div className="col-md-2">
                            <div className="input-group input-group-sm">
                              <input type="number" min="1" step="1" className="form-control" value={l.kg} placeholder="Kg"
                                onChange={(e) => setLinea(i, { kg: e.target.value })} />
                              <span className="input-group-text">kg</span>
                            </div>
                          </div>
                          <div className="col-md-3">
                            <select className="form-select form-select-sm" value={l.deposito} onChange={(e) => setLinea(i, { deposito: e.target.value })}>
                              {constantes.depositos.map((d) => <option key={d.key} value={d.key}>{d.etiqueta}</option>)}
                            </select>
                          </div>
                          <div className="col-md-1 text-end">
                            {modal.lineas.length > 1 && (
                              <button type="button" className="btn btn-sm btn-link text-danger p-0"
                                onClick={() => set({ lineas: modal.lineas.filter((_, j) => j !== i) })}><i className="bi bi-x-lg"></i></button>
                            )}
                          </div>
                        </div>
                      ))}
                      <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => set({ lineas: [...modal.lineas, lineaVacia()] })}>
                        <i className="bi bi-plus-lg me-1"></i>Otro producto
                      </button>
                    </div>
                    <div className="col-md-4">
                      <label className="form-label small fw-semibold mb-1">N° de presupuesto <span className="text-muted fw-normal">(opcional)</span></label>
                      <input className="form-control" value={modal.refPresupuesto} onChange={(e) => set({ refPresupuesto: e.target.value })} />
                    </div>
                    <div className="col-md-8">
                      <label className="form-label small fw-semibold mb-1">Observaciones <span className="text-muted fw-normal">(opcional)</span></label>
                      <input className="form-control" value={modal.observaciones} onChange={(e) => set({ observaciones: e.target.value })} />
                    </div>
                  </div>
                  <div className="form-text mt-2">Por ahora la orden no mueve stock: es el comprobante para el chofer y para Producción.</div>
                </div>
                <div className="modal-footer">
                  <button type="button" className="btn btn-secondary" onClick={() => setModal(null)} disabled={saving}>Cancelar</button>
                  <button type="submit" className="btn btn-primary" disabled={saving}>{saving ? "Emitiendo…" : "Emitir"}</button>
                </div>
              </form>
            </div>
          </div>
          <div className="modal-backdrop show"></div>
        </>
      )}

      {/* ── Presupuesto a granel (Forratuc) ── */}
      {modal?.tipo === "presupuesto" && (() => {
        const total = modal.lineas.reduce((a, l) => a + (Number(l.precio) || 0) * l.kg, 0);
        return (
          <>
            <div className="modal d-block" tabIndex="-1">
              <div className="modal-dialog">
                <form className="modal-content" onSubmit={(e) => { e.preventDefault(); presupuestar(); }}>
                  <div className="modal-header">
                    <h5 className="modal-title">Presupuesto a granel — {modal.orden.numero}</h5>
                    <button type="button" className="btn-close" onClick={() => setModal(null)} disabled={saving}></button>
                  </div>
                  <div className="modal-body">
                    <div className="small mb-2"><strong>{modal.orden.razonSocial}</strong> · con los kg que cargó Producción</div>
                    <table className="table table-sm align-middle">
                      <thead><tr><th>Producto</th><th className="text-end">Kg</th><th style={{ width: "8.5rem" }}>$ por kg</th><th className="text-end">Importe</th></tr></thead>
                      <tbody>
                        {modal.lineas.map((l, i) => (
                          <tr key={l.clave}>
                            <td>{l.nombre}</td>
                            <td className="text-end">{fmt(l.kg)}</td>
                            <td>
                              <input type="number" min="0" step="0.01" className="form-control form-control-sm" value={l.precio} required
                                onChange={(e) => setLinea(i, { precio: e.target.value })} />
                            </td>
                            <td className="text-end">{pesos((Number(l.precio) || 0) * l.kg)}</td>
                          </tr>
                        ))}
                      </tbody>
                      <tfoot><tr><th colSpan={3} className="text-end">Total</th><th className="text-end">{pesos(total)}</th></tr></tfoot>
                    </table>
                    <div className="form-text mb-2">El $ por kg sale de la lista del cliente (Listas de precios: "Alimento a granel" y el aceite / expeller por kg); se corrige acá. El aceite y el expeller se descuentan del stock del depósito.</div>
                    <label className="form-label small fw-semibold mb-1">Forma de pago</label>
                    <div className="btn-group w-100 mb-2">
                      {FORMAS.map(([k, t]) => (
                        <button key={k} type="button" className={`btn btn-sm ${modal.formaPago === k ? "btn-primary" : "btn-outline-primary"}`}
                          onClick={() => set({ formaPago: k })}>{t}</button>
                      ))}
                    </div>
                    <input className="form-control form-control-sm" placeholder="Observaciones (opcional)" value={modal.observaciones}
                      onChange={(e) => set({ observaciones: e.target.value })} />
                  </div>
                  <div className="modal-footer">
                    <button type="button" className="btn btn-secondary" onClick={() => setModal(null)} disabled={saving}>Cancelar</button>
                    <button type="submit" className="btn btn-primary" disabled={saving}>{saving ? "Emitiendo…" : "Emitir presupuesto"}</button>
                  </div>
                </form>
              </div>
            </div>
            <div className="modal-backdrop show"></div>
          </>
        );
      })()}

      {/* ── Cargar el camión (Producción) ── */}
      {modal?.tipo === "cargar" && (
        <>
          <div className="modal d-block" tabIndex="-1">
            <div className="modal-dialog">
              <form className="modal-content" onSubmit={(e) => { e.preventDefault(); confirmarCarga(); }}>
                <div className="modal-header">
                  <h5 className="modal-title">Cargar {modal.orden.numero}</h5>
                  <button type="button" className="btn-close" onClick={() => setModal(null)} disabled={saving}></button>
                </div>
                <div className="modal-body">
                  <div className="small mb-2"><strong>{modal.orden.razonSocial}</strong> · retira {modal.orden.retira}{modal.orden.patente && ` · ${modal.orden.patente}`}</div>
                  <table className="table table-sm align-middle">
                    <thead><tr><th>Producto</th><th className="text-end">Pedido</th><th style={{ width: "9rem" }}>Cargado (kg)</th></tr></thead>
                    <tbody>
                      {modal.lineas.map((l, i) => (
                        <tr key={l.clave}>
                          <td>{l.nombre}</td>
                          <td className="text-end">{fmt(l.kg)}</td>
                          <td>
                            <input type="number" min="0" step="1" className="form-control form-control-sm" value={l.kgCargados} required
                              onChange={(e) => setLinea(i, { kgCargados: e.target.value })} />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  <div className="fw-semibold small mb-2">Estado del equipo</div>
                  <div className="d-flex flex-wrap gap-3 mb-3">
                    <div className="d-flex align-items-center gap-2"><span className="small">Seco</span>{sino("equipoSeco")}</div>
                    <div className="d-flex align-items-center gap-2"><span className="small">Limpio</span>{sino("equipoLimpio")}</div>
                    <div className="d-flex align-items-center gap-2"><span className="small">Sin olores extraños</span>{sino("sinOlores")}</div>
                  </div>
                  <input className="form-control form-control-sm" placeholder="Observaciones (opcional)" value={modal.observacionesCarga}
                    onChange={(e) => set({ observacionesCarga: e.target.value })} />
                </div>
                <div className="modal-footer">
                  <button type="button" className="btn btn-secondary" onClick={() => setModal(null)} disabled={saving}>Cancelar</button>
                  <button type="submit" className="btn btn-success" disabled={saving}>{saving ? "Guardando…" : "Confirmar carga"}</button>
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

export default OrdenesCarga;
