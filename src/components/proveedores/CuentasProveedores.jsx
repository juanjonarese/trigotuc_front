import { conMediosTercero } from "../../utils/pagoTercero";
import React, { useEffect, useState } from "react";
import Swal from "sweetalert2";
import CargarComprobanteModal from "./CargarComprobanteModal";
import PagoProveedorModal from "./PagoProveedorModal";
import {
  obtenerConstantesProveedores, obtenerProveedores, obtenerSaldosProveedores, obtenerCuentaProveedor,
  anularComprobanteProveedor, anularPagoProveedor,
} from "../../services/api";
import { formatearFechaLocal } from "../../utils/dateUtils";
import { nombreEmpresa, colorEmpresa } from "../../utils/empresas";
import { imprimirOrdenPago } from "../../utils/forratuc/imprimirForratuc";
import { exportarTablaExcel } from "../../utils/exportarExcel";
import BotonExcel from "../BotonExcel";

/**
 * Cuentas corrientes → Proveedores (2026-12-14, pedido del usuario). Una cuenta
 * por proveedor y empresa: lo que le DEBEMOS = facturas + notas de débito −
 * notas de crédito − pagos. Desde acá se cargan sus facturas, se le paga (orden
 * de pago OP-) y se anula. Los pagos del período, en "Pago a proveedores".
 */
const pesos = (n) => Number(n || 0).toLocaleString("es-AR", { style: "currency", currency: "ARS" });
const sinTildes = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const fechaUTC = (f) => (f ? new Date(f).toLocaleDateString("es-AR", { timeZone: "UTC" }) : "—");

const BadgeEmpresa = ({ e }) => (
  <span className="badge bg-light text-dark border">
    <i className="bi bi-circle-fill me-1" style={{ color: colorEmpresa(e), fontSize: "0.55rem" }}></i>{nombreEmpresa(e)}
  </span>
);

// `empresa`: la de la página Proveedores de cada empresa (solo su cuenta).
const CuentasProveedores = ({ empresa: empresaFija = "" }) => {
  const [ctes, setCtes] = useState(null);
  const [proveedores, setProveedores] = useState([]);
  const [saldos, setSaldos] = useState([]);
  const [empresa, setEmpresa] = useState("");
  const [buscar, setBuscar] = useState("");
  const [cargando, setCargando] = useState(true);
  const [sel, setSel] = useState(null); // { proveedor, empresa }
  const [cuenta, setCuenta] = useState(null);
  const [modal, setModal] = useState(null); // { tipo: "factura" | "pago", empresa, proveedor }

  const cargar = async () => {
    setCargando(true);
    try {
      const [c, p, s] = await Promise.all([obtenerConstantesProveedores(), obtenerProveedores(), obtenerSaldosProveedores(empresaFija || undefined)]);
      setCtes(c);
      setProveedores(p);
      setSaldos(s);
    } catch (e) {
      Swal.fire("Error", e.message || "No se pudieron leer las cuentas.", "error");
    } finally {
      setCargando(false);
    }
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { cargar(); }, []);

  const abrirCuenta = async (proveedor, emp) => {
    setSel({ proveedor, empresa: emp });
    setCuenta(null);
    try {
      setCuenta(await obtenerCuentaProveedor(proveedor, emp));
    } catch (e) {
      Swal.fire("Error", e.message, "error");
    }
  };
  const refrescar = () => {
    cargar();
    if (sel) abrirCuenta(sel.proveedor, sel.empresa);
  };

  const anular = async (m) => {
    const esPago = m.tipo === "pago";
    const { value: motivo } = await Swal.fire({
      title: `Anular ${esPago ? "la orden de pago" : "el comprobante"} ${m.numero}`,
      text: esPago ? "La deuda vuelve a la cuenta." : "Lo que se le había pagado queda a cuenta.",
      input: "text", inputPlaceholder: "Motivo", showCancelButton: true, confirmButtonText: "Anular", cancelButtonText: "Cancelar",
      confirmButtonColor: "#dc3545", inputValidator: (v) => (!v?.trim() ? "Poné el motivo." : undefined),
    });
    if (!motivo) return;
    try {
      if (esPago) await anularPagoProveedor(m._id, motivo);
      else await anularComprobanteProveedor(m._id, motivo);
      refrescar();
    } catch (e) {
      Swal.fire("Error", e.message, "error");
    }
  };

  const empresas = empresaFija ? [empresaFija] : ctes?.empresas || [];
  const filas = saldos
    .filter((s) => !empresa || s.empresa === empresa)
    .filter((s) => !buscar || sinTildes(`${s.razonSocial} ${s.cuit || ""} ${s.codigo || ""}`).includes(sinTildes(buscar)));
  const total = filas.reduce((a, s) => a + s.saldo, 0);
  const proveedorDe = (id) => proveedores.find((p) => String(p._id) === String(id));

  const exportar = () => exportarTablaExcel({
    filas, nombreHoja: "Proveedores", nombreArchivo: "saldos-proveedores",
    columnas: [
      { header: "Código", valor: (s) => s.codigo ?? "" },
      { header: "Proveedor", valor: (s) => s.razonSocial },
      { header: "CUIT", valor: (s) => s.cuit || "" },
      { header: "Empresa", valor: (s) => nombreEmpresa(s.empresa) },
      { header: "Facturado", valor: (s) => s.debe },
      { header: "Pagado / NC", valor: (s) => s.haber },
      { header: "Le debemos", valor: (s) => s.saldo },
      { header: "Último movimiento", valor: (s) => (s.ultimoMovimiento ? formatearFechaLocal(s.ultimoMovimiento) : "") },
    ],
  });

  if (cargando && !ctes) return <div className="text-center py-5"><span className="spinner-border"></span></div>;

  // ── Detalle de una cuenta ──
  if (sel) {
    return (
      <div>
        <div className="d-flex flex-wrap align-items-center gap-2 mb-3">
          <button className="btn btn-outline-secondary btn-sm" onClick={() => { setSel(null); setCuenta(null); }}><i className="bi bi-arrow-left"></i></button>
          <h1 className="h4 mb-0"><i className="bi bi-shop me-2 text-secondary"></i>{cuenta?.proveedor.razonSocial || "…"}</h1>
          <BadgeEmpresa e={sel.empresa} />
          <div className="ms-auto d-flex gap-2">
            <button className="btn btn-outline-primary btn-sm" onClick={() => setModal({ tipo: "factura", empresa: sel.empresa, proveedor: sel.proveedor })}>
              <i className="bi bi-file-earmark-plus me-1"></i>Cargar factura
            </button>
            <button className="btn btn-success btn-sm" onClick={() => setModal({ tipo: "pago", empresa: sel.empresa, proveedor: sel.proveedor })}>
              <i className="bi bi-wallet2 me-1"></i>Pagar
            </button>
          </div>
        </div>
        {!cuenta ? <div className="text-center py-5"><span className="spinner-border"></span></div> : (
          <>
            <div className="row g-2 mb-3">
              <div className="col-6 col-md-3"><div className="card card-body py-2">
                <div className="small text-muted">Le debemos</div><div className={`fs-5 fw-bold ${cuenta.saldo > 0 ? "text-danger" : ""}`}>{pesos(cuenta.saldo)}</div>
              </div></div>
              <div className="col-6 col-md-3"><div className="card card-body py-2">
                <div className="small text-muted">Comprobantes pendientes</div><div className="fs-5 fw-bold">{cuenta.pendientes.length}</div>
              </div></div>
              {cuenta.saldoAFavor > 0 && <div className="col-6 col-md-3"><div className="card card-body py-2">
                <div className="small text-muted">Anticipos a cuenta</div><div className="fs-5 fw-bold text-success">{pesos(cuenta.saldoAFavor)}</div>
              </div></div>}
              <div className="col-12 col-md small text-muted align-self-center">
                {cuenta.proveedor.cuit && <>CUIT {cuenta.proveedor.cuit} · </>}
                {cuenta.proveedor.plazoPago != null && <>Plazo {cuenta.proveedor.plazoPago} días · </>}
                {cuenta.proveedor.cbu && <>CBU {cuenta.proveedor.cbu} · </>}
                {cuenta.proveedor.alias && <>Alias {cuenta.proveedor.alias}</>}
              </div>
            </div>

            {cuenta.pendientes.length > 0 && (
              <>
                <h6 className="fw-semibold">Pendientes de pago</h6>
                <div className="table-responsive mb-3">
                  <table className="table table-sm align-middle">
                    <thead className="table-light"><tr><th>Comprobante</th><th>Fecha</th><th>Vence</th><th className="text-end">Total</th><th className="text-end">Pagado</th><th className="text-end">Falta</th></tr></thead>
                    <tbody>
                      {cuenta.pendientes.map((p) => {
                        const vencido = p.vencimiento && new Date(p.vencimiento) < new Date();
                        return (
                          <tr key={p._id}>
                            <td className="fw-semibold">{p.letra ? `${p.letra} ` : ""}{p.numero}</td>
                            <td className="small">{fechaUTC(p.fecha)}</td>
                            <td className={`small ${vencido ? "text-danger fw-semibold" : ""}`}>{fechaUTC(p.vencimiento)}{vencido && " (vencida)"}</td>
                            <td className="text-end small">{pesos(p.total)}</td>
                            <td className="text-end small">{p.pagado > 0 ? pesos(p.pagado) : "—"}</td>
                            <td className="text-end fw-semibold">{pesos(p.pendiente)}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </>
            )}

            <h6 className="fw-semibold">Movimientos</h6>
            {cuenta.movimientos.length === 0 ? <div className="alert alert-light border">Sin movimientos.</div> : (
              <div className="table-responsive">
                <table className="table table-sm table-hover align-middle">
                  <thead className="table-light">
                    <tr><th>Fecha</th><th>Concepto</th><th>Número</th><th>Detalle</th><th className="text-end">Debe (factura)</th><th className="text-end">Haber (pago)</th><th className="text-end">Le debemos</th><th></th></tr>
                  </thead>
                  <tbody>
                    {cuenta.movimientos.map((m) => {
                      const d = m.documento;
                      const concepto = m.tipo === "pago" ? "Orden de pago" : (ctes.tiposComprobante.find((t) => t.key === d.tipo)?.etiqueta || "Factura");
                      const detalle = m.tipo === "pago"
                        ? [(d.pagos || []).map((p) => conMediosTercero(ctes.mediosPago).find((x) => x.key === p.medio)?.etiqueta || p.medio).join(" + "),
                          (d.imputaciones || []).length ? `cancela ${d.imputaciones.map((i) => i.numero).join(", ")}` : "a cuenta"].join(" — ")
                        : [d.vencimiento && `vence ${fechaUTC(d.vencimiento)}`, d.observaciones].filter(Boolean).join(" · ");
                      return (
                        <tr key={`${m.tipo}-${m._id}`}>
                          <td className="small">{fechaUTC(m.fecha)}</td>
                          <td className="small">{concepto}</td>
                          <td className="fw-semibold">{d.letra ? `${d.letra} ` : ""}{m.numero}</td>
                          <td className="small text-muted">{detalle}</td>
                          <td className="text-end">{m.debe ? pesos(m.debe) : ""}</td>
                          <td className="text-end">{m.haber ? pesos(m.haber) : ""}</td>
                          <td className="text-end fw-semibold">{pesos(m.saldo)}</td>
                          <td className="text-end text-nowrap">
                            {m.tipo === "pago" && (
                              <button className="btn btn-sm btn-outline-secondary me-1" title="Imprimir la orden de pago"
                                onClick={() => imprimirOrdenPago(d, { medios: conMediosTercero(ctes.mediosPago), proveedor: proveedorDe(d.proveedor) })}>
                                <i className="bi bi-printer"></i>
                              </button>
                            )}
                            <button className="btn btn-sm btn-outline-danger" title="Anular" onClick={() => anular(m)}><i className="bi bi-x-circle"></i></button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
            {cuenta.anulados.length > 0 && (
              <details className="small text-muted mt-2">
                <summary>{cuenta.anulados.length} anulado(s)</summary>
                {cuenta.anulados.map((m) => (
                  <div key={`${m.tipo}-${m._id}`}>{fechaUTC(m.fecha)} · {m.numero} · {pesos(m.debe || m.haber)} · {m.documento.motivoAnulacion}</div>
                ))}
              </details>
            )}
          </>
        )}
        {modal && <Modales modal={modal} ctes={ctes} proveedores={proveedores} cerrar={() => setModal(null)} listo={() => { setModal(null); refrescar(); }} />}
      </div>
    );
  }

  // ── Listado de saldos ──
  return (
    <div>
      <div className="d-flex flex-wrap align-items-center gap-2 mb-3">
        <div className="small text-muted">Lo que le debemos a cada proveedor. Tocá uno para ver sus comprobantes pendientes y los movimientos.</div>
        <div className="ms-auto d-flex flex-wrap gap-2">
          <BotonExcel onClick={exportar} disabled={filas.length === 0} titulo="Descargar los saldos" />
          {empresas.map((e) => (
            <React.Fragment key={e}>
              <button className="btn btn-outline-primary btn-sm" onClick={() => setModal({ tipo: "factura", empresa: e, proveedor: "" })}>
                <i className="bi bi-file-earmark-plus me-1"></i>Cargar factura{empresas.length > 1 ? ` · ${nombreEmpresa(e)}` : ""}
              </button>
              <button className="btn btn-success btn-sm" onClick={() => setModal({ tipo: "pago", empresa: e, proveedor: "" })}>
                <i className="bi bi-wallet2 me-1"></i>Pagar{empresas.length > 1 ? ` · ${nombreEmpresa(e)}` : ""}
              </button>
            </React.Fragment>
          ))}
        </div>
      </div>
      <div className="d-flex flex-wrap gap-2 align-items-center mb-2">
        {empresas.length > 1 && (
          <select className="form-select" style={{ maxWidth: 200 }} value={empresa} onChange={(e) => setEmpresa(e.target.value)}>
            <option value="">Todas las empresas</option>
            {empresas.map((e) => <option key={e} value={e}>{nombreEmpresa(e)}</option>)}
          </select>
        )}
        <input className="form-control" style={{ maxWidth: 320 }} placeholder="Buscar proveedor..." value={buscar} onChange={(e) => setBuscar(e.target.value)} />
        <div className="ms-auto small">Le debemos en total: <strong className={total > 0 ? "text-danger" : ""}>{pesos(total)}</strong></div>
      </div>
      {filas.length === 0 ? (
        <div className="alert alert-light border">
          {saldos.length ? "Ninguna cuenta coincide." : "Todavía no hay facturas de proveedores cargadas. Dalos de alta en Altas → Proveedores y cargá sus facturas con \"Cargar factura\"."}
        </div>
      ) : (
        <div className="table-responsive">
          <table className="table table-sm table-hover align-middle">
            <thead className="table-light">
              <tr><th>Cód.</th><th>Proveedor</th><th>Empresa</th><th className="text-end">Facturado</th><th className="text-end">Pagado / NC</th><th className="text-end">Le debemos</th><th>Último mov.</th></tr>
            </thead>
            <tbody>
              {filas.map((s) => (
                <tr key={`${s.proveedor}-${s.empresa}`} style={{ cursor: "pointer" }} onClick={() => abrirCuenta(s.proveedor, s.empresa)}>
                  <td>{s.codigo}</td>
                  <td className="fw-semibold">{s.razonSocial}{s.cuit && <div className="small text-muted fw-normal">{s.cuit}</div>}</td>
                  <td><BadgeEmpresa e={s.empresa} /></td>
                  <td className="text-end">{pesos(s.debe)}</td>
                  <td className="text-end">{pesos(s.haber)}</td>
                  <td className={`text-end fw-bold ${s.saldo > 0 ? "text-danger" : ""}`}>{pesos(s.saldo)}</td>
                  <td className="small">{s.ultimoMovimiento ? formatearFechaLocal(s.ultimoMovimiento) : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {modal && <Modales modal={modal} ctes={ctes} proveedores={proveedores} cerrar={() => setModal(null)} listo={() => { setModal(null); refrescar(); }} />}
    </div>
  );
};

const Modales = ({ modal, ctes, proveedores, cerrar, listo }) =>
  modal.tipo === "factura" ? (
    <CargarComprobanteModal empresa={modal.empresa} proveedores={proveedores} proveedorInicial={modal.proveedor}
      tipos={ctes.tiposComprobante} letras={ctes.letras} onClose={cerrar} onGuardado={listo} />
  ) : (
    <PagoProveedorModal empresa={modal.empresa} proveedores={proveedores} proveedorInicial={modal.proveedor}
      mediosPago={ctes.mediosPago} onClose={cerrar} onRegistrado={listo} />
  );

export default CuentasProveedores;
