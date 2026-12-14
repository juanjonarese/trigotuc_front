import React, { useEffect, useMemo, useState } from "react";
import Swal from "sweetalert2";
import BuscadorCliente from "../BuscadorCliente";
import { obtenerClientes, obtenerProveedores, registrarPagoTercero } from "../../services/api";
import { obtenerEmpresasUsuario, nombreEmpresa, clienteDeEmpresa } from "../../utils/empresas";
import { obtenerFechaHoy } from "../../utils/dateUtils";
import { avisarPedidoAjuste, esSuperadmin } from "../../utils/pedidoAjuste";

/**
 * El CLIENTE le transfirió directo a uno o varios PROVEEDORES (2026-12-14,
 * pedido del usuario). Una operación PT- que baja lo que el cliente nos debe
 * (cobro sin caja) y lo que le debemos a cada proveedor (orden de pago), los dos
 * imputados solos a lo más viejo. El proveedor puede ser de otra empresa.
 * `empresaCliente` / `empresaProveedor`: con qué arranca (la pantalla desde la que se abre).
 */
const pesos = (n) => Number(n || 0).toLocaleString("es-AR", { style: "currency", currency: "ARS" });
const CON_CUENTA = ["forratuc", "avicola"];

const PagoTerceroModal = ({ empresaCliente: empCli = "forratuc", empresaProveedor = "", onClose, onGuardado }) => {
  const visibles = useMemo(() => {
    const e = (obtenerEmpresasUsuario() || []).map((x) => x.clave || x);
    const lista = CON_CUENTA.filter((k) => !e.length || e.includes(k));
    return lista.length ? lista : CON_CUENTA;
  }, []);
  const [clientes, setClientes] = useState([]);
  const [proveedores, setProveedores] = useState([]);
  const [empresaCliente, setEmpresaCliente] = useState(visibles.includes(empCli) ? empCli : visibles[0]);
  const [cliente, setCliente] = useState("");
  const [fecha, setFecha] = useState(obtenerFechaHoy());
  const [operacion, setOperacion] = useState("");
  const [observaciones, setObservaciones] = useState("");
  const [destinos, setDestinos] = useState([{ empresa: empresaProveedor || empCli, proveedor: "", importe: "" }]);
  const [guardando, setGuardando] = useState(false);

  useEffect(() => {
    obtenerClientes().then((c) => setClientes(Array.isArray(c) ? c : c?.clientes || [])).catch(() => {});
    obtenerProveedores().then((p) => setProveedores((p || []).filter((x) => x.activo !== false))).catch(() => {});
  }, []);

  const clientesEmpresa = useMemo(() => clientes.filter((c) => clienteDeEmpresa(c, empresaCliente))
    .sort((a, b) => String(a.razonSocial).localeCompare(String(b.razonSocial))), [clientes, empresaCliente]);
  const provDe = (emp) => proveedores.filter((p) => !(p.empresas || []).length || p.empresas.includes(emp));
  const total = destinos.reduce((a, d) => a + (Number(d.importe) || 0), 0);
  const cambiar = (i, campo, valor) => setDestinos((ds) => ds.map((d, j) => (j === i ? { ...d, [campo]: valor, ...(campo === "empresa" && { proveedor: "" }) } : d)));
  const otraEmpresa = destinos.some((d) => d.empresa && d.empresa !== empresaCliente && Number(d.importe) > 0);

  const guardar = async () => {
    if (!cliente) return Swal.fire("Falta el cliente", "Elegí el cliente que transfirió.", "warning");
    if (!operacion.trim()) return Swal.fire("Falta el n° de operación", "Poné el número de la transferencia.", "warning");
    if (!(total > 0)) return Swal.fire("Falta el importe", "Cargá a qué proveedor y cuánto.", "warning");
    const nombre = clientes.find((c) => c._id === cliente)?.razonSocial || "";
    const detalle = destinos.filter((d) => Number(d.importe) > 0)
      .map((d) => `${proveedores.find((p) => p._id === d.proveedor)?.razonSocial || "?"}: ${pesos(d.importe)}`).join("<br>");
    const ok = await Swal.fire({
      title: esSuperadmin() ? "¿Registrar el pago?" : "¿Pedir la autorización?", icon: "question", showCancelButton: true,
      confirmButtonText: esSuperadmin() ? "Registrar" : "Pedir autorización", cancelButtonText: "Volver",
      html: `<b>${nombre}</b> baja su deuda en <b>${pesos(total)}</b><br>y se les paga a:<br>${detalle}<br><small class="text-muted">No pasa por la caja.${esSuperadmin() ? "" : " Se graba cuando el Super Admin lo apruebe."}</small>`,
    });
    if (!ok.isConfirmed) return;
    setGuardando(true);
    try {
      const pt = await registrarPagoTercero({
        fecha, empresaCliente, cliente, operacion, observaciones,
        destinos: destinos.filter((d) => d.proveedor || Number(d.importe) > 0).map((d) => ({ ...d, importe: Number(d.importe) })),
      });
      // Los que no son superadmin dejan un pedido (14/12): se graba al aprobarlo.
      if (await avisarPedidoAjuste(pt, "El pago")) return onGuardado?.(null);
      await Swal.fire("Listo", `${pt.numero}: recibo ${pt.numeroCobro} al cliente y ${pt.destinos.map((d) => d.numeroPago).join(", ")} a los proveedores.`, "success");
      onGuardado?.(pt);
    } catch (e) {
      Swal.fire("No se pudo registrar", e.message, "error");
    } finally {
      setGuardando(false);
    }
  };

  return (
    <div className="modal d-block" tabIndex="-1" style={{ background: "rgba(0,0,0,.5)" }}>
      <div className="modal-dialog modal-lg">
        <div className="modal-content">
          <div className="modal-header">
            <h5 className="modal-title"><i className="bi bi-arrow-left-right me-2"></i>El cliente le pagó a proveedores</h5>
            <button type="button" className="btn-close" onClick={onClose}></button>
          </div>
          <div className="modal-body">
            <div className="small text-muted mb-3">
              El cliente transfirió directo a uno o varios proveedores. Baja lo que el cliente nos debe y lo que les debemos a ellos,
              a lo más viejo de cada cuenta. <b>No pasa por la caja.</b>
              {!esSuperadmin() && <> Lo tiene que <b>autorizar el Super Admin</b>: se graba cuando lo apruebe.</>}
            </div>
            <div className="row g-2 mb-3">
              <div className="col-md-3">
                <label className="form-label small mb-0">Cliente de</label>
                <select className="form-select" value={empresaCliente} onChange={(e) => { setEmpresaCliente(e.target.value); setCliente(""); }}>
                  {visibles.map((k) => <option key={k} value={k}>{nombreEmpresa(k)}</option>)}
                </select>
              </div>
              <div className="col-md-9">
                <label className="form-label small mb-0">Cliente que transfirió</label>
                <BuscadorCliente clientes={clientesEmpresa} value={cliente} onChange={(id) => setCliente(id?._id || id || "")} />
              </div>
              <div className="col-md-3">
                <label className="form-label small mb-0">Fecha</label>
                <input type="date" className="form-control" value={fecha} onChange={(e) => setFecha(e.target.value)} />
              </div>
              <div className="col-md-4">
                <label className="form-label small mb-0">N° de operación</label>
                <input className="form-control" value={operacion} onChange={(e) => setOperacion(e.target.value)} placeholder="de la transferencia" />
              </div>
              <div className="col-md-5">
                <label className="form-label small mb-0">Observaciones</label>
                <input className="form-control" value={observaciones} onChange={(e) => setObservaciones(e.target.value)} />
              </div>
            </div>

            <label className="form-label fw-semibold mb-1">A quién le transfirió</label>
            {destinos.map((d, i) => (
              <div className="row g-2 mb-2 align-items-center" key={i}>
                <div className="col-md-3">
                  <select className="form-select form-select-sm" value={d.empresa} onChange={(e) => cambiar(i, "empresa", e.target.value)}>
                    {CON_CUENTA.map((k) => <option key={k} value={k}>Proveedor de {nombreEmpresa(k)}</option>)}
                  </select>
                </div>
                <div className="col-md-5">
                  <select className="form-select form-select-sm" value={d.proveedor} onChange={(e) => cambiar(i, "proveedor", e.target.value)}>
                    <option value="">Elegí el proveedor…</option>
                    {provDe(d.empresa).map((p) => <option key={p._id} value={p._id}>{p.razonSocial}</option>)}
                  </select>
                </div>
                <div className="col-md-3">
                  <input type="number" min="0" step="0.01" className="form-control form-control-sm text-end" placeholder="Importe"
                    value={d.importe} onChange={(e) => cambiar(i, "importe", e.target.value)} />
                </div>
                <div className="col-md-1 text-end">
                  {destinos.length > 1 && (
                    <button className="btn btn-sm btn-outline-danger" onClick={() => setDestinos((ds) => ds.filter((_, j) => j !== i))}><i className="bi bi-trash"></i></button>
                  )}
                </div>
              </div>
            ))}
            <button className="btn btn-sm btn-outline-secondary" onClick={() => setDestinos((ds) => [...ds, { empresa: ds[ds.length - 1]?.empresa || empresaCliente, proveedor: "", importe: "" }])}>
              <i className="bi bi-plus-lg me-1"></i>Otro proveedor
            </button>
            <div className="text-end fs-5 fw-bold mt-2">Total transferido: {pesos(total)}</div>
            {otraEmpresa && (
              <div className="alert alert-warning small py-2 mt-2 mb-0">
                Hay proveedores de otra empresa: esa empresa le queda debiendo ese importe a {nombreEmpresa(empresaCliente)} (se ve en Pago a proveedores).
              </div>
            )}
          </div>
          <div className="modal-footer">
            <button className="btn btn-secondary" onClick={onClose}>Cancelar</button>
            <button className="btn btn-success" onClick={guardar} disabled={guardando}>
              {guardando ? <span className="spinner-border spinner-border-sm me-1"></span> : <i className="bi bi-check-lg me-1"></i>}{esSuperadmin() ? "Registrar" : "Pedir autorización"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default PagoTerceroModal;
