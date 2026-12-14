import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import Swal from "sweetalert2";
import Layout from "../../components/Layout";
import RegistrarPagoModal from "../../components/forratuc/RegistrarPagoModal";
import PagoTerceroModal from "../../components/proveedores/PagoTerceroModal";
import { conMediosTercero } from "../../utils/pagoTercero";
import { tienePermiso } from "../../utils/permisos";
import AutorizacionesForratuc from "../../components/forratuc/AutorizacionesForratuc";
import { exportarTablaExcel } from "../../utils/exportarExcel";
import { obtenerFechaHoy, formatearFechaLocal } from "../../utils/dateUtils";
import { escapeHtml } from "../../utils/escapeHtml";
import { clienteDeEmpresa } from "../../utils/empresas";
import { imprimirReciboForratuc } from "../../utils/forratuc/imprimirForratuc";
import { imprimirReciboAvicola } from "../../utils/imprimirCtaCteAvicola";
import {
  obtenerClientes,
  obtenerConstantesPresupuesto,
  obtenerCobrosForratuc,
  obtenerRubrosCobranzaForratuc,
  anularCobroForratuc,
  obtenerConstantesCtaCteAvicola,
  obtenerCobrosAvicola,
  obtenerRubrosCobranzaAvicola,
  anularCobroAvicola,
  obtenerCuentaClienteAvicola,
  registrarCobroAvicola,
} from "../../services/api";

/**
 * Pagos de Forratuc (2026-10-30, pedido del usuario): los pagos de cuenta
 * corriente en una página propia. Se registran con el mismo modal que Cuentas
 * corrientes (recibo REC-0001, a cuenta del saldo) y se listan por fecha, con
 * reimprimir y anular. El saldo no se toca acá: lo calcula el back.
 *
 * Desde el 2026-12-04 (observación del cliente) se llama COBRANZA y filtra por
 * el usuario que cobró y por RUBRO: el rubro sale de lo que cancela cada cobro
 * (cada importe imputado, repartido entre los rubros del presupuesto); lo no
 * imputado es "A cuenta". La ruta es /forratuc/cobranza (la vieja redirige).
 *
 * Desde el 2026-12-14 (pedido del usuario) la AVÍCOLA tiene la suya con esta
 * misma pantalla (`empresa="avicola"`, /avicola/cobranza): cobros RCA-, rubros
 * Pollo faenado / Pollitos / Huevos. Lo que cambia por empresa está en EMPRESA.
 */

// Lo de cada empresa: de dónde lee y escribe, cómo imprime y qué clientes cobra.
// `modal` vacío = el RegistrarPagoModal como siempre (Forratuc).
const EMPRESA = {
  forratuc: {
    inicio: "/forratuc",
    excel: "cobranza_forratuc",
    constantes: obtenerConstantesPresupuesto,
    cobros: obtenerCobrosForratuc,
    rubros: obtenerRubrosCobranzaForratuc,
    anular: anularCobroForratuc,
    imprimir: imprimirReciboForratuc,
    clientes: (c) => clienteDeEmpresa(c, "forratuc"),
    autorizaciones: true,
    modal: {},
  },
  avicola: {
    inicio: "/avicola/cuentas-corrientes",
    excel: "cobranza_avicola",
    constantes: obtenerConstantesCtaCteAvicola,
    cobros: obtenerCobrosAvicola,
    rubros: obtenerRubrosCobranzaAvicola,
    anular: anularCobroAvicola,
    imprimir: imprimirReciboAvicola,
    clientes: (c) => clienteDeEmpresa(c, "avicola") && !c.sinCuentaCorriente,
    autorizaciones: false,
    modal: {
      obtenerCuenta: obtenerCuentaClienteAvicola, registrar: registrarCobroAvicola, imprimir: imprimirReciboAvicola,
      campoImputacion: "comprobante", etiquetaComprobante: "Remito",
    },
  },
};

const pesos = (n) =>
  new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS" }).format(Number(n || 0));

const primeroDelMes = () => `${obtenerFechaHoy().slice(0, 8)}01`;

const ForratucPagosPage = ({ empresa = "forratuc" }) => {
  const E = EMPRESA[empresa];
  const navigate = useNavigate();
  const [cobros, setCobros] = useState([]);
  const [loading, setLoading] = useState(true);
  const [clientes, setClientes] = useState([]);
  const [constantes, setConstantes] = useState(null);
  const [desde, setDesde] = useState(primeroDelMes());
  const [hasta, setHasta] = useState(obtenerFechaHoy());
  const [registrando, setRegistrando] = useState(false);
  const [rubros, setRubros] = useState([]);
  const [rubro, setRubro] = useState("");
  const [usuario, setUsuario] = useState("");
  const [recargarAut, setRecargarAut] = useState(0);
  const etiquetaRubro = (k) => rubros.find((r) => r.key === k)?.etiqueta || k;

  // Los del cobro (2026-11-06: + transferencia, cheque y e-cheq); también nombran los de los presupuestos.
  const mediosPago = constantes?.mediosCobro || constantes?.mediosPago || [];
  const nombresMedios = conMediosTercero(mediosPago);
  const etiquetaMedio = (k) => nombresMedios.find((m) => m.key === k)?.etiqueta || k;
  // El cliente le pagó directo a un proveedor (14/12): hace falta poder pagar a proveedores.
  const [terceros, setTerceros] = useState(false);
  const puedeTerceros = tienePermiso("forratuc.proveedores") || tienePermiso("avicola.proveedores");

  const cargar = async () => {
    setLoading(true);
    try {
      setCobros(await E.cobros(desde, hasta, { rubro }));
    } catch (err) {
      Swal.fire("Error", err.message || "No se pudieron cargar los pagos.", "error");
    } finally {
      setLoading(false);
    }
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { cargar(); }, [desde, hasta, rubro]);

  useEffect(() => {
    E.constantes().then(setConstantes).catch(() => {});
    E.rubros().then(setRubros).catch(() => {});
    obtenerClientes()
      .then((cls) =>
        setClientes((Array.isArray(cls) ? cls : cls?.clientes || []).filter(E.clientes).sort((a, b) =>
          String(a.razonSocial || "").localeCompare(String(b.razonSocial || ""))))
      )
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps -- E es fijo: cada ruta monta su página (key)
  }, []);

  const anular = async (rec) => {
    const { value: motivo, isConfirmed } = await Swal.fire({
      title: `¿Anular el recibo ${escapeHtml(rec.numero)}?`,
      html: `El saldo del cliente vuelve a subir ${pesos(rec.total)}.`,
      input: "text",
      inputPlaceholder: "Por qué se anula",
      inputValidator: (v) => (!v?.trim() ? "Escribí el motivo." : undefined),
      showCancelButton: true,
      confirmButtonText: "Sí, anular",
      confirmButtonColor: "#dc3545",
      cancelButtonText: "Cancelar",
    });
    if (!isConfirmed) return;
    try {
      await E.anular(rec._id, motivo.trim());
      cargar();
    } catch (err) {
      Swal.fire("Error", err.message || "No se pudo anular.", "error");
    }
  };

  // El usuario se filtra acá: las opciones son los que cobraron en esas fechas.
  const usuarios = [...new Map(cobros.filter((c) => c.registradoPor?._id)
    .map((c) => [c.registradoPor._id, c.registradoPor.nombreUsuario])).entries()]
    .sort((a, b) => String(a[1]).localeCompare(String(b[1])));
  const visibles = usuario ? cobros.filter((c) => c.registradoPor?._id === usuario) : cobros;
  const vigentes = visibles.filter((c) => c.estado !== "anulado");
  const importeDe = (c) => (rubro ? c.importeRubro || 0 : c.total || 0);
  const total = vigentes.reduce((a, c) => a + importeDe(c), 0);
  // Lo cobrado por rubro, de los vigentes.
  const porRubro = new Map();
  for (const c of vigentes) for (const r of c.rubros || []) if (!rubro || r.rubro === rubro) porRubro.set(r.rubro, (porRubro.get(r.rubro) || 0) + r.importe);

  const excel = () => exportarTablaExcel({
    filas: visibles,
    nombreHoja: "Cobranza",
    nombreArchivo: E.excel,
    columnas: [
      { header: "Fecha", valor: (c) => formatearFechaLocal(c.fecha) },
      { header: "Recibo", valor: (c) => c.numero },
      { header: "Estado", valor: (c) => (c.estado === "anulado" ? "Anulado" : "") },
      { header: "Cliente", valor: (c) => c.cliente?.razonSocial || c.clienteNombre },
      { header: "Cómo pagó", valor: (c) => (c.pagos || []).map((p) => etiquetaMedio(p.medio)).join(" + ") },
      { header: "Rubros", valor: (c) => (c.rubros || []).map((r) => `${etiquetaRubro(r.rubro)} ${Math.round(r.importe * 100) / 100}`).join(" · ") },
      ...(rubro ? [{ header: `Importe ${etiquetaRubro(rubro)}`, valor: (c) => c.importeRubro || 0 }] : []),
      { header: "Importe", valor: (c) => c.total },
      { header: "Registró", valor: (c) => c.registradoPor?.nombreUsuario || "" },
    ],
  });

  return (
    <Layout>
      <div className="container-fluid">
        <div className="d-flex flex-wrap align-items-center gap-2 mb-4">
          <button className="btn btn-outline-secondary btn-sm" onClick={() => navigate(E.inicio)}>
            <i className="bi bi-arrow-left"></i>
          </button>
          <h1 className="h3 mb-0">
            <i className="bi bi-cash-coin me-2 text-secondary"></i>
            Cobranza
          </h1>
          <button className="btn btn-outline-success btn-sm ms-auto" onClick={excel} disabled={!visibles.length}>
            <i className="bi bi-file-earmark-excel me-1"></i>Excel
          </button>
          {puedeTerceros && (
            <button className="btn btn-outline-primary btn-sm" onClick={() => setTerceros(true)} title="El cliente transfirió directo a un proveedor">
              <i className="bi bi-arrow-left-right me-1"></i>Le pagó a un proveedor
            </button>
          )}
          <button className="btn btn-success btn-sm" onClick={() => setRegistrando(true)}>
            <i className="bi bi-plus-lg me-1"></i>Registrar cobro
          </button>
        </div>

        {E.autorizaciones && <AutorizacionesForratuc tipo="cobro_fecha_anterior" recargar={recargarAut} />}

        <div className="card border-0 shadow-sm">
          <div className="card-body">
            <div className="d-flex flex-wrap align-items-end gap-2 mb-3">
              <div>
                <label className="form-label small mb-1">Desde</label>
                <input type="date" className="form-control form-control-sm" value={desde} onChange={(e) => setDesde(e.target.value)} />
              </div>
              <div>
                <label className="form-label small mb-1">Hasta</label>
                <input type="date" className="form-control form-control-sm" value={hasta} onChange={(e) => setHasta(e.target.value)} />
              </div>
              <div>
                <label className="form-label small mb-1">Cobró</label>
                <select className="form-select form-select-sm" value={usuario} onChange={(e) => setUsuario(e.target.value)}>
                  <option value="">Todos</option>
                  {usuarios.map(([id, nombre]) => <option key={id} value={id}>{nombre}</option>)}
                </select>
              </div>
              <div>
                <label className="form-label small mb-1">Rubro</label>
                <select className="form-select form-select-sm" value={rubro} onChange={(e) => setRubro(e.target.value)}>
                  <option value="">Todos</option>
                  {rubros.map((r) => <option key={r.key} value={r.key}>{r.etiqueta}</option>)}
                </select>
              </div>
              <div className="ms-auto text-end">
                <div className="small text-muted">
                  Total cobrado{rubro ? ` en ${etiquetaRubro(rubro)}` : ""} ({vigentes.length} {vigentes.length === 1 ? "cobro" : "cobros"})
                </div>
                <div className="fs-5 fw-bold">{pesos(total)}</div>
              </div>
            </div>
            {porRubro.size > 0 && (
              <div className="d-flex flex-wrap gap-2 mb-3 small">
                {[...porRubro].sort((a, b) => b[1] - a[1]).map(([k, v]) => (
                  <span key={k} className="badge bg-light text-dark border">{etiquetaRubro(k)}: <strong>{pesos(v)}</strong></span>
                ))}
              </div>
            )}

            {loading ? (
              <div className="text-center p-4"><div className="spinner-border text-primary" role="status"></div></div>
            ) : cobros.length === 0 ? (
              <div className="text-muted text-center py-4">No hay cobros con esos filtros.</div>
            ) : (
              <div className="table-responsive">
                <table className="table table-sm align-middle mb-0">
                  <thead className="table-light">
                    <tr>
                      <th>Fecha</th>
                      <th>Recibo</th>
                      <th>Cliente</th>
                      <th>Cómo pagó</th>
                      <th>Rubro</th>
                      <th className="text-end">Importe</th>
                      <th>Registró</th>
                      <th></th>
                    </tr>
                  </thead>
                  <tbody>
                    {visibles.map((c) => {
                      const anulado = c.estado === "anulado";
                      return (
                        <tr key={c._id} className={anulado ? "text-muted" : ""}>
                          <td className="text-nowrap">{formatearFechaLocal(c.fecha)}</td>
                          <td className="text-nowrap fw-semibold">
                            <span className={anulado ? "text-decoration-line-through" : ""}>{c.numero}</span>
                            {anulado && <span className="badge bg-danger ms-2" title={c.motivoAnulacion || ""}>Anulado</span>}
                          </td>
                          <td>{c.cliente?.razonSocial || c.clienteNombre}</td>
                          <td className="small">{(c.pagos || []).map((p) => etiquetaMedio(p.medio)).join(" + ")}</td>
                          <td className="small">
                            {(c.rubros || []).map((r) => (
                              <div key={r.rubro} className="text-nowrap">{etiquetaRubro(r.rubro)} <span className="text-muted">{pesos(r.importe)}</span></div>
                            ))}
                          </td>
                          <td className={`text-end fw-semibold ${anulado ? "text-decoration-line-through" : ""}`}>
                            {pesos(c.total)}
                            {rubro && c.importeRubro !== c.total && <div className="small text-muted fw-normal">{etiquetaRubro(rubro)}: {pesos(c.importeRubro)}</div>}
                          </td>
                          <td className="small">{c.registradoPor?.nombreUsuario || "—"}</td>
                          <td className="text-end text-nowrap">
                            <button className="btn btn-sm btn-outline-secondary me-1" title="Imprimir recibo"
                              onClick={() => E.imprimir(c, { medios: nombresMedios, cliente: c.cliente })}>
                              <i className="bi bi-printer"></i>
                            </button>
                            {!anulado && (
                              <button className="btn btn-sm btn-outline-danger" title="Anular recibo" onClick={() => anular(c)}>
                                <i className="bi bi-x-circle"></i>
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

        {terceros && (
          <PagoTerceroModal empresaCliente={empresa} onClose={() => setTerceros(false)}
            onGuardado={() => { setTerceros(false); cargar(); }} />
        )}
        {registrando && (
          <RegistrarPagoModal clientes={clientes} mediosPago={mediosPago} {...E.modal}
            onClose={() => setRegistrando(false)}
            onRegistrado={() => { setRegistrando(false); cargar(); setRecargarAut((n) => n + 1); }} />
        )}
      </div>
    </Layout>
  );
};

export default ForratucPagosPage;
