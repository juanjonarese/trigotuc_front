import React, { useEffect, useMemo, useState } from "react";
import Swal from "sweetalert2";
import Layout from "../components/Layout";
import { obtenerProveedores, crearProveedor, actualizarProveedor, eliminarProveedor } from "../services/api";
import { obtenerEmpresasUsuario, colorEmpresa, nombreEmpresa, empresaActual } from "../utils/empresas";
import { CONDICIONES_IVA } from "../utils/clientes";
import "../css/Tablas.css";

/**
 * Altas → Proveedores (2026-12-14, pedido del usuario; en desarrollo: solo
 * superadmin). Padrón ÚNICO del grupo, como el de clientes: cada proveedor tilda
 * las empresas a las que les vende y cada una lleva su cuenta con él (Cuentas
 * corrientes → Proveedores, y Pago a proveedores).
 */
const VACIO = {
  codigo: "", razonSocial: "", nombreFantasia: "", cuit: "", condicionIva: "", ingresosBrutos: "",
  direccion: "", localidad: "", provincia: "Tucumán", codigoPostal: "", telefono: "", email: "", contacto: "",
  rubro: "", plazoPago: "", banco: "", cbu: "", alias: "", observaciones: "", activo: true,
};
const sinTildes = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

const Seccion = ({ titulo, children }) => (
  <div className="mb-3">
    <div className="fw-semibold small text-uppercase text-muted border-bottom mb-2 pb-1">{titulo}</div>
    {children}
  </div>
);

const ProveedoresPage = () => {
  const [proveedores, setProveedores] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [buscar, setBuscar] = useState("");
  const [verInactivos, setVerInactivos] = useState(false);
  const [editando, setEditando] = useState(null); // null = cerrado; {} = alta; proveedor = edición
  const [form, setForm] = useState(VACIO);
  const [empresas, setEmpresas] = useState([]);
  const [guardando, setGuardando] = useState(false);
  const suyas = useMemo(() => obtenerEmpresasUsuario(), []);

  const cargar = async () => {
    setCargando(true);
    try {
      setProveedores(await obtenerProveedores());
    } catch (e) {
      Swal.fire("Error", e.message || "No se pudieron leer los proveedores.", "error");
    } finally {
      setCargando(false);
    }
  };
  useEffect(() => { cargar(); }, []);

  const abrir = (p = null) => {
    if (p) {
      setForm({ ...VACIO, ...Object.fromEntries(Object.keys(VACIO).map((k) => [k, p[k] ?? VACIO[k]])) });
      setEmpresas(p.empresas || []);
      setEditando(p);
    } else {
      setForm(VACIO);
      setEmpresas([empresaActual(window.location.pathname) || suyas[0]?.clave].filter(Boolean));
      setEditando({});
    }
  };
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));
  const campo = (k, etiqueta, props = {}) => (
    <div className={props.col || "col-md-6"}>
      <label className="form-label small mb-1">{etiqueta}</label>
      <input className="form-control form-control-sm" value={form[k]} onChange={(e) => set(k, e.target.value)}
        type={props.type || "text"} placeholder={props.placeholder} autoComplete="off" />
    </div>
  );

  const guardar = async () => {
    if (!form.razonSocial.trim()) return Swal.fire("Falta la razón social", "Poné la razón social del proveedor.", "warning");
    if (empresas.length === 0) return Swal.fire("Faltan las empresas", "Tildá al menos una empresa a la que le vende.", "warning");
    setGuardando(true);
    try {
      const datos = { ...form, empresas, codigo: form.codigo === "" && !editando?._id ? undefined : form.codigo };
      if (editando?._id) await actualizarProveedor(editando._id, datos);
      else await crearProveedor(datos);
      setEditando(null);
      Swal.fire({ icon: "success", title: "Proveedor guardado", timer: 1500, showConfirmButton: false });
      cargar();
    } catch (e) {
      Swal.fire("Error", e.message || "No se pudo guardar.", "error");
    } finally {
      setGuardando(false);
    }
  };

  const borrar = async (p) => {
    const r = await Swal.fire({ icon: "warning", title: `¿Borrar ${p.razonSocial}?`, text: "Si tiene movimientos en su cuenta, queda desactivado.",
      showCancelButton: true, confirmButtonText: "Sí, borrar", cancelButtonText: "Cancelar", confirmButtonColor: "#dc3545" });
    if (!r.isConfirmed) return;
    try {
      const res = await eliminarProveedor(p._id);
      Swal.fire({ icon: "success", title: res.msg, timer: 2000, showConfirmButton: false });
      cargar();
    } catch (e) {
      Swal.fire("Error", e.message, "error");
    }
  };

  const filtrados = proveedores
    .filter((p) => verInactivos || p.activo !== false)
    .filter((p) => !buscar || [p.razonSocial, p.nombreFantasia, p.cuit, p.rubro, p.codigo].some((x) => sinTildes(x).includes(sinTildes(buscar))));

  return (
    <Layout>
      <div className="container-fluid py-3">
        <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
          <div>
            <h4 className="mb-0"><i className="bi bi-shop me-2"></i>Proveedores</h4>
            <div className="small text-muted">Padrón del grupo. La cuenta corriente y los pagos van en Cuentas corrientes → Proveedores y en Pago a proveedores.</div>
          </div>
          <button className="btn btn-primary" onClick={() => abrir()}><i className="bi bi-plus-lg me-1"></i>Nuevo proveedor</button>
        </div>

        <div className="d-flex flex-wrap gap-2 align-items-center mb-2">
          <input className="form-control" style={{ maxWidth: 360 }} placeholder="Buscar por nombre, CUIT, rubro o código..."
            value={buscar} onChange={(e) => setBuscar(e.target.value)} />
          <div className="form-check">
            <input className="form-check-input" type="checkbox" id="verInactivos" checked={verInactivos} onChange={(e) => setVerInactivos(e.target.checked)} />
            <label className="form-check-label small" htmlFor="verInactivos">Ver los desactivados</label>
          </div>
        </div>

        {cargando ? (
          <div className="text-center py-5"><span className="spinner-border"></span></div>
        ) : filtrados.length === 0 ? (
          <div className="alert alert-light border">{proveedores.length ? "Ninguno coincide con la búsqueda." : "Todavía no hay proveedores cargados."}</div>
        ) : (
          <div className="table-responsive">
            <table className="table table-sm table-hover align-middle">
              <thead className="table-light">
                <tr><th>Cód.</th><th>Razón social</th><th>CUIT</th><th>Rubro</th><th>Teléfono</th><th>Plazo</th><th>Empresas</th><th></th></tr>
              </thead>
              <tbody>
                {filtrados.map((p) => (
                  <tr key={p._id} className={p.activo === false ? "text-muted" : ""}>
                    <td>{p.codigo}</td>
                    <td className="fw-semibold">
                      {p.razonSocial}
                      {p.nombreFantasia && <div className="small text-muted fw-normal">{p.nombreFantasia}</div>}
                      {p.activo === false && <span className="badge bg-secondary ms-2">desactivado</span>}
                    </td>
                    <td className="small">{p.cuit || "—"}</td>
                    <td className="small">{p.rubro || "—"}</td>
                    <td className="small">{p.telefono || "—"}</td>
                    <td className="small">{p.plazoPago != null ? `${p.plazoPago} días` : "—"}</td>
                    <td>
                      {(p.empresas || []).map((e) => (
                        <span key={e} className="badge bg-light text-dark border me-1">
                          <i className="bi bi-circle-fill me-1" style={{ color: colorEmpresa(e), fontSize: "0.55rem" }}></i>{nombreEmpresa(e)}
                        </span>
                      ))}
                    </td>
                    <td className="text-end text-nowrap">
                      <button className="btn btn-sm btn-outline-primary me-1" onClick={() => abrir(p)} title="Editar"><i className="bi bi-pencil"></i></button>
                      <button className="btn btn-sm btn-outline-danger" onClick={() => borrar(p)} title="Borrar"><i className="bi bi-trash"></i></button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {editando && (
        <>
          <div className="modal d-block" tabIndex="-1">
            <div className="modal-dialog modal-alta modal-dialog-scrollable my-3">
              <div className="modal-content">
                <div className="modal-header">
                  <h5 className="modal-title">{editando._id ? `Editar ${editando.razonSocial}` : "Nuevo proveedor"}</h5>
                  <button type="button" className="btn-close" onClick={() => setEditando(null)} disabled={guardando}></button>
                </div>
                <div className="modal-body">
                  <Seccion titulo="Empresas a las que les vende">
                    <div className="d-flex flex-wrap gap-3">
                      {suyas.map((e) => (
                        <div className="form-check" key={e.clave}>
                          <input className="form-check-input" type="checkbox" id={`emp-${e.clave}`} checked={empresas.includes(e.clave)}
                            onChange={(ev) => setEmpresas((l) => (ev.target.checked ? [...l, e.clave] : l.filter((x) => x !== e.clave)))} />
                          <label className="form-check-label small" htmlFor={`emp-${e.clave}`}>
                            <i className="bi bi-circle-fill me-1" style={{ color: colorEmpresa(e.clave), fontSize: "0.6rem" }}></i>{e.nombre}
                          </label>
                        </div>
                      ))}
                    </div>
                  </Seccion>
                  <Seccion titulo="Datos del proveedor">
                    <div className="row g-2">
                      {campo("codigo", "Código", { col: "col-md-3", type: "number", placeholder: editando._id ? "" : "El siguiente" })}
                      {campo("razonSocial", "Razón social *", { col: "col-md-9" })}
                      {campo("nombreFantasia", "Nombre de fantasía")}
                      {campo("rubro", "Qué nos vende (rubro)", { placeholder: "Maíz, envases, veterinaria..." })}
                      {campo("direccion", "Dirección")}
                      {campo("localidad", "Localidad", { col: "col-md-3" })}
                      {campo("provincia", "Provincia", { col: "col-md-3" })}
                      {campo("telefono", "Teléfono", { col: "col-md-4" })}
                      {campo("email", "Mail", { col: "col-md-4", type: "email" })}
                      {campo("contacto", "Contacto", { col: "col-md-4" })}
                    </div>
                  </Seccion>
                  <Seccion titulo="Datos impositivos">
                    <div className="row g-2">
                      {campo("cuit", "CUIT", { col: "col-md-4", placeholder: "30-12345678-9" })}
                      <div className="col-md-4">
                        <label className="form-label small mb-1">Condición de IVA</label>
                        <select className="form-select form-select-sm" value={form.condicionIva} onChange={(e) => set("condicionIva", e.target.value)}>
                          <option value="">—</option>
                          {CONDICIONES_IVA.map((c) => <option key={c.key} value={c.key}>{c.etiqueta}</option>)}
                        </select>
                      </div>
                      {campo("ingresosBrutos", "Ingresos Brutos", { col: "col-md-4" })}
                    </div>
                  </Seccion>
                  <Seccion titulo="Pago">
                    <div className="row g-2">
                      <div className="col-md-4">
                        <label className="form-label small mb-1">Plazo de pago</label>
                        <div className="input-group input-group-sm">
                          <input type="number" min="0" className="form-control" value={form.plazoPago} placeholder="Sin plazo"
                            onChange={(e) => set("plazoPago", e.target.value)} />
                          <span className="input-group-text">días</span>
                        </div>
                        <div className="form-text mt-0">Propone el vencimiento de sus facturas.</div>
                      </div>
                      {campo("banco", "Banco", { col: "col-md-8" })}
                      {campo("cbu", "CBU / CVU", { col: "col-md-6" })}
                      {campo("alias", "Alias", { col: "col-md-6" })}
                    </div>
                  </Seccion>
                  <label className="form-label small mb-1">Observaciones</label>
                  <textarea className="form-control form-control-sm" rows={2} value={form.observaciones} onChange={(e) => set("observaciones", e.target.value)} />
                  {editando._id && (
                    <div className="form-check mt-2">
                      <input className="form-check-input" type="checkbox" id="activo" checked={!!form.activo} onChange={(e) => set("activo", e.target.checked)} />
                      <label className="form-check-label small" htmlFor="activo">Activo</label>
                    </div>
                  )}
                </div>
                <div className="modal-footer">
                  <button className="btn btn-outline-secondary" onClick={() => setEditando(null)} disabled={guardando}>Cancelar</button>
                  <button className="btn btn-primary" onClick={guardar} disabled={guardando}>
                    {guardando && <span className="spinner-border spinner-border-sm me-1"></span>}Guardar
                  </button>
                </div>
              </div>
            </div>
          </div>
          <div className="modal-backdrop show"></div>
        </>
      )}
    </Layout>
  );
};

export default ProveedoresPage;
