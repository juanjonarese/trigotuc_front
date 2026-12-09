import React, { useState, useEffect, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import Swal from "sweetalert2";
import Layout from "../components/Layout";
import RegistrarPagoModal from "../components/forratuc/RegistrarPagoModal";
import { formatearFechaLocal } from "../utils/dateUtils";
import { escapeHtml } from "../utils/escapeHtml";
import { clienteDeEmpresa } from "../utils/empresas";
import { imprimirReciboAvicola, imprimirRemitoAvicola } from "../utils/imprimirCtaCteAvicola";
import {
  obtenerClientes,
  obtenerConstantesCtaCteAvicola,
  obtenerCuentasCorrientesAvicola,
  obtenerCuentaClienteAvicola,
  registrarCobroAvicola,
  anularCobroAvicola,
  anularComprobanteAvicola,
  ponerPreciosComprobanteAvicola,
} from "../services/api";

/**
 * Cuentas corrientes de clientes de la AVÍCOLA (2026-12-03, pedido del usuario).
 *
 * DEBE = remitos pendientes que vinieron del sistema anterior (saldos al
 * 30/11/2026); HABER = cobros RCA-0001 (y el saldo a favor que traía el
 * cliente). Desde el 08/12 entran también las ÓRDENES DE CARGA del frigorífico
 * al completarse, valorizadas con la lista avícola del cliente; un renglón sin
 * precio se completa acá ("Poner precios"), y no se anulan acá (se revierte la
 * carga). Cada remito se imprime valorizado; cada cobro, su recibo.
 * Mismo diseño y mismo modal de pago que la de Forratuc. El saldo lo
 * calcula el back. ⚠️ En desarrollo: solo superadmin.
 */

const pesos = (n) =>
  new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS" }).format(Number(n || 0));

const pedirMotivo = async (titulo, html) => {
  const { value, isConfirmed } = await Swal.fire({
    title: titulo, html, input: "text",
    inputPlaceholder: "Por qué se anula",
    inputValidator: (v) => (!v?.trim() ? "Escribí el motivo." : undefined),
    showCancelButton: true, confirmButtonText: "Sí, anular", confirmButtonColor: "#dc3545", cancelButtonText: "Cancelar",
  });
  return isConfirmed ? value.trim() : null;
};

const AvicolaCuentasCorrientesPage = () => {
  const navigate = useNavigate();

  const [saldos, setSaldos] = useState([]);
  const [loading, setLoading] = useState(true);
  const [clientes, setClientes] = useState([]);
  const [mediosPago, setMediosPago] = useState([]);
  const [filtro, setFiltro] = useState("");

  const [clienteSel, setClienteSel] = useState(null);
  const [cuenta, setCuenta] = useState(null);
  const [loadingCuenta, setLoadingCuenta] = useState(false);
  const [verAnulados, setVerAnulados] = useState(false);
  const [cobroPara, setCobroPara] = useState(null);

  const cargarSaldos = async () => {
    try {
      setSaldos(await obtenerCuentasCorrientesAvicola());
    } catch (err) {
      Swal.fire("Error", err.message || "No se pudieron cargar las cuentas.", "error");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    cargarSaldos();
    obtenerConstantesCtaCteAvicola().then((c) => setMediosPago(c.mediosCobro || [])).catch(() => {});
    obtenerClientes()
      .then((cls) =>
        setClientes((Array.isArray(cls) ? cls : cls?.clientes || []).filter((c) => clienteDeEmpresa(c, "avicola") && !c.sinCuentaCorriente).sort((a, b) =>
          String(a.razonSocial || "").localeCompare(String(b.razonSocial || ""))))
      )
      .catch(() => {});
  }, []);

  const cargarCuenta = async (clienteId) => {
    setLoadingCuenta(true);
    try {
      setCuenta(await obtenerCuentaClienteAvicola(clienteId));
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

  const refrescar = () => {
    cargarSaldos();
    if (clienteSel) cargarCuenta(clienteSel);
  };

  const anular = async (m) => {
    const esCobro = m.tipo === "cobro";
    const motivo = await pedirMotivo(
      `¿Anular ${esCobro ? "el recibo" : "el remito"} ${escapeHtml(m.numero)}?`,
      esCobro ? `El saldo del cliente vuelve a subir ${pesos(m.haber)}.` : `Sale de la cuenta: el saldo baja ${pesos(m.debe)}.`
    );
    if (!motivo) return;
    try {
      await (esCobro ? anularCobroAvicola : anularComprobanteAvicola)(m._id, motivo);
      refrescar();
    } catch (err) {
      Swal.fire("Error", err.message || "No se pudo anular.", "error");
    }
  };

  // Precios a mano de una orden de carga (los que entraron sin precio, o para corregir).
  const ponerPrecios = async (m) => {
    const lineas = (m.documento.lineas || []).filter((l) => l.clave);
    const vistas = new Set();
    const unicas = lineas.filter((l) => (vistas.has(l.clave) ? false : vistas.add(l.clave)));
    const { isConfirmed, value } = await Swal.fire({
      title: `Precios de la ${escapeHtml(m.numero)}`,
      html: `<div class="text-start small mb-2">Precio por ${"cajón (entero) o caja (trozado)"}. Vacío = no se toca.</div>` +
        unicas.map((l, i) => `<div class="d-flex align-items-center gap-2 mb-2 text-start">
          <label class="flex-grow-1 small" for="pp-${i}">${escapeHtml(l.descripcion)}${l.precioUnitario == null ? ` <span class="badge bg-warning text-dark">sin precio</span>` : ""}</label>
          <input id="pp-${i}" type="number" min="0" step="0.01" class="form-control form-control-sm" style="width:140px" value="${l.precioUnitario ?? ""}"></div>`).join(""),
      showCancelButton: true, confirmButtonText: "Guardar precios", cancelButtonText: "Cancelar",
      preConfirm: () => {
        const precios = unicas.map((l, i) => ({ clave: l.clave, precioUnitario: document.getElementById(`pp-${i}`).value }))
          .filter((p) => p.precioUnitario !== "");
        if (!precios.length) { Swal.showValidationMessage("Poné al menos un precio."); return false; }
        return precios;
      },
    });
    if (!isConfirmed) return;
    try {
      await ponerPreciosComprobanteAvicola(m._id, value);
      refrescar();
    } catch (err) {
      Swal.fire("Error", err.message || "No se pudieron guardar los precios.", "error");
    }
  };

  const estadoComprobante = new Map((cuenta?.comprobantes || []).map((c) => [String(c._id), c]));

  const detalleMovimiento = (m) => {
    const d = m.documento;
    if (m.tipo === "comprobante") {
      const e = estadoComprobante.get(String(m._id));
      return (
        <>
          {(d.lineas || []).map((l) => (l.clave
            ? `${l.cantidad} ${l.unidad || ""} ${l.descripcion}${l.precioUnitario == null ? " (sin precio)" : ` × ${pesos(l.precioUnitario)}`}`
            : l.descripcion || `${l.producto} × ${l.cantidad}`)).join(" · ")}
          {d.sinPrecio && <span className="badge bg-warning text-dark ms-2">falta precio</span>}
          {d.listaPrecioNombre && <div className="text-muted">Lista: {d.listaPrecioNombre}</div>}
          {d.totalOriginal && d.totalOriginal !== d.total && (
            <div className="text-muted">Remito de {pesos(d.totalOriginal)}; al 30/11 debía {pesos(d.total)}</div>
          )}
          {e && (e.pendiente <= 0
            ? <span className="badge bg-success-subtle text-success-emphasis border ms-2">pagado</span>
            : e.pagado > 0
            ? <span className="badge bg-warning text-dark ms-2">debe {pesos(e.pendiente)}</span>
            : null)}
        </>
      );
    }
    if (d.origen === "saldo_inicial") return <span className="text-muted">{d.observaciones}</span>;
    const medios = (d.pagos || []).map((p) => mediosPago.find((x) => x.key === p.medio)?.etiqueta || p.medio).join(" + ");
    const imp = d.imputaciones || [];
    return (
      <>
        {medios}
        {imp.length > 0 && <div className="text-muted">Cancela {imp.map((i) => `${i.numero} (${pesos(i.importe)})`).join(", ")}</div>}
      </>
    );
  };

  const saldosFiltrados = useMemo(() => {
    const q = filtro.trim().toLowerCase();
    return q
      ? saldos.filter((s) => `${s.razonSocial} ${s.codigo || ""} ${s.cuit || ""} ${s.telefono || ""}`.toLowerCase().includes(q))
      : saldos;
  }, [saldos, filtro]);
  const totalACobrar = saldos.reduce((a, s) => a + (s.saldo > 0 ? s.saldo : 0), 0);

  return (
    <Layout>
      <div className="container-fluid">
        <div className="d-flex flex-wrap align-items-center gap-2 mb-4">
          <button className="btn btn-outline-secondary btn-sm"
            onClick={() => (clienteSel ? setClienteSel(null) : navigate("/dashboard"))}>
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

        {!clienteSel && (
          <div className="card border-0 shadow-sm">
            <div className="card-body">
              <div className="d-flex flex-wrap align-items-end gap-2 mb-3">
                <input className="form-control form-control-sm" style={{ maxWidth: 320 }}
                  placeholder="Buscar cliente, código, CUIT o teléfono" value={filtro} onChange={(e) => setFiltro(e.target.value)} />
                <div className="ms-auto text-end">
                  <div className="small text-muted">Total a cobrar</div>
                  <div className="fs-5 fw-bold">{pesos(totalACobrar)}</div>
                </div>
              </div>

              {loading ? (
                <div className="text-center p-4"><div className="spinner-border text-primary" role="status"></div></div>
              ) : saldosFiltrados.length === 0 ? (
                <div className="text-muted text-center py-4">
                  {saldos.length === 0 ? "Todavía no hay saldos cargados." : "Ningún cliente coincide con la búsqueda."}
                </div>
              ) : (
                <div className="table-responsive">
                  <table className="table table-sm table-hover align-middle mb-0">
                    <thead className="table-light">
                      <tr>
                        <th>Cliente</th>
                        <th className="text-end">Saldo</th>
                        <th>Último movimiento</th>
                      </tr>
                    </thead>
                    <tbody>
                      {saldosFiltrados.map((s) => (
                        <tr key={s.cliente} role="button" onClick={() => setClienteSel(s.cliente)}>
                          <td className="fw-semibold">
                            {s.razonSocial}
                            {s.codigo && <span className="text-muted small ms-2">#{s.codigo}</span>}
                            {s.cuit && <span className="text-muted small ms-2">{s.cuit}</span>}
                          </td>
                          <td className={`text-end fw-bold ${s.saldo > 0 ? "text-danger" : s.saldo < 0 ? "text-success" : ""}`}>
                            {pesos(s.saldo)}
                            {s.saldo < 0 && <div className="small fw-normal">a favor</div>}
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

        {clienteSel && (loadingCuenta && !cuenta ? (
          <div className="text-center p-4"><div className="spinner-border text-primary" role="status"></div></div>
        ) : cuenta && (
          <div className="card border-0 shadow-sm">
            <div className="card-body">
              <div className="d-flex flex-wrap justify-content-between align-items-end gap-2 mb-3">
                <div className="small text-muted">
                  {[cuenta.cliente.codigo && `Código ${cuenta.cliente.codigo}`, cuenta.cliente.cuit && `CUIT ${cuenta.cliente.cuit}`,
                    cuenta.cliente.telefono, cuenta.cliente.direccion].filter(Boolean).join(" · ")}
                </div>
                <div className="text-end">
                  <div className="small text-muted">Saldo</div>
                  <div className={`fs-4 fw-bold ${cuenta.saldo > 0 ? "text-danger" : cuenta.saldo < 0 ? "text-success" : ""}`}>
                    {pesos(cuenta.saldo)}
                  </div>
                  {cuenta.saldo < 0 && <div className="small text-success">a favor del cliente</div>}
                </div>
              </div>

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
                            <span className={`badge me-1 ${m.tipo === "comprobante" ? "bg-secondary" : "bg-success"}`}>
                              {m.tipo === "comprobante"
                                ? (m.documento.origen === "orden_carga" ? "Orden de carga" : "Remito")
                                : m.documento.origen === "saldo_inicial" ? "Saldo a favor" : "Recibo"}
                            </span>
                            {m.numero}
                          </td>
                          <td className="small" style={{ maxWidth: 420 }}>{detalleMovimiento(m)}</td>
                          <td className="text-end">{m.debe ? pesos(m.debe) : ""}</td>
                          <td className="text-end">{m.haber ? pesos(m.haber) : ""}</td>
                          <td className="text-end fw-semibold">{pesos(m.saldo)}</td>
                          <td className="text-end text-nowrap">
                            {m.tipo === "cobro" && m.documento.origen !== "saldo_inicial" && (
                              <button className="btn btn-sm btn-outline-secondary me-1" title="Imprimir recibo"
                                onClick={() => imprimirReciboAvicola(m.documento, { medios: mediosPago, cliente: cuenta.cliente })}>
                                <i className="bi bi-printer"></i>
                              </button>
                            )}
                            {m.tipo === "comprobante" && (
                              <button className="btn btn-sm btn-outline-secondary me-1" title="Imprimir remito valorizado"
                                onClick={() => imprimirRemitoAvicola(m.documento, { cliente: cuenta.cliente })}>
                                <i className="bi bi-printer"></i>
                              </button>
                            )}
                            {m.documento.origen === "orden_carga" ? (
                              <button className={`btn btn-sm ${m.documento.sinPrecio ? "btn-warning" : "btn-outline-secondary"}`}
                                title="Poner / corregir precios" onClick={() => ponerPrecios(m)}>
                                <i className="bi bi-currency-dollar"></i>
                              </button>
                            ) : (
                              <button className="btn btn-sm btn-outline-danger" title="Anular" onClick={() => anular(m)}>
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

        {cobroPara != null && (
          <RegistrarPagoModal clientes={clientes} mediosPago={mediosPago} clienteInicial={cobroPara}
            obtenerCuenta={obtenerCuentaClienteAvicola} registrar={registrarCobroAvicola} imprimir={imprimirReciboAvicola}
            campoImputacion="comprobante" etiquetaComprobante="Remito"
            onClose={() => setCobroPara(null)} onRegistrado={() => { setCobroPara(null); refrescar(); }} />
        )}
      </div>
    </Layout>
  );
};

export default AvicolaCuentasCorrientesPage;
