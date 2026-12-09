import React, { useState, useEffect, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import Swal from "sweetalert2";
import Layout from "../../components/Layout";
import RegistrarPagoModal from "../../components/forratuc/RegistrarPagoModal";
import { formatearFechaLocal } from "../../utils/dateUtils";
import { escapeHtml } from "../../utils/escapeHtml";
import { clienteDeEmpresa } from "../../utils/empresas";
import { imprimirPresupuestoForratuc, imprimirReciboForratuc } from "../../utils/forratuc/imprimirForratuc";
import { imprimirResumenCuenta, movimientosDelPeriodo } from "../../utils/forratuc/imprimirCuentaForratuc";
import { exportarTablaExcel } from "../../utils/exportarExcel";
import {
  obtenerClientes,
  obtenerConstantesPresupuesto,
  obtenerCuentasCorrientesForratuc,
  obtenerCuentaClienteForratuc,
  anularCobroForratuc,
  anularComprobanteForratuc,
} from "../../services/api";

/**
 * Cuentas corrientes de Forratuc (2026-10-21).
 *
 * DEBE = presupuestos emitidos en cuenta corriente; HABER = cobros (REC-0001).
 * El saldo lo calcula el back; acá no se suma nada por cuenta propia. Los cobros
 * van a cuenta del saldo (no se imputan a un presupuesto) y se pagan con los
 * mismos medios que el contado. Cada cobro imprime su recibo por duplicado.
 */

// Qué es cada renglón de la cuenta (09/12: también el saldo inicial al 30/11).
const etiquetaMovimiento = (m) =>
  m.tipo === "presupuesto" ? "Presupuesto"
  : m.tipo === "comprobante" ? "Remito"
  : m.documento?.origen === "saldo_inicial" ? "Saldo a favor" : "Recibo";

const pesos = (n) =>
  new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS" }).format(Number(n || 0));

const ForratucCuentasCorrientesPage = () => {
  const navigate = useNavigate();

  const [saldos, setSaldos] = useState([]);
  const [loading, setLoading] = useState(true);
  const [clientes, setClientes] = useState([]);
  const [constantes, setConstantes] = useState(null);
  const [filtro, setFiltro] = useState("");

  // Detalle de un cliente
  const [clienteSel, setClienteSel] = useState(null);
  const [cuenta, setCuenta] = useState(null);
  const [loadingCuenta, setLoadingCuenta] = useState(false);
  const [verAnulados, setVerAnulados] = useState(false);
  // Resumen de cuenta (2026-12-04): período opcional de los movimientos.
  const [desde, setDesde] = useState("");
  const [hasta, setHasta] = useState("");

  // Modal de cobro: null = cerrado; si no, el cliente con el que abre ("" = a elegir).
  const [cobroPara, setCobroPara] = useState(null);

  // Los del cobro (2026-11-06: + transferencia, cheque y e-cheq); también nombran los de los presupuestos.
  const mediosPago = constantes?.mediosCobro || constantes?.mediosPago || [];

  const cargarSaldos = async () => {
    try {
      setSaldos(await obtenerCuentasCorrientesForratuc());
    } catch (err) {
      Swal.fire("Error", err.message || "No se pudieron cargar las cuentas.", "error");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    cargarSaldos();
    obtenerConstantesPresupuesto().then(setConstantes).catch(() => {});
    obtenerClientes()
      .then((cls) =>
        setClientes((Array.isArray(cls) ? cls : cls?.clientes || []).filter((c) => clienteDeEmpresa(c, "forratuc")).sort((a, b) =>
          String(a.razonSocial || "").localeCompare(String(b.razonSocial || ""))))
      )
      .catch(() => {});
  }, []);

  const cargarCuenta = async (clienteId) => {
    setLoadingCuenta(true);
    try {
      setCuenta(await obtenerCuentaClienteForratuc(clienteId));
    } catch (err) {
      Swal.fire("Error", err.message || "No se pudo cargar la cuenta.", "error");
    } finally {
      setLoadingCuenta(false);
    }
  };
  useEffect(() => {
    if (clienteSel) cargarCuenta(clienteSel);
    else setCuenta(null);
    setVerAnulados(false);
  }, [clienteSel]);

  const pagoRegistrado = () => {
    setCobroPara(null);
    cargarSaldos();
    if (clienteSel) cargarCuenta(clienteSel);
  };

  const anularCobro = async (rec) => {
    const esRemito = rec.tipo === "comprobante";
    const { value: motivo, isConfirmed } = await Swal.fire({
      title: `¿Anular ${esRemito ? "el remito" : "el recibo"} ${escapeHtml(rec.numero)}?`,
      html: esRemito ? `Sale de la cuenta: el saldo baja ${pesos(rec.debe)}.` : `El saldo del cliente vuelve a subir ${pesos(rec.haber)}.`,
      input: "text",
      inputPlaceholder: "Por qué se anula (ej. cheque rechazado)",
      inputValidator: (v) => (!v?.trim() ? "Escribí el motivo." : undefined),
      showCancelButton: true,
      confirmButtonText: "Sí, anular",
      confirmButtonColor: "#dc3545",
      cancelButtonText: "Cancelar",
    });
    if (!isConfirmed) return;
    try {
      await (esRemito ? anularComprobanteForratuc : anularCobroForratuc)(rec._id, motivo.trim());
      cargarSaldos();
      cargarCuenta(clienteSel);
    } catch (err) {
      Swal.fire("Error", err.message || "No se pudo anular.", "error");
    }
  };

  const imprimirMovimiento = (m) => {
    if (m.tipo === "presupuesto") imprimirPresupuestoForratuc(m.documento, { medios: mediosPago });
    else imprimirReciboForratuc(m.documento, { medios: mediosPago, cliente: cuenta?.cliente });
  };

  // Lo pendiente de cada presupuesto (2026-11-06), para marcarlo en su renglón.
  const estadoComprobante = new Map((cuenta?.comprobantes || []).map((c) => [String(c._id), c]));

  const detalleMovimiento = (m) => {
    // Saldo inicial al 30/11 (09/12): remito o saldo a favor del sistema anterior.
    if (m.tipo === "comprobante" || m.documento.origen === "saldo_inicial") {
      const e = estadoComprobante.get(String(m._id));
      return (
        <>
          <span className="text-muted">{m.documento.observaciones}</span>
          {e && (e.pendiente <= 0
            ? <span className="badge bg-success-subtle text-success-emphasis border ms-2">pagado</span>
            : e.pagado > 0
            ? <span className="badge bg-warning text-dark ms-2">debe {pesos(e.pendiente)}</span>
            : null)}
        </>
      );
    }
    if (m.tipo === "presupuesto") {
      const e = estadoComprobante.get(String(m._id));
      return (
        <>
          {(m.documento.lineas || []).map((l) => l.descripcion).join(" · ")}
          {e && (e.pendiente <= 0
            ? <span className="badge bg-success-subtle text-success-emphasis border ms-2">pagado</span>
            : e.pagado > 0
            ? <span className="badge bg-warning text-dark ms-2">debe {pesos(e.pendiente)}</span>
            : null)}
        </>
      );
    }
    const medios = (m.documento.pagos || []).map((p) => mediosPago.find((x) => x.key === p.medio)?.etiqueta || p.medio).join(" + ");
    const imp = m.documento.imputaciones || [];
    return (
      <>
        {medios}
        {imp.length > 0 && <div className="text-muted">Cancela {imp.map((i) => `${i.numero} (${pesos(i.importe)})`).join(", ")}</div>}
      </>
    );
  };

  // Texto del detalle para el papel y el Excel (sin las etiquetas de pantalla).
  const detalleTexto = (m) => {
    if (m.tipo === "comprobante" || m.documento.origen === "saldo_inicial") return m.documento.observaciones || "";
    if (m.tipo === "presupuesto") return (m.documento.lineas || []).map((l) => l.descripcion).join(" · ");
    const medios = (m.documento.pagos || []).map((p) => mediosPago.find((x) => x.key === p.medio)?.etiqueta || p.medio).join(" + ");
    const imp = (m.documento.imputaciones || []).map((i) => i.numero).join(", ");
    return imp ? `${medios} — cancela ${imp}` : medios;
  };

  const resumen = (modo) => imprimirResumenCuenta(cuenta, { modo, desde, hasta, detalle: detalleTexto });

  const excelResumen = (modo) => {
    const nombre = String(cuenta.cliente.razonSocial || "cliente").replace(/[^w]+/g, "_").slice(0, 30);
    if (modo === "pendientes") {
      return exportarTablaExcel({
        filas: cuenta.pendientes || [],
        nombreHoja: "Pendientes",
        nombreArchivo: `pendientes_${nombre}`,
        columnas: [
          { header: "Fecha", valor: (p) => formatearFechaLocal(p.fecha) },
          { header: "Comprobante", valor: (p) => p.numero },
          { header: "Vence", valor: (p) => (p.vencimiento ? formatearFechaLocal(p.vencimiento) : "") },
          { header: "Días de atraso", valor: (p) => (p.diasAtraso > 0 ? p.diasAtraso : 0) },
          { header: "Importe", valor: (p) => p.total },
          { header: "Pagado", valor: (p) => p.pagado },
          { header: "Pendiente", valor: (p) => p.pendiente },
        ],
      }) || Swal.fire("Sin pendientes", "El cliente no tiene comprobantes pendientes.", "info");
    }
    const { movimientos } = movimientosDelPeriodo(cuenta, { desde, hasta });
    return exportarTablaExcel({
      filas: movimientos,
      nombreHoja: "Movimientos",
      nombreArchivo: `cuenta_${nombre}`,
      columnas: [
        { header: "Fecha", valor: (m) => formatearFechaLocal(m.fecha) },
        { header: "Comprobante", valor: (m) => `${etiquetaMovimiento(m)} ${m.numero}` },
        { header: "Detalle", valor: detalleTexto },
        { header: "Debe", valor: (m) => m.debe || 0 },
        { header: "Haber", valor: (m) => m.haber || 0 },
        { header: "Saldo", valor: (m) => m.saldo },
      ],
    }) || Swal.fire("Sin movimientos", "No hay movimientos en ese período.", "info");
  };

  const saldosFiltrados = useMemo(() => {
    const q = filtro.trim().toLowerCase();
    return q
      ? saldos.filter((s) => `${s.razonSocial} ${s.cuit || ""} ${s.telefono || ""}`.toLowerCase().includes(q))
      : saldos;
  }, [saldos, filtro]);
  const totalACobrar = saldos.reduce((a, s) => a + (s.saldo > 0 ? s.saldo : 0), 0);

  return (
    <Layout>
      <div className="container-fluid">
        <div className="d-flex flex-wrap align-items-center gap-2 mb-4">
          <button className="btn btn-outline-secondary btn-sm"
            onClick={() => (clienteSel ? setClienteSel(null) : navigate("/forratuc"))}>
            <i className="bi bi-arrow-left"></i>
          </button>
          <h1 className="h3 mb-0">
            <i className="bi bi-journal-text me-2 text-secondary"></i>
            {clienteSel && cuenta ? cuenta.cliente.razonSocial : "Cuentas corrientes"}
          </h1>
          <button className="btn btn-success btn-sm ms-auto" onClick={() => setCobroPara(clienteSel || "")}>
            <i className="bi bi-cash-coin me-1"></i>Registrar pago
          </button>
        </div>

        {/* ══════════ LISTA DE SALDOS ══════════ */}
        {!clienteSel && (
          <div className="card border-0 shadow-sm">
            <div className="card-body">
              <div className="d-flex flex-wrap align-items-end gap-2 mb-3">
                <input className="form-control form-control-sm" style={{ maxWidth: 320 }}
                  placeholder="Buscar cliente, CUIT o teléfono" value={filtro} onChange={(e) => setFiltro(e.target.value)} />
                <div className="ms-auto text-end">
                  <div className="small text-muted">Total a cobrar</div>
                  <div className="fs-5 fw-bold">{pesos(totalACobrar)}</div>
                </div>
              </div>

              {loading ? (
                <div className="text-center p-4"><div className="spinner-border text-primary" role="status"></div></div>
              ) : saldosFiltrados.length === 0 ? (
                <div className="text-muted text-center py-4">
                  {saldos.length === 0
                    ? "Todavía no hay presupuestos en cuenta corriente ni pagos."
                    : "Ningún cliente coincide con la búsqueda."}
                </div>
              ) : (
                <div className="table-responsive">
                  <table className="table table-sm table-hover align-middle mb-0">
                    <thead className="table-light">
                      <tr>
                        <th>Cliente</th>
                        <th className="text-end">Compras</th>
                        <th className="text-end">Pagos</th>
                        <th className="text-end">Saldo</th>
                        <th>Último movimiento</th>
                      </tr>
                    </thead>
                    <tbody>
                      {saldosFiltrados.map((s) => (
                        <tr key={s.cliente} role="button" onClick={() => setClienteSel(s.cliente)}>
                          <td className="fw-semibold">
                            {s.razonSocial}
                            {s.cuit && <span className="text-muted small ms-2">{s.cuit}</span>}
                          </td>
                          <td className="text-end">{pesos(s.debe)}</td>
                          <td className="text-end">{pesos(s.haber)}</td>
                          <td className={`text-end fw-bold ${s.saldo > 0 ? "text-danger" : s.saldo < 0 ? "text-success" : ""}`}>
                            {pesos(s.saldo)}
                            {s.saldo < 0 && <div className="small fw-normal">a favor</div>}
                            {s.tope != null && <div className="small fw-normal text-muted">tope {pesos(s.tope)}</div>}
                          </td>
                          <td className="small text-muted">{s.ultimoMovimiento ? formatearFechaLocal(s.ultimoMovimiento) : "—"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}

        {/* ══════════ CUENTA DE UN CLIENTE ══════════ */}
        {clienteSel && (loadingCuenta && !cuenta ? (
          <div className="text-center p-4"><div className="spinner-border text-primary" role="status"></div></div>
        ) : cuenta && (
          <div className="card border-0 shadow-sm">
            <div className="card-body">
              <div className="d-flex flex-wrap justify-content-between align-items-end gap-2 mb-3">
                <div className="small text-muted">
                  {[cuenta.cliente.cuit && `CUIT ${cuenta.cliente.cuit}`, cuenta.cliente.telefono, cuenta.cliente.direccion]
                    .filter(Boolean).join(" · ")}
                </div>
                <div className="text-end">
                  <div className="small text-muted">Saldo</div>
                  <div className={`fs-4 fw-bold ${cuenta.saldo > 0 ? "text-danger" : cuenta.saldo < 0 ? "text-success" : ""}`}>
                    {pesos(cuenta.saldo)}
                  </div>
                  {cuenta.saldo < 0 && <div className="small text-success">a favor del cliente</div>}
                  {/* Tope de cuenta corriente (2026-11-12): se carga en el cliente (Altas → Clientes). */}
                  <div className="small text-muted">
                    {cuenta.tope == null ? "Sin tope de cuenta corriente" : <>Tope {pesos(cuenta.tope)} · le quedan {pesos(Math.max(0, cuenta.disponible))}</>}
                  </div>
                </div>
              </div>

              {/* Resumen de cuenta (2026-12-04): con los movimientos (del período, si
                  se elige) o solo con los comprobantes pendientes; papel o Excel. */}
              <div className="d-flex flex-wrap align-items-end gap-2 mb-3 p-2 bg-light rounded">
                <div>
                  <label className="form-label small mb-1">Desde</label>
                  <input type="date" className="form-control form-control-sm" value={desde} onChange={(e) => setDesde(e.target.value)} />
                </div>
                <div>
                  <label className="form-label small mb-1">Hasta</label>
                  <input type="date" className="form-control form-control-sm" value={hasta} onChange={(e) => setHasta(e.target.value)} />
                </div>
                <div className="small text-muted align-self-center">Período del resumen con movimientos (vacío = todo)</div>
                <div className="ms-auto d-flex flex-wrap gap-2">
                  <div className="btn-group btn-group-sm">
                    <button className="btn btn-outline-dark" onClick={() => resumen("movimientos")}>
                      <i className="bi bi-printer me-1"></i>Resumen con movimientos
                    </button>
                    <button className="btn btn-outline-success" title="Excel" onClick={() => excelResumen("movimientos")}>
                      <i className="bi bi-file-earmark-excel"></i>
                    </button>
                  </div>
                  <div className="btn-group btn-group-sm">
                    <button className="btn btn-outline-dark" onClick={() => resumen("pendientes")}>
                      <i className="bi bi-printer me-1"></i>Comprobantes pendientes
                    </button>
                    <button className="btn btn-outline-success" title="Excel" onClick={() => excelResumen("pendientes")}>
                      <i className="bi bi-file-earmark-excel"></i>
                    </button>
                  </div>
                </div>
              </div>

              {cuenta.pendientes?.length > 0 && (
                <div className="mb-3">
                  <div className="fw-semibold small text-uppercase text-secondary mb-1">
                    Comprobantes pendientes
                    {cuenta.plazoPago != null
                      ? <span className="text-muted text-lowercase fw-normal ms-2">(plazo de pago {cuenta.plazoPago} días)</span>
                      : <span className="text-muted text-lowercase fw-normal ms-2">(sin plazo de pago cargado: no se controla la mora)</span>}
                  </div>
                  <div className="d-flex flex-wrap gap-2">
                    {cuenta.pendientes.map((p) => (
                      <span key={p._id} className={`badge border ${p.diasAtraso > 7 ? "bg-danger" : p.diasAtraso > 0 ? "bg-warning text-dark" : "bg-light text-dark"}`}>
                        {p.numero} · {pesos(p.pendiente)}
                        {p.vencimiento && <> · {p.diasAtraso > 0 ? `vencido hace ${p.diasAtraso} días` : `vence ${formatearFechaLocal(p.vencimiento)}`}</>}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {cuenta.movimientos.length === 0 ? (
                <div className="text-muted text-center py-4">Sin movimientos.</div>
              ) : (
                <div className="table-responsive">
                  <table className="table table-sm align-middle mb-0">
                    <thead className="table-light">
                      <tr>
                        <th>Fecha</th>
                        <th>Comprobante</th>
                        <th>Detalle</th>
                        <th className="text-end">Debe</th>
                        <th className="text-end">Haber</th>
                        <th className="text-end">Saldo</th>
                        <th></th>
                      </tr>
                    </thead>
                    <tbody>
                      {cuenta.movimientos.map((m) => (
                        <tr key={m._id}>
                          <td className="text-nowrap">{formatearFechaLocal(m.fecha)}</td>
                          <td className="text-nowrap fw-semibold">
                            <span className={`badge me-1 ${m.tipo === "cobro" ? "bg-success" : "bg-secondary"}`}>
                              {etiquetaMovimiento(m)}
                            </span>
                            {m.numero}
                          </td>
                          <td className="small" style={{ maxWidth: 360 }}>{detalleMovimiento(m)}</td>
                          <td className="text-end">{m.debe ? pesos(m.debe) : ""}</td>
                          <td className="text-end">{m.haber ? pesos(m.haber) : ""}</td>
                          <td className="text-end fw-semibold">{pesos(m.saldo)}</td>
                          <td className="text-end text-nowrap">
                            {m.tipo !== "comprobante" && m.documento.origen !== "saldo_inicial" && (
                              <button className="btn btn-sm btn-outline-secondary me-1" title="Imprimir" onClick={() => imprimirMovimiento(m)}>
                                <i className="bi bi-printer"></i>
                              </button>
                            )}
                            {m.tipo !== "presupuesto" && (
                              <button className="btn btn-sm btn-outline-danger" title="Anular" onClick={() => anularCobro(m)}>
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

              {cuenta.anulados.length > 0 && (
                <div className="mt-3">
                  <button className="btn btn-link btn-sm p-0 text-muted" onClick={() => setVerAnulados((v) => !v)}>
                    <i className={`bi bi-chevron-${verAnulados ? "up" : "down"} me-1`}></i>
                    {cuenta.anulados.length} anulado{cuenta.anulados.length === 1 ? "" : "s"} (no suman)
                  </button>
                  {verAnulados && (
                    <ul className="list-unstyled small text-muted mt-2 mb-0">
                      {cuenta.anulados.map((m) => (
                        <li key={m._id} className="mb-1">
                          <span className="text-decoration-line-through">
                            {formatearFechaLocal(m.fecha)} · {m.numero} · {pesos(m.debe || m.haber)}
                          </span>
                          {m.documento.motivoAnulacion && <span className="ms-2">— {m.documento.motivoAnulacion}</span>}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>
          </div>
        ))}

        {/* ══════════ MODAL: REGISTRAR PAGO ══════════ */}
        {cobroPara != null && (
          <RegistrarPagoModal clientes={clientes} mediosPago={mediosPago} clienteInicial={cobroPara}
            onClose={() => setCobroPara(null)} onRegistrado={pagoRegistrado} />
        )}
      </div>
    </Layout>
  );
};

export default ForratucCuentasCorrientesPage;
