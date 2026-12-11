import React, { useState, useEffect, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import Swal from "sweetalert2";
import Layout from "../components/Layout";
import BotonExcel from "../components/BotonExcel";
import { formatearFechaLocal } from "../utils/dateUtils";
import { exportarTablaExcel } from "../utils/exportarExcel";
import { nombreEmpresa, colorEmpresa } from "../utils/empresas";
import { obtenerCuentasCorrientesGrupo, obtenerCuentaClienteGrupo } from "../services/api";

/**
 * Cuenta corriente UNIFICADA del grupo (2026-12-11, pedido del cliente).
 *
 * Un saldo por cliente que suma lo que debe en cada empresa, con un filtro por
 * empresa (Todas / Avícola / Forratuc) para ver solo la deuda y los movimientos
 * de una. Es SOLO DE LECTURA: los números salen de la cuenta de cada empresa y
 * los cobros se siguen cargando en la pantalla de cada una (decisión del usuario).
 * En desarrollo: solo superadmin (sección `grupo.cuentas-corrientes`).
 */

const pesos = (n) => Number(n || 0).toLocaleString("es-AR", { style: "currency", currency: "ARS" });
const redondear = (n) => Math.round(n * 100) / 100;
const colorSaldo = (s) => (s > 0 ? "text-danger" : s < 0 ? "text-success" : "");

const BadgeEmpresa = ({ clave }) => (
  <span className="badge me-1" style={{ background: colorEmpresa(clave), color: "#212529" }}>
    {nombreEmpresa(clave)}
  </span>
);

const CuentasCorrientesGrupoPage = () => {
  const navigate = useNavigate();
  const [empresas, setEmpresas] = useState([]);
  const [saldos, setSaldos] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busqueda, setBusqueda] = useState("");
  // "" = todas las empresas; si no, la clave de una.
  const [empresa, setEmpresa] = useState("");
  const [clienteSel, setClienteSel] = useState(null);
  const [cuenta, setCuenta] = useState(null);
  const [loadingCuenta, setLoadingCuenta] = useState(false);
  const [solapa, setSolapa] = useState("movimientos");

  useEffect(() => {
    obtenerCuentasCorrientesGrupo()
      .then((r) => { setEmpresas(r.empresas); setSaldos(r.saldos); })
      .catch((e) => Swal.fire("Error", e.message, "error"))
      .finally(() => setLoading(false));
  }, []);

  const abrirCliente = (id) => {
    setClienteSel(id);
    setCuenta(null);
    setSolapa("movimientos");
    setLoadingCuenta(true);
    obtenerCuentaClienteGrupo(id)
      .then(setCuenta)
      .catch((e) => { Swal.fire("Error", e.message, "error"); setClienteSel(null); })
      .finally(() => setLoadingCuenta(false));
  };
  const cerrarCliente = () => { setClienteSel(null); setCuenta(null); };

  // ── Listado ──────────────────────────────────────────────────────────────
  // Con una empresa elegida, el saldo es el de esa empresa y salen solo los
  // clientes que tienen movimientos en ella.
  const saldoDe = (s) => (empresa ? s.porEmpresa[empresa]?.saldo ?? 0 : s.saldo);
  const filas = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    return saldos
      .filter((s) => !empresa || s.porEmpresa[empresa])
      .filter((s) => !q || `${s.razonSocial} ${s.codigo || ""} ${s.cuit || ""} ${s.telefono || ""}`.toLowerCase().includes(q))
      .map((s) => ({ ...s, saldoVista: empresa ? s.porEmpresa[empresa].saldo : s.saldo }))
      .sort((a, b) => b.saldoVista - a.saldoVista);
  }, [saldos, empresa, busqueda]);
  const totalACobrar = saldos.reduce((a, s) => a + Math.max(0, saldoDe(s)), 0);
  const totalPorEmpresa = (clave) => saldos.reduce((a, s) => a + Math.max(0, s.porEmpresa[clave]?.saldo ?? 0), 0);

  const exportarSaldos = () => exportarTablaExcel({
    filas,
    nombreHoja: "Saldos",
    nombreArchivo: `Cuentas_corrientes_${empresa ? nombreEmpresa(empresa) : "grupo"}`,
    columnas: [
      { header: "Cliente", valor: (s) => s.razonSocial },
      { header: "Código", valor: (s) => s.codigo },
      { header: "CUIT", valor: (s) => s.cuit },
      ...(empresa ? [] : empresas.map((e) => ({ header: e.nombre, valor: (s) => s.porEmpresa[e.clave]?.saldo ?? 0 }))),
      { header: empresa ? `Saldo ${nombreEmpresa(empresa)}` : "Saldo total", valor: (s) => s.saldoVista },
      { header: "Último movimiento", valor: (s) => (s.ultimoMovimiento ? formatearFechaLocal(s.ultimoMovimiento) : "") },
    ],
  });

  // ── Cuenta de un cliente ─────────────────────────────────────────────────
  // El saldo corrido se arma sobre lo filtrado: con una empresa, es la cuenta de
  // esa empresa sola.
  const movimientos = useMemo(() => {
    if (!cuenta) return [];
    let saldo = 0;
    return cuenta.movimientos
      .filter((m) => !empresa || m.empresa === empresa)
      .map((m) => { saldo = redondear(saldo + m.debe - m.haber); return { ...m, saldo }; });
  }, [cuenta, empresa]);
  const pendientes = useMemo(
    () => (cuenta ? cuenta.pendientes.filter((p) => !empresa || p.empresa === empresa) : []),
    [cuenta, empresa]
  );
  const anulados = useMemo(
    () => (cuenta ? cuenta.anulados.filter((m) => !empresa || m.empresa === empresa) : []),
    [cuenta, empresa]
  );
  const saldoCuenta = cuenta ? (empresa ? cuenta.porEmpresa[empresa]?.saldo ?? 0 : cuenta.saldo) : 0;

  const exportarCuenta = () => exportarTablaExcel({
    filas: movimientos,
    nombreHoja: "Movimientos",
    nombreArchivo: `Cuenta_${cuenta.cliente.razonSocial}_${empresa ? nombreEmpresa(empresa) : "grupo"}`.replace(/[^\w-]+/g, "_"),
    columnas: [
      { header: "Fecha", valor: (m) => formatearFechaLocal(m.fecha) },
      { header: "Empresa", valor: (m) => nombreEmpresa(m.empresa) },
      { header: "Comprobante", valor: (m) => m.concepto },
      { header: "Número", valor: (m) => m.numero },
      { header: "Observaciones", valor: (m) => m.observaciones },
      { header: "Debe", valor: (m) => m.debe },
      { header: "Haber", valor: (m) => m.haber },
      { header: "Saldo", valor: (m) => m.saldo },
    ],
  });

  // Empresas a mostrar en el filtro: las que ve el usuario (en la cuenta de un
  // cliente, solo las que tienen movimientos con él).
  const empresasFiltro = clienteSel && cuenta
    ? empresas.filter((e) => cuenta.movimientos.some((m) => m.empresa === e.clave) || cuenta.anulados.some((m) => m.empresa === e.clave))
    : empresas;

  return (
    <Layout>
      <div className="container-fluid">
        <div className="d-flex flex-wrap align-items-center gap-2 mb-3">
          <button className="btn btn-outline-secondary btn-sm"
            onClick={() => (clienteSel ? cerrarCliente() : navigate(-1))}>
            <i className="bi bi-arrow-left"></i>
          </button>
          <h1 className="h3 mb-0">
            <i className="bi bi-journals me-2 text-secondary"></i>
            {clienteSel && cuenta ? cuenta.cliente.razonSocial : "Cuenta corriente unificada"}
          </h1>
          <span className="badge bg-secondary">En desarrollo</span>
          <div className="ms-auto">
            {clienteSel
              ? cuenta && <BotonExcel onClick={exportarCuenta} disabled={movimientos.length === 0} titulo="Descargar los movimientos" />
              : <BotonExcel onClick={exportarSaldos} disabled={filas.length === 0} titulo="Descargar los saldos" />}
          </div>
        </div>

        {/* Filtro por empresa */}
        {empresas.length > 1 && (
          <div className="d-flex flex-wrap gap-1 mb-3">
            <button className={`btn btn-sm ${empresa === "" ? "btn-dark" : "btn-outline-secondary"}`} onClick={() => setEmpresa("")}>
              Todas
            </button>
            {empresasFiltro.map((e) => (
              <button key={e.clave}
                className={`btn btn-sm ${empresa === e.clave ? "btn-dark" : "btn-outline-secondary"}`}
                onClick={() => setEmpresa(e.clave)}>
                <span className="d-inline-block rounded-circle me-1" style={{ width: 9, height: 9, background: colorEmpresa(e.clave) }}></span>
                {e.nombre}
              </button>
            ))}
          </div>
        )}

        {/* ══ LISTADO ══ */}
        {!clienteSel && (
          <div className="card border-0 shadow-sm">
            <div className="card-body">
              <div className="d-flex flex-wrap align-items-end gap-3 mb-3">
                <input className="form-control form-control-sm" style={{ maxWidth: 320 }}
                  placeholder="Buscar cliente, código, CUIT o teléfono" value={busqueda} onChange={(e) => setBusqueda(e.target.value)} />
                <div className="ms-auto d-flex flex-wrap gap-4 text-end">
                  {!empresa && empresas.length > 1 && empresas.map((e) => (
                    <div key={e.clave}>
                      <div className="small text-muted">{e.nombre}</div>
                      <div className="fw-semibold">{pesos(totalPorEmpresa(e.clave))}</div>
                    </div>
                  ))}
                  <div>
                    <div className="small text-muted">Total a cobrar{empresa ? ` ${nombreEmpresa(empresa)}` : ""}</div>
                    <div className="fs-5 fw-bold">{pesos(totalACobrar)}</div>
                  </div>
                </div>
              </div>

              {loading ? (
                <div className="text-center p-4"><div className="spinner-border text-primary" role="status"></div></div>
              ) : empresas.length === 0 ? (
                <div className="text-muted text-center py-4">No tenés acceso a ninguna cuenta corriente.</div>
              ) : filas.length === 0 ? (
                <div className="text-muted text-center py-4">
                  {saldos.length === 0 ? "Todavía no hay movimientos." : "Ningún cliente coincide."}
                </div>
              ) : (
                <div className="table-responsive">
                  <table className="table table-sm table-hover align-middle mb-0">
                    <thead className="table-light">
                      <tr>
                        <th>Cliente</th>
                        {!empresa && empresas.length > 1 && empresas.map((e) => (
                          <th key={e.clave} className="text-end">{e.nombre}</th>
                        ))}
                        <th className="text-end">{empresa ? "Saldo" : "Saldo total"}</th>
                        <th>Último movimiento</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filas.map((s) => (
                        <tr key={s.cliente} role="button" onClick={() => abrirCliente(s.cliente)}>
                          <td className="fw-semibold">
                            {s.razonSocial}
                            {s.codigo && <span className="text-muted small ms-2">#{s.codigo}</span>}
                            {s.cuit && <span className="text-muted small ms-2">{s.cuit}</span>}
                          </td>
                          {!empresa && empresas.length > 1 && empresas.map((e) => (
                            <td key={e.clave} className={`text-end small ${colorSaldo(s.porEmpresa[e.clave]?.saldo)}`}>
                              {s.porEmpresa[e.clave] ? pesos(s.porEmpresa[e.clave].saldo) : <span className="text-muted">—</span>}
                            </td>
                          ))}
                          <td className={`text-end fw-bold ${colorSaldo(s.saldoVista)}`}>
                            {pesos(s.saldoVista)}
                            {s.saldoVista < 0 && <div className="small fw-normal">a favor</div>}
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

        {/* ══ CUENTA DE UN CLIENTE ══ */}
        {clienteSel && (loadingCuenta && !cuenta ? (
          <div className="text-center p-4"><div className="spinner-border text-primary" role="status"></div></div>
        ) : cuenta && (
          <div className="card border-0 shadow-sm">
            <div className="card-body">
              <div className="d-flex flex-wrap justify-content-between align-items-end gap-3 mb-3">
                <div className="small text-muted">
                  {[cuenta.cliente.codigo && `Código ${cuenta.cliente.codigo}`, cuenta.cliente.cuit && `CUIT ${cuenta.cliente.cuit}`,
                    cuenta.cliente.telefono, cuenta.cliente.direccion].filter(Boolean).join(" · ")}
                  <div className="mt-1 fst-italic">Los cobros se cargan en la cuenta corriente de cada empresa.</div>
                </div>
                <div className="d-flex flex-wrap gap-4 text-end">
                  {!empresa && empresasFiltro.length > 1 && empresasFiltro.map((e) => (
                    <div key={e.clave}>
                      <div className="small text-muted">{e.nombre}</div>
                      <div className={`fw-semibold ${colorSaldo(cuenta.porEmpresa[e.clave]?.saldo)}`}>{pesos(cuenta.porEmpresa[e.clave]?.saldo)}</div>
                    </div>
                  ))}
                  <div>
                    <div className="small text-muted">{empresa ? `Saldo ${nombreEmpresa(empresa)}` : "Saldo total"}</div>
                    <div className={`fs-4 fw-bold ${colorSaldo(saldoCuenta)}`}>{pesos(saldoCuenta)}</div>
                    {saldoCuenta < 0 && <div className="small text-success">a favor del cliente</div>}
                  </div>
                </div>
              </div>

              <ul className="nav nav-tabs mb-3">
                {[
                  ["movimientos", `Movimientos (${movimientos.length})`],
                  ["pendientes", `Comprobantes pendientes (${pendientes.length})`],
                  ...(anulados.length ? [["anulados", `Anulados (${anulados.length})`]] : []),
                ].map(([k, l]) => (
                  <li key={k} className="nav-item">
                    <button className={`nav-link ${solapa === k ? "active" : ""}`} onClick={() => setSolapa(k)}>{l}</button>
                  </li>
                ))}
              </ul>

              {solapa === "movimientos" && (movimientos.length === 0 ? (
                <div className="text-muted text-center py-4">Sin movimientos.</div>
              ) : (
                <div className="table-responsive">
                  <table className="table table-sm align-middle mb-0">
                    <thead className="table-light">
                      <tr>
                        <th>Fecha</th>
                        <th>Empresa</th>
                        <th>Comprobante</th>
                        <th>Observaciones</th>
                        <th className="text-end">Debe</th>
                        <th className="text-end">Haber</th>
                        <th className="text-end">Saldo</th>
                      </tr>
                    </thead>
                    <tbody>
                      {movimientos.map((m) => (
                        <tr key={`${m.empresa}-${m._id}`}>
                          <td className="text-nowrap">{formatearFechaLocal(m.fecha)}</td>
                          <td><BadgeEmpresa clave={m.empresa} /></td>
                          <td className="text-nowrap fw-semibold">
                            <span className={`badge me-1 ${m.haber > 0 ? "bg-success" : "bg-secondary"}`}>{m.concepto}</span>
                            {m.numero}
                          </td>
                          <td className="small text-muted">{m.observaciones}</td>
                          <td className="text-end">{m.debe ? pesos(m.debe) : ""}</td>
                          <td className="text-end">{m.haber ? pesos(m.haber) : ""}</td>
                          <td className={`text-end fw-semibold ${colorSaldo(m.saldo)}`}>{pesos(m.saldo)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ))}

              {solapa === "pendientes" && (pendientes.length === 0 ? (
                <div className="text-muted text-center py-4">No tiene comprobantes pendientes.</div>
              ) : (
                <div className="table-responsive">
                  <table className="table table-sm align-middle mb-0">
                    <thead className="table-light">
                      <tr>
                        <th>Fecha</th>
                        <th>Empresa</th>
                        <th>Comprobante</th>
                        <th className="text-end">Total</th>
                        <th className="text-end">Pagado</th>
                        <th className="text-end">Pendiente</th>
                        <th className="text-end">Días de atraso</th>
                      </tr>
                    </thead>
                    <tbody>
                      {pendientes.map((p) => (
                        <tr key={`${p.empresa}-${p._id}`}>
                          <td className="text-nowrap">{formatearFechaLocal(p.fecha)}</td>
                          <td><BadgeEmpresa clave={p.empresa} /></td>
                          <td className="fw-semibold">{p.numero}</td>
                          <td className="text-end">{pesos(p.total)}</td>
                          <td className="text-end">{p.pagado ? pesos(p.pagado) : ""}</td>
                          <td className="text-end fw-bold text-danger">{pesos(p.pendiente)}</td>
                          <td className={`text-end ${p.diasAtraso > 0 ? "text-danger fw-semibold" : "text-muted"}`}>
                            {p.diasAtraso == null ? "—" : p.diasAtraso > 0 ? p.diasAtraso : "al día"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot>
                      <tr className="fw-bold">
                        <td colSpan={5} className="text-end">Total pendiente</td>
                        <td className="text-end text-danger">{pesos(pendientes.reduce((a, p) => a + p.pendiente, 0))}</td>
                        <td></td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              ))}

              {solapa === "anulados" && (
                <div className="table-responsive">
                  <table className="table table-sm align-middle mb-0 text-muted">
                    <thead className="table-light">
                      <tr><th>Fecha</th><th>Empresa</th><th>Comprobante</th><th className="text-end">Importe</th><th>Motivo</th></tr>
                    </thead>
                    <tbody>
                      {anulados.map((m) => (
                        <tr key={`${m.empresa}-${m._id}`}>
                          <td className="text-nowrap">{formatearFechaLocal(m.fecha)}</td>
                          <td><BadgeEmpresa clave={m.empresa} /></td>
                          <td className="text-decoration-line-through">{m.concepto} {m.numero}</td>
                          <td className="text-end">{pesos(m.debe || m.haber)}</td>
                          <td className="small">{m.motivoAnulacion}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        ))}
      </div>
    </Layout>
  );
};

export default CuentasCorrientesGrupoPage;
