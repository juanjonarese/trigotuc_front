import React, { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import Swal from "sweetalert2";
import Layout from "../../components/Layout";
import BuscadorCliente from "../../components/BuscadorCliente";
import { normalizarWhatsapp } from "../../utils/whatsappUtils";
import { exportarTablaExcel } from "../../utils/exportarExcel";
import { clienteDeEmpresa } from "../../utils/empresas";
import {
  obtenerAnalisisClientesForratuc,
  vincularVentasClienteForratuc,
  obtenerClientes,
  crearCliente,
} from "../../services/api";

/**
 * Análisis de clientes de Forratuc (2026-12-04, observación del cliente: "base
 * de clientes de contado con datos personales y mercadería que lleva"; el
 * usuario: "clientes recurrentes que no están comprando, o cualquier dato que
 * sirva para recuperarlos"). EN DESARROLLO: solo superadmin.
 *
 * Todo sale de los presupuestos emitidos (`GET /clientes-forratuc/analisis`):
 * visitas, total, cada cuántos días viene, hace cuánto no viene y qué lleva, con
 * un estado (activo, nuevo, en riesgo, dejó de venir, vino una vez). Las ventas
 * escritas a mano se juntan por nombre y se pueden PASAR AL PADRÓN (alta de
 * consumidor final + se le asignan esas ventas) para tener sus datos.
 */
const pesos = (n) =>
  new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS", maximumFractionDigits: 0 }).format(Number(n || 0));
const fmt = (n) => new Intl.NumberFormat("es-AR", { maximumFractionDigits: 1 }).format(Number(n || 0));
const fechaDia = (s) => (s ? s.split("-").reverse().join("/") : "—");

const COLOR_ESTADO = {
  activo: "bg-success",
  nuevo: "bg-info text-dark",
  en_riesgo: "bg-warning text-dark",
  perdido: "bg-danger",
  una_compra: "bg-secondary",
};

const PERIODOS = [
  { key: "", etiqueta: "Toda la historia" },
  { key: "365", etiqueta: "Último año" },
  { key: "180", etiqueta: "Últimos 6 meses" },
  { key: "90", etiqueta: "Últimos 3 meses" },
];
const desdeDe = (dias) => {
  if (!dias) return undefined;
  const d = new Date(Date.now() - Number(dias) * 86400000);
  return d.toLocaleDateString("en-CA", { timeZone: "America/Argentina/Tucuman" });
};

// Alta rápida de consumidor final (o elegir uno que ya está) para pasar al padrón
// las ventas escritas a mano con ese nombre.
const PasarAlPadronModal = ({ grupo, clientes, onClose, onListo }) => {
  const [modo, setModo] = useState("nuevo");
  const [form, setForm] = useState({ razonSocial: grupo.nombre, dni: "", telefono: "", direccion: "", localidad: "" });
  const [existente, setExistente] = useState("");
  const [saving, setSaving] = useState(false);
  const campo = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const guardar = async () => {
    setSaving(true);
    try {
      let clienteId = existente;
      if (modo === "nuevo") {
        if (!form.razonSocial.trim()) throw new Error("Poné el apellido y nombre.");
        const r = await crearCliente({
          tipo: "consumidor_final",
          empresas: ["forratuc"],
          razonSocial: form.razonSocial.trim(),
          dni: form.dni.trim() || undefined,
          telefono: form.telefono.trim() || undefined,
          direccion: form.direccion.trim() || undefined,
          localidad: form.localidad.trim() || undefined,
        });
        clienteId = r.cliente?._id;
      }
      if (!clienteId) throw new Error("Elegí el cliente.");
      const v = await vincularVentasClienteForratuc(grupo.clave, clienteId);
      Swal.fire({ icon: "success", title: "Pasado al padrón", text: `${v.vinculados} ventas quedaron a nombre de ${v.razonSocial}.`, timer: 3000, showConfirmButton: false });
      onListo();
    } catch (err) {
      Swal.fire("Error", err.message || "No se pudo.", "error");
      setSaving(false);
    }
  };

  return (
    <>
      <div className="modal d-block" tabIndex="-1" role="dialog">
        <div className="modal-dialog modal-alta" role="document">
          <div className="modal-content">
            <div className="modal-header">
              <h5 className="modal-title"><i className="bi bi-person-plus me-2"></i>Pasar al padrón</h5>
              <button type="button" className="btn-close" onClick={onClose} disabled={saving}></button>
            </div>
            <div className="modal-body">
              <p className="small text-muted">
                Las <strong>{grupo.tickets}</strong> ventas escritas como {grupo.variantes.map((v) => `"${v}"`).join(", ")} van a
                quedar a nombre del cliente. El papel ya impreso no cambia.
              </p>
              <div className="btn-group btn-group-sm mb-3">
                <button className={`btn ${modo === "nuevo" ? "btn-dark" : "btn-outline-secondary"}`} onClick={() => setModo("nuevo")}>Darlo de alta</button>
                <button className={`btn ${modo === "existente" ? "btn-dark" : "btn-outline-secondary"}`} onClick={() => setModo("existente")}>Ya está en el padrón</button>
              </div>
              {modo === "nuevo" ? (
                <div className="row g-2">
                  <div className="col-12">
                    <label className="form-label small mb-1">Apellido y nombre *</label>
                    <input className="form-control" value={form.razonSocial} onChange={campo("razonSocial")} />
                  </div>
                  <div className="col-6">
                    <label className="form-label small mb-1">DNI</label>
                    <input className="form-control" value={form.dni} onChange={campo("dni")} />
                  </div>
                  <div className="col-6">
                    <label className="form-label small mb-1">Celular</label>
                    <input className="form-control" value={form.telefono} onChange={campo("telefono")} />
                  </div>
                  <div className="col-7">
                    <label className="form-label small mb-1">Dirección</label>
                    <input className="form-control" value={form.direccion} onChange={campo("direccion")} />
                  </div>
                  <div className="col-5">
                    <label className="form-label small mb-1">Localidad</label>
                    <input className="form-control" value={form.localidad} onChange={campo("localidad")} />
                  </div>
                  <div className="col-12 small text-muted">Se da de alta como <strong>consumidor final</strong> de Forratuc. El resto de los datos se completa en Altas → Clientes.</div>
                </div>
              ) : (
                <BuscadorCliente clientes={clientes} value={existente} onChange={setExistente} placeholder="Buscá por nombre, DNI o teléfono..." />
              )}
            </div>
            <div className="modal-footer">
              <button className="btn btn-secondary" onClick={onClose} disabled={saving}>Cancelar</button>
              <button className="btn btn-primary" onClick={guardar} disabled={saving}>
                {saving ? <span className="spinner-border spinner-border-sm me-1"></span> : <i className="bi bi-check-lg me-1"></i>}
                Pasar al padrón
              </button>
            </div>
          </div>
        </div>
      </div>
      <div className="modal-backdrop show"></div>
    </>
  );
};

const ForratucAnalisisClientesPage = () => {
  const navigate = useNavigate();
  const [datos, setDatos] = useState(null);
  const [loading, setLoading] = useState(true);
  const [periodo, setPeriodo] = useState("");
  const [solapa, setSolapa] = useState("padron");
  const [estado, setEstado] = useState("");
  const [tipo, setTipo] = useState("");
  const [buscar, setBuscar] = useState("");
  const [orden, setOrden] = useState("total");
  const [clientes, setClientes] = useState([]);
  const [pasando, setPasando] = useState(null);

  const cargar = async () => {
    setLoading(true);
    try {
      setDatos(await obtenerAnalisisClientesForratuc(desdeDe(periodo)));
    } catch (err) {
      Swal.fire("Error", err.message || "No se pudo cargar el análisis.", "error");
    } finally {
      setLoading(false);
    }
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { cargar(); }, [periodo]);
  useEffect(() => {
    obtenerClientes()
      .then((cls) => setClientes((Array.isArray(cls) ? cls : cls?.clientes || []).filter((c) => clienteDeEmpresa(c, "forratuc"))))
      .catch(() => {});
  }, []);

  const estados = datos?.estados || [];
  const etiquetaEstado = (k) => estados.find((e) => e.key === k)?.etiqueta || k;
  const filas = useMemo(() => (solapa === "padron" ? datos?.padron || [] : datos?.sinPadron || []), [datos, solapa]);

  const visibles = useMemo(() => {
    const q = buscar.trim().toLowerCase();
    const ordenar = {
      total: (a, b) => b.total - a.total,
      compras: (a, b) => b.compras - a.compras,
      sinComprar: (a, b) => b.diasSinComprar - a.diasSinComprar,
      reciente: (a, b) => a.diasSinComprar - b.diasSinComprar,
    }[orden];
    return filas
      .filter((f) => !estado || f.estado === estado)
      .filter((f) => solapa !== "padron" || !tipo || f.tipo === tipo)
      .filter((f) => !q || `${f.nombre} ${f.celular || ""} ${f.dni || ""} ${f.cuit || ""} ${(f.variantes || []).join(" ")}`.toLowerCase().includes(q))
      .sort(ordenar);
  }, [filas, estado, tipo, buscar, orden, solapa]);

  const conteo = (k) => filas.filter((f) => f.estado === k && (solapa !== "padron" || !tipo || f.tipo === tipo)).length;

  const mensajeWhatsapp = (f) => {
    const lleva = (f.productos || []).slice(0, 2).map((p) => p.descripcion).join(" y ");
    return `Hola ${f.nombre}, te escribimos de Forratuc. Hace un tiempo que no te vemos` +
      (lleva ? ` y queríamos avisarte que tenemos ${lleva}` : "") + `. ¡Te esperamos!`;
  };

  const excel = () => exportarTablaExcel({
    filas: visibles,
    nombreHoja: solapa === "padron" ? "Clientes del padrón" : "Escritos a mano",
    nombreArchivo: "analisis_clientes_forratuc",
    columnas: [
      { header: "Cliente", valor: (f) => f.nombre },
      ...(solapa === "padron"
        ? [
            { header: "Tipo", valor: (f) => (f.tipo === "consumidor_final" ? "Consumidor final" : "Cuenta corriente") },
            { header: "Celular", valor: (f) => f.celular || "" },
            { header: "DNI / CUIT", valor: (f) => f.dni || f.cuit || "" },
            { header: "Localidad", valor: (f) => f.localidad || "" },
          ]
        : [{ header: "Cómo se escribió", valor: (f) => f.variantes.join(" / ") }]),
      { header: "Estado", valor: (f) => etiquetaEstado(f.estado) },
      { header: "Visitas", valor: (f) => f.compras },
      { header: "Total", valor: (f) => f.total },
      { header: "Ticket promedio", valor: (f) => f.ticketPromedio },
      { header: "Viene cada (días)", valor: (f) => f.frecuencia ?? "" },
      { header: "Primera compra", valor: (f) => fechaDia(f.primeraCompra) },
      { header: "Última compra", valor: (f) => fechaDia(f.ultimaCompra) },
      { header: "Días sin comprar", valor: (f) => f.diasSinComprar },
      { header: "Lo que más lleva", valor: (f) => (f.productos || []).slice(0, 5).map((p) => `${p.descripcion} (${fmt(p.cantidad)} ${p.unidad})`).join(" · ") },
    ],
  });

  return (
    <Layout>
      <div className="container-fluid">
        <div className="d-flex flex-wrap align-items-center gap-2 mb-4">
          <button className="btn btn-outline-secondary btn-sm" onClick={() => navigate("/forratuc")}>
            <i className="bi bi-arrow-left"></i>
          </button>
          <h1 className="h3 mb-0">
            <i className="bi bi-people me-2 text-secondary"></i>
            Análisis de clientes
          </h1>
          <span className="badge bg-warning text-dark">En desarrollo</span>
          <div className="ms-auto d-flex gap-2">
            <select className="form-select form-select-sm" value={periodo} onChange={(e) => setPeriodo(e.target.value)}>
              {PERIODOS.map((p) => <option key={p.key} value={p.key}>{p.etiqueta}</option>)}
            </select>
            <button className="btn btn-outline-success btn-sm text-nowrap" onClick={excel} disabled={!visibles.length}>
              <i className="bi bi-file-earmark-excel me-1"></i>Excel
            </button>
          </div>
        </div>

        {datos && datos.ventasSinCliente > 0 && (
          <div className="alert alert-light border small py-2">
            <i className="bi bi-info-circle me-1"></i>
            De <strong>{datos.ventas}</strong> ventas del período, <strong>{datos.ventasSinCliente}</strong> se cargaron con el nombre escrito a mano,
            sin cliente del padrón: no tienen teléfono ni datos para contactarlos. En la solapa <strong>Escritos a mano</strong> están los que se repiten;
            pasalos al padrón para tener sus datos. De ahora en más conviene elegir al cliente del padrón también en las ventas de contado.
          </div>
        )}

        <ul className="nav nav-tabs mb-3">
          <li className="nav-item">
            <button className={`nav-link ${solapa === "padron" ? "active" : ""}`} onClick={() => { setSolapa("padron"); setEstado(""); }}>
              Del padrón {datos ? `(${datos.padron.length})` : ""}
            </button>
          </li>
          <li className="nav-item">
            <button className={`nav-link ${solapa === "aMano" ? "active" : ""}`} onClick={() => { setSolapa("aMano"); setEstado(""); }}>
              Escritos a mano {datos ? `(${datos.sinPadron.length})` : ""}
            </button>
          </li>
        </ul>

        <div className="d-flex flex-wrap gap-2 mb-3">
          <button className={`btn btn-sm ${!estado ? "btn-dark" : "btn-outline-secondary"}`} onClick={() => setEstado("")}>Todos</button>
          {estados.map((e) => (
            <button key={e.key} className={`btn btn-sm ${estado === e.key ? "btn-dark" : "btn-outline-secondary"}`} onClick={() => setEstado(e.key)}>
              <span className={`badge ${COLOR_ESTADO[e.key]} me-1`}>{conteo(e.key)}</span>{e.etiqueta}
            </button>
          ))}
        </div>

        <div className="card border-0 shadow-sm">
          <div className="card-body">
            <div className="d-flex flex-wrap align-items-end gap-2 mb-3">
              <input className="form-control form-control-sm" style={{ maxWidth: 280 }} placeholder="Buscar nombre, DNI o teléfono"
                value={buscar} onChange={(e) => setBuscar(e.target.value)} />
              {solapa === "padron" && (
                <select className="form-select form-select-sm" style={{ maxWidth: 200 }} value={tipo} onChange={(e) => setTipo(e.target.value)}>
                  <option value="">Todos los tipos</option>
                  <option value="consumidor_final">Consumidor final</option>
                  <option value="cuenta_corriente">Cuenta corriente</option>
                </select>
              )}
              <select className="form-select form-select-sm" style={{ maxWidth: 220 }} value={orden} onChange={(e) => setOrden(e.target.value)}>
                <option value="total">Más compraron ($)</option>
                <option value="compras">Más visitas</option>
                <option value="sinComprar">Hace más que no vienen</option>
                <option value="reciente">Vinieron hace poco</option>
              </select>
              <div className="ms-auto small text-muted align-self-center">
                Estado: <em>en riesgo</em> = hace más de 1,5 veces su frecuencia que no viene; <em>dejó de venir</em> = más de 3 veces (y más de 60 días).
              </div>
            </div>

            {loading ? (
              <div className="text-center p-4"><div className="spinner-border text-primary" role="status"></div></div>
            ) : visibles.length === 0 ? (
              <div className="text-muted text-center py-4">No hay clientes con ese filtro.</div>
            ) : (
              <div className="table-responsive">
                <table className="table table-sm align-middle mb-0">
                  <thead className="table-light">
                    <tr>
                      <th>Cliente</th>
                      <th>Estado</th>
                      <th className="text-end">Visitas</th>
                      <th className="text-end">Total</th>
                      <th className="text-end">Viene cada</th>
                      <th>Última compra</th>
                      <th>Lo que más lleva</th>
                      <th></th>
                    </tr>
                  </thead>
                  <tbody>
                    {visibles.map((f) => {
                      const wa = normalizarWhatsapp(f.celular);
                      return (
                        <tr key={f.cliente || f.clave}>
                          <td>
                            <div className="fw-semibold">{f.nombre}</div>
                            <div className="small text-muted">
                              {solapa === "padron"
                                ? [f.tipo === "consumidor_final" ? "Consumidor final" : "Cta. cte.", f.celular, f.localidad].filter(Boolean).join(" · ")
                                : f.variantes.length > 1 ? `escrito: ${f.variantes.join(" / ")}` : "sin datos de contacto"}
                            </div>
                          </td>
                          <td><span className={`badge ${COLOR_ESTADO[f.estado]}`}>{etiquetaEstado(f.estado)}</span></td>
                          <td className="text-end">{f.compras}</td>
                          <td className="text-end">
                            {pesos(f.total)}
                            <div className="small text-muted">prom. {pesos(f.ticketPromedio)}</div>
                          </td>
                          <td className="text-end">{f.frecuencia != null ? `${f.frecuencia} días` : "—"}</td>
                          <td className="small">
                            {fechaDia(f.ultimaCompra)}
                            <div className={f.estado === "perdido" || f.estado === "en_riesgo" ? "text-danger" : "text-muted"}>
                              hace {f.diasSinComprar} días
                            </div>
                          </td>
                          <td className="small" style={{ maxWidth: 320 }}>
                            {(f.productos || []).slice(0, 3).map((p) => (
                              <div key={p.descripcion} className="text-truncate">{p.descripcion} <span className="text-muted">({fmt(p.cantidad)} {p.unidad})</span></div>
                            ))}
                          </td>
                          <td className="text-end text-nowrap">
                            {wa && (
                              <a className="btn btn-sm btn-outline-success me-1" title="Escribirle por WhatsApp" target="_blank" rel="noreferrer"
                                href={`https://wa.me/${wa}?text=${encodeURIComponent(mensajeWhatsapp(f))}`}>
                                <i className="bi bi-whatsapp"></i>
                              </a>
                            )}
                            {solapa === "aMano" && (
                              <button className="btn btn-sm btn-outline-primary" onClick={() => setPasando(f)}>
                                <i className="bi bi-person-plus me-1"></i>Pasar al padrón
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>

        {pasando && (
          <PasarAlPadronModal grupo={pasando} clientes={clientes} onClose={() => setPasando(null)}
            onListo={() => { setPasando(null); cargar(); }} />
        )}
      </div>
    </Layout>
  );
};

export default ForratucAnalisisClientesPage;
