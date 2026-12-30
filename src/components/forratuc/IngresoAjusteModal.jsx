import React, { useState } from "react";
import Swal from "sweetalert2";
import {
  registrarIngresoAlimentoForratuc, obtenerPresupuestoDevolucionForratuc,
} from "../../services/api";
import { grupoDeposito, vaEnDeposito } from "../../utils/forratuc/conteoStock";
import { avisarPedidoAjuste } from "../../utils/pedidoAjuste";

/**
 * Ingreso desde el Stock de Forratuc (2026-12-28, pedido del usuario): entra
 * mercadería solo por uno de dos motivos, siempre con fecha de hoy y con
 * autorización:
 *   · devolución de un cliente, atada a un presupuesto (la autoriza quien tenga el
 *     permiso o un Super Admin);
 *   · diferencia de conteo, con la causa (mínima: si pasa del mínimo se puede pedir
 *     igual, pero quien autoriza ve un aviso).
 * Lo roto entra solo a Producción con su ajuste (AjusteDepositoModal).
 * Lo que se elabora entra por la pantalla Producción (IngresoMercaderiaModal).
 */
let siguiente = 1;
const renglonVacio = () => ({ id: siguiente++, alimento: "", cantidad: "" });
const UNIDAD = { bolsa: "bolsas", unidad: "unidades", caja: "cajas", maple: "maples", kg: "kg" };
const fmt = (n) => Number(n || 0).toLocaleString("es-AR");
const pesos = (n) => Number(n || 0).toLocaleString("es-AR", { style: "currency", currency: "ARS" });
const avisar = (titulo, texto) => Swal.fire(titulo, texto, "warning");

const IngresoAjusteModal = ({ depositos = [], productos = [], motivos = [], conteoMinimo = 10, onClose, onGuardado }) => {
  const [motivo, setMotivo] = useState("");
  const [deposito, setDeposito] = useState(depositos.find((d) => d.key === "forrajeria")?.key || depositos[0]?.key || "");
  const [causa, setCausa] = useState(""); // devolución (30/12): de una lista
  const [observaciones, setObservaciones] = useState("");
  const [renglones, setRenglones] = useState([renglonVacio()]); // conteo
  const [numero, setNumero] = useState("");
  const [presupuesto, setPresupuesto] = useState(null); // devolución
  const [cantidades, setCantidades] = useState({}); // devolución: { alimento: n }
  const [buscando, setBuscando] = useState(false);
  const [saving, setSaving] = useState(false);

  const def = motivos.find((m) => m.key === motivo);
  const causaDef = def?.causas?.find((c) => c.key === causa);
  const pideDetalle = Boolean(def?.causa || causaDef?.detalle);

  const elegirMotivo = (m) => {
    setMotivo(m);
    setCausa("");
    setCantidades({});
  };

  const buscarPresupuesto = async () => {
    if (!numero.trim()) return avisar("Falta el número", "Escribí el número del presupuesto (ej.: 12/005).");
    setBuscando(true);
    setPresupuesto(null);
    setCantidades({});
    try {
      const p = await obtenerPresupuestoDevolucionForratuc(numero.trim());
      setPresupuesto(p);
      if (depositos.some((d) => d.key === p.deposito)) setDeposito(p.deposito);
    } catch (err) {
      avisar("Presupuesto", err.message);
    } finally {
      setBuscando(false);
    }
  };

  const grupos = [];
  for (const p of productos.filter((x) => vaEnDeposito(x, deposito))) {
    const titulo = grupoDeposito(p);
    const g = grupos.find((x) => x.titulo === titulo) || (grupos.push({ titulo, items: [] }), grupos[grupos.length - 1]);
    g.items.push(p);
  }
  const porKey = Object.fromEntries(productos.map((p) => [p.alimento, p]));
  const set = (id, cambios) => setRenglones((prev) => prev.map((r) => (r.id === id ? { ...r, ...cambios } : r)));

  // Los renglones con tope: lo vendido que falta volver.
  const conTope = motivo === "devolucion_cliente" ? presupuesto?.lineas : null;
  // Lo que baja de la cuenta corriente (30/12): lo devuelto al precio del presupuesto + el flete
  // de esas bolsas. La cuenta buena la hace el back (devolucionForratuc.services).
  const credito = (() => {
    if (!presupuesto?.enCuenta || !conTope) return null;
    let productos = 0;
    let bolsas = 0;
    for (const l of conTope) {
      let resta = Math.max(0, Number(cantidades[l.alimento]) || 0);
      for (const t of l.tramos || []) {
        const n = Math.min(resta, t.cantidad);
        productos += n * t.precio;
        resta -= n;
        if (l.conFlete) bolsas += n;
      }
    }
    const conFlete = presupuesto.flete ? Math.min(bolsas, presupuesto.flete.quedan) : 0;
    const flete = conFlete * (presupuesto.flete?.precio || 0);
    return { productos, conFlete, flete, total: productos + flete };
  })();
  const pasaMinimo = motivo === "conteo" && renglones.some((r) => Number(r.cantidad) > conteoMinimo);

  const guardar = async (e) => {
    e.preventDefault();
    if (!motivo) return avisar("Falta el motivo", "Elegí por qué entra la mercadería.");
    if (motivo === "devolucion_cliente" && !presupuesto) return avisar("Falta el presupuesto", "Buscá el presupuesto de la devolución.");
    if (def?.causas && !causa) return avisar("Falta la causa", "Elegí por qué lo devuelve.");
    if (pideDetalle && !observaciones.trim()) return avisar("Falta la causa", "Escribí la causa.");
    const lineas = motivo === "conteo"
      ? renglones.filter((r) => r.alimento || r.cantidad).map((r) => ({ alimento: r.alimento, bolsas: Number(r.cantidad) }))
      : (conTope || []).filter((l) => Number(cantidades[l.alimento]) > 0).map((l) => ({ alimento: l.alimento, bolsas: Number(cantidades[l.alimento]) }));
    if (!lineas.length) return avisar("Sin productos", "Cargá la cantidad de al menos un producto.");
    for (const l of lineas) {
      if (!l.alimento) return avisar("Falta el producto", "Elegí el producto en cada renglón.");
      if (!Number.isInteger(l.bolsas) || l.bolsas < 1) return avisar("Cantidad", "Las cantidades van de 1 en adelante, sin decimales.");
      const tope = conTope?.find((x) => x.alimento === l.alimento);
      if (tope && l.bolsas > tope.queda) return avisar("Cantidad", `De ${tope.nombre} pueden entrar hasta ${fmt(tope.queda)}.`);
    }
    setSaving(true);
    try {
      const r = await registrarIngresoAlimentoForratuc({
        motivo, causa: def?.causas ? causa : undefined, deposito: causaDef?.aProduccion ? "planta" : deposito, lineas, observaciones: observaciones.trim() || undefined,
        ...(motivo === "devolucion_cliente" ? { presupuesto: presupuesto._id } : {}),
      });
      if (!(await avisarPedidoAjuste(r, "El ingreso")))
        Swal.fire({ icon: "success", title: "Mercadería ingresada", timer: 1500, showConfirmButton: false });
      onGuardado?.();
    } catch (err) {
      Swal.fire("No se pudo ingresar", err.message, "warning");
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <div className="modal d-block" tabIndex="-1" role="dialog">
        <div className="modal-dialog modal-lg" role="document">
          <form className="modal-content" onSubmit={guardar}>
            <div className="modal-header">
              <h5 className="modal-title"><i className="bi bi-box-arrow-in-down me-2"></i>Ingresar mercadería</h5>
              <button type="button" className="btn-close" onClick={onClose} disabled={saving}></button>
            </div>
            <div className="modal-body">
              <div className="row g-3 mb-3">
                <div className="col-12 col-md-7">
                  <label className="form-label fw-semibold small mb-1">Por qué entra</label>
                  <select className="form-select" value={motivo} onChange={(e) => elegirMotivo(e.target.value)}>
                    <option value="">Elegí el motivo…</option>
                    {motivos.map((m) => <option key={m.key} value={m.key}>{m.etiqueta}</option>)}
                  </select>
                </div>
                <div className="col-12 col-md-5">
                  <label className="form-label fw-semibold small mb-1">Entra a</label>
                  <select className="form-select" value={causaDef?.aProduccion ? "planta" : deposito} disabled={Boolean(causaDef?.aProduccion)} onChange={(e) => setDeposito(e.target.value)}>
                    {depositos.map((d) => <option key={d.key} value={d.key}>{d.etiqueta}</option>)}
                  </select>
                </div>

                {motivo === "devolucion_cliente" && (
                  <div className="col-12">
                    <label className="form-label fw-semibold small mb-1">Presupuesto</label>
                    <div className="input-group" style={{ maxWidth: 320 }}>
                      <input className="form-control" value={numero} placeholder="Ej.: 12/005"
                        onChange={(e) => { setNumero(e.target.value); setPresupuesto(null); setCantidades({}); }}
                        onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); buscarPresupuesto(); } }} />
                      <button type="button" className="btn btn-outline-primary" onClick={buscarPresupuesto} disabled={buscando}>
                        {buscando ? "Buscando…" : "Buscar"}
                      </button>
                    </div>
                    {presupuesto && (
                      <div className="small mt-1">
                        <strong>{presupuesto.clienteNombre}</strong>
                        <span className="text-muted"> · {new Date(presupuesto.fecha).toLocaleDateString("es-AR", { timeZone: "UTC" })}</span>
                      </div>
                    )}
                  </div>
                )}

                {def?.causas && (
                  <div className="col-12">
                    <label className="form-label fw-semibold small mb-1">Causa <span className="text-danger">*</span></label>
                    <select className="form-select" value={causa} onChange={(e) => setCausa(e.target.value)}>
                      <option value="">Elegí la causa…</option>
                      {def.causas.map((c) => <option key={c.key} value={c.key}>{c.etiqueta}</option>)}
                    </select>
                    {causaDef?.aProduccion && <div className="form-text">No queda para la venta: entra directo al Depósito Producción.</div>}
                  </div>
                )}

                {motivo && (
                  <div className="col-12">
                    <label className="form-label fw-semibold small mb-1">
                      {pideDetalle ? <>{def?.causa ? "Causa" : "Detalle"} <span className="text-danger">*</span></> : <>Detalle <span className="text-muted fw-normal">(opcional)</span></>}
                    </label>
                    <input className="form-control" value={observaciones} maxLength={200}
                      placeholder={motivo === "conteo" ? "Por qué hay diferencia" : motivo === "devolucion_cliente" ? "Qué pasó" : ""}
                      onChange={(e) => setObservaciones(e.target.value)} />
                  </div>
                )}
              </div>

              {conTope && (
                <table className="table table-sm align-middle mb-2">
                  <thead className="table-light">
                    <tr>
                      <th>Producto</th>
                      <th className="text-end">Vendido</th>
                      <th className="text-end">Ya volvió</th>
                      <th style={{ width: 190 }}>Entra ahora</th>
                    </tr>
                  </thead>
                  <tbody>
                    {conTope.map((l) => (
                      <tr key={l.alimento}>
                        <td>{l.codigo} · {l.nombre}</td>
                        <td className="text-end">{fmt(l.salio)}</td>
                        <td className="text-end">{fmt(l.volvio)}</td>
                        <td>
                          <div className="input-group input-group-sm">
                            <input type="number" min="0" max={l.queda} step="1" className="form-control" disabled={!l.queda}
                              value={cantidades[l.alimento] ?? ""} placeholder={`hasta ${fmt(l.queda)}`}
                              onChange={(e) => setCantidades((c) => ({ ...c, [l.alimento]: e.target.value }))} />
                            <span className="input-group-text">{UNIDAD[l.unidad] || l.unidad}</span>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}

              {conTope && (credito ? (
                <div className="alert alert-info small py-2 mb-2">
                  Baja la cuenta corriente del cliente en <strong>{pesos(credito.total)}</strong>
                  {credito.total > 0 && <> (mercadería {pesos(credito.productos)}{credito.conFlete > 0 && <> + flete de {fmt(credito.conFlete)} bolsas {pesos(credito.flete)}</>})</>}
                </div>
              ) : (
                <div className="alert alert-secondary small py-2 mb-2">Presupuesto de contado: solo entra la mercadería, no hay cuenta corriente que bajar.</div>
              ))}

              {motivo === "conteo" && (
                <>
                  <table className="table table-sm align-middle mb-2">
                    <thead className="table-light">
                      <tr><th>Producto</th><th className="text-end" style={{ width: 110 }}>Hay</th><th style={{ width: 190 }}>Contaron de más</th><th style={{ width: 40 }}></th></tr>
                    </thead>
                    <tbody>
                      {renglones.map((r) => {
                        const p = porKey[r.alimento];
                        return (
                          <tr key={r.id}>
                            <td>
                              <select className="form-select form-select-sm" value={r.alimento} onChange={(e) => set(r.id, { alimento: e.target.value })}>
                                <option value="">Elegí un producto…</option>
                                {grupos.map((g) => (
                                  <optgroup key={g.titulo} label={g.titulo}>
                                    {g.items.map((it) => <option key={it.alimento} value={it.alimento}>{it.codigo} · {it.etiqueta}</option>)}
                                  </optgroup>
                                ))}
                              </select>
                            </td>
                            <td className="text-end small text-muted">{p ? fmt(p.porDeposito?.[deposito]) : "—"}</td>
                            <td>
                              <div className="input-group input-group-sm">
                                <input type="number" min="1" step="1" className="form-control" value={r.cantidad}
                                  onChange={(e) => set(r.id, { cantidad: e.target.value })} />
                                <span className="input-group-text">{p ? UNIDAD[p.unidad] || p.unidad : "—"}</span>
                              </div>
                            </td>
                            <td>
                              <button type="button" className="btn btn-sm btn-outline-danger border-0" title="Quitar"
                                onClick={() => setRenglones((prev) => (prev.length === 1 ? [renglonVacio()] : prev.filter((x) => x.id !== r.id)))}>
                                <i className="bi bi-x-lg"></i>
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                  <button type="button" className="btn btn-sm btn-outline-primary" onClick={() => setRenglones((prev) => [...prev, renglonVacio()])}>
                    <i className="bi bi-plus-lg me-1"></i>Agregar producto
                  </button>
                </>
              )}

              {pasaMinimo && (
                <div className="alert alert-warning small mt-3 mb-0">
                  Un ajuste por conteo tiene que ser mínimo. Pasa de {conteoMinimo}: se puede pedir, y quien autoriza lo va a ver marcado.
                </div>
              )}
              <div className="alert alert-light border small mt-3 mb-0">
                <i className="bi bi-info-circle me-1"></i>
                Entra con la fecha y hora de hoy.
                {motivo === "devolucion_cliente" && " La autoriza el responsable de devoluciones. Si es en cuenta corriente, la deuda baja recién cuando se aprueba."}
                {motivo === "conteo" && " Lo autoriza el Super Admin."}
                {!motivo && " Lo que se elabora entra por la pantalla Producción; lo roto, solo, con el ajuste por rotura; el pollo, los huevos y los pollitos, por los envíos de cada área."}
              </div>
            </div>
            <div className="modal-footer">
              <button type="button" className="btn btn-outline-secondary" onClick={onClose} disabled={saving}>Cancelar</button>
              <button type="submit" className="btn btn-success" disabled={saving}>
                {saving ? <span className="spinner-border spinner-border-sm me-1"></span> : <i className="bi bi-check-lg me-1"></i>}
                Ingresar
              </button>
            </div>
          </form>
        </div>
      </div>
      <div className="modal-backdrop show"></div>
    </>
  );
};

export default IngresoAjusteModal;
