import React, { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import Swal from "sweetalert2";
import Layout from "../../components/Layout";
import { formatearFechaLocal } from "../../utils/dateUtils";
import { normalizarWhatsapp } from "../../utils/whatsappUtils";
import { exportarTablaExcel } from "../../utils/exportarExcel";
import { imprimirInformeMora } from "../../utils/forratuc/imprimirCuentaForratuc";
import { obtenerMoraForratuc } from "../../services/api";

/**
 * Clientes en mora de Forratuc (2026-12-04, observación del cliente; EN
 * DESARROLLO: solo superadmin). Todo de `GET /cuentas-corrientes-forratuc/mora`:
 * cada comprobante vence a su fecha + el plazo de pago del cliente; con algo
 * vencido hace más de 7 días (o pasado el límite de crédito) el cliente está
 * BLOQUEADO y no se le vende en cuenta corriente sin autorización.
 * Los clientes sin plazo cargado se controlan con el de por defecto (20 días, 14/12).
 */
const pesos = (n) =>
  new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS", maximumFractionDigits: 0 }).format(Number(n || 0));

const FILTROS = [
  { key: "vencidos", etiqueta: "Con deuda vencida" },
  { key: "bloqueados", etiqueta: "Bloqueados" },
  { key: "todos", etiqueta: "Todos los que deben" },
  { key: "sin_plazo", etiqueta: "Con el plazo por defecto" },
];

const ForratucMoraPage = () => {
  const navigate = useNavigate();
  const [datos, setDatos] = useState(null);
  const [loading, setLoading] = useState(true);
  const [filtro, setFiltro] = useState("vencidos");
  const [buscar, setBuscar] = useState("");
  const [abierto, setAbierto] = useState(null);

  const cargar = async () => {
    setLoading(true);
    try {
      setDatos(await obtenerMoraForratuc());
    } catch (err) {
      Swal.fire("Error", err.message || "No se pudo cargar el informe.", "error");
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => { cargar(); }, []);

  const clientes = useMemo(() => datos?.clientes || [], [datos]);
  const diasGracia = datos?.diasGracia ?? 7;
  const visibles = useMemo(() => {
    const q = buscar.trim().toLowerCase();
    return clientes
      .filter((c) =>
        filtro === "vencidos" ? c.vencido > 0 || c.excedeTope
          : filtro === "bloqueados" ? c.bloqueado
          : filtro === "sin_plazo" ? c.sinPlazo
          : true)
      .filter((c) => !q || `${c.razonSocial} ${c.cuit || ""} ${c.celular || ""}`.toLowerCase().includes(q));
  }, [clientes, filtro, buscar]);

  const kpi = {
    deben: clientes.length,
    // Deuda en negativo a la vista (12/12, pedido del usuario).
    deuda: -clientes.reduce((a, c) => a + c.saldo, 0) || 0,
    vencido: clientes.reduce((a, c) => a + c.vencido, 0),
    bloqueados: clientes.filter((c) => c.bloqueado).length,
    sinPlazo: clientes.filter((c) => c.sinPlazo).length,
  };

  const mensajeWhatsapp = (c) => {
    const vencidos = (c.pendientes || []).filter((p) => p.diasAtraso > 0);
    const detalle = vencidos.map((p) => `• ${p.numero} del ${formatearFechaLocal(p.fecha)}: ${pesos(p.pendiente)}`).join("\n");
    return `Hola ${c.razonSocial}, te escribimos de Forratuc. ` +
      (vencidos.length
        ? `Tenés comprobantes vencidos por ${pesos(c.vencido)}:\n${detalle}\n`
        : `Tu saldo en cuenta corriente es de ${pesos(-c.saldo)}. `) +
      `¿Cuándo podés pasar a regularizar? Gracias.`;
  };

  const etiquetaFiltro = FILTROS.find((f) => f.key === filtro)?.etiqueta || "";
  const imprimir = () => imprimirInformeMora(visibles, { diasGracia, filtro: etiquetaFiltro + (buscar ? ` · "${buscar}"` : "") });
  const excel = () => exportarTablaExcel({
    filas: visibles,
    nombreHoja: "Mora",
    nombreArchivo: "clientes_en_mora",
    columnas: [
      { header: "Cliente", valor: (c) => c.razonSocial },
      { header: "Celular", valor: (c) => c.celular || "" },
      { header: "Responsable comercial", valor: (c) => c.responsableComercial || "" },
      { header: "Plazo (días)", valor: (c) => c.plazoPago },
      { header: "Límite de crédito", valor: (c) => (c.tope == null ? "" : c.tope) },
      { header: "Atraso máximo (días)", valor: (c) => c.atrasoMax },
      { header: "Antigüedad de la deuda (días)", valor: (c) => c.antiguedadMax },
      { header: "Vencido", valor: (c) => c.vencido },
      { header: "Por vencer", valor: (c) => c.porVencer },
      { header: "Saldo", valor: (c) => -c.saldo },
      { header: "Bloqueado", valor: (c) => (c.bloqueado ? "Sí" : "") },
      { header: "Pendientes", valor: (c) => (c.pendientes || []).map((p) => `${p.numero} ${Math.round(p.pendiente)}`).join(" · ") },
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
            <i className="bi bi-exclamation-octagon me-2 text-secondary"></i>
            Clientes en mora
          </h1>
          <span className="badge bg-warning text-dark">En desarrollo</span>
          <div className="ms-auto d-flex gap-2">
            <button className="btn btn-outline-secondary btn-sm" onClick={cargar} title="Actualizar"><i className="bi bi-arrow-clockwise"></i></button>
            <button className="btn btn-outline-dark btn-sm" onClick={imprimir} disabled={!visibles.length}><i className="bi bi-printer me-1"></i>Imprimir</button>
            <button className="btn btn-outline-success btn-sm" onClick={excel} disabled={!visibles.length}><i className="bi bi-file-earmark-excel me-1"></i>Excel</button>
          </div>
        </div>

        <div className="row g-3 mb-3">
          {[
            ["Clientes que deben", kpi.deben, ""],
            ["Deuda total", pesos(kpi.deuda), ""],
            ["Vencido", pesos(kpi.vencido), "text-danger"],
            ["Bloqueados", kpi.bloqueados, kpi.bloqueados ? "text-danger" : ""],
            ["Con el plazo por defecto", kpi.sinPlazo, kpi.sinPlazo ? "text-warning-emphasis" : ""],
          ].map(([t, v, c]) => (
            <div key={t} className="col-6 col-md">
              <div className="card border-0 shadow-sm h-100"><div className="card-body py-2">
                <div className="small text-muted">{t}</div>
                <div className={`fs-5 fw-bold ${c}`}>{v}</div>
              </div></div>
            </div>
          ))}
        </div>

        {kpi.sinPlazo > 0 && (
          <div className="alert alert-light border small py-2">
            <i className="bi bi-info-circle me-1"></i>
            {kpi.sinPlazo} {kpi.sinPlazo === 1 ? "cliente no tiene" : "clientes no tienen"} plazo de pago cargado: no se les controla la mora
            (se cargan en Altas → Clientes → Datos comerciales). Se bloquean pasados {diasGracia} días del vencimiento.
          </div>
        )}

        <div className="card border-0 shadow-sm">
          <div className="card-body">
            <div className="d-flex flex-wrap align-items-center gap-2 mb-3">
              <div className="btn-group btn-group-sm flex-wrap">
                {FILTROS.map((f) => (
                  <button key={f.key} className={`btn ${filtro === f.key ? "btn-dark" : "btn-outline-secondary"}`} onClick={() => setFiltro(f.key)}>
                    {f.etiqueta}
                  </button>
                ))}
              </div>
              <input className="form-control form-control-sm ms-auto" style={{ maxWidth: 280 }} placeholder="Buscar cliente o teléfono"
                value={buscar} onChange={(e) => setBuscar(e.target.value)} />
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
                      <th>Plazo / límite</th>
                      <th className="text-end">Atraso</th>
                      <th className="text-end">Vencido</th>
                      <th className="text-end">Por vencer</th>
                      <th className="text-end">Saldo</th>
                      <th></th>
                    </tr>
                  </thead>
                  <tbody>
                    {visibles.map((c) => {
                      const wa = normalizarWhatsapp(c.celular);
                      return (
                        <React.Fragment key={c.cliente}>
                          <tr role="button" onClick={() => setAbierto(abierto === c.cliente ? null : c.cliente)}>
                            <td>
                              <i className={`bi bi-chevron-${abierto === c.cliente ? "down" : "right"} small me-1 text-muted`}></i>
                              <span className="fw-semibold">{c.razonSocial}</span>
                              {c.bloqueado && <span className="badge bg-danger ms-2">Bloqueado</span>}
                              {c.excedeTope && <span className="badge bg-danger-subtle text-danger-emphasis border ms-1">Pasa el límite</span>}
                              {c.sinPlazo && <span className="badge bg-light text-muted border ms-1">Sin plazo</span>}
                              {c.celular && <div className="small text-muted">{c.celular}{c.responsableComercial ? ` · ${c.responsableComercial}` : ""}</div>}
                            </td>
                            <td className="small">
                              {c.sinPlazo ? "—" : `${c.plazoPago} días`}
                              <div className="text-muted">{c.tope == null ? "sin límite" : `límite ${pesos(c.tope)}`}</div>
                            </td>
                            <td className={`text-end ${c.atrasoMax > diasGracia ? "text-danger fw-bold" : ""}`}>
                              {c.atrasoMax > 0 ? `${c.atrasoMax} días` : c.sinPlazo ? <span className="text-muted" title="Días desde el comprobante más viejo">{c.antiguedadMax} días*</span> : "al día"}
                            </td>
                            <td className="text-end text-danger">{c.vencido ? pesos(c.vencido) : "—"}</td>
                            <td className="text-end">{c.porVencer ? pesos(c.porVencer) : "—"}</td>
                            <td className="text-end fw-bold text-danger">{pesos(-c.saldo)}</td>
                            <td className="text-end" onClick={(e) => e.stopPropagation()}>
                              {wa && (
                                <a className="btn btn-sm btn-outline-success" title="Escribirle por WhatsApp" target="_blank" rel="noreferrer"
                                  href={`https://wa.me/${wa}?text=${encodeURIComponent(mensajeWhatsapp(c))}`}>
                                  <i className="bi bi-whatsapp"></i>
                                </a>
                              )}
                            </td>
                          </tr>
                          {abierto === c.cliente && (
                            <tr className="table-light">
                              <td colSpan="7">
                                <table className="table table-sm mb-0 small bg-white">
                                  <thead><tr><th>Fecha</th><th>Comprobante</th><th>Vence</th><th className="text-end">Atraso</th><th className="text-end">Importe</th><th className="text-end">Pendiente</th></tr></thead>
                                  <tbody>
                                    {(c.pendientes || []).map((p) => (
                                      <tr key={p._id}>
                                        <td>{formatearFechaLocal(p.fecha)}</td>
                                        <td>{p.numero}</td>
                                        <td>{p.vencimiento ? formatearFechaLocal(p.vencimiento) : "—"}</td>
                                        <td className={`text-end ${p.diasAtraso > diasGracia ? "text-danger fw-bold" : ""}`}>
                                          {p.diasAtraso > 0 ? `${p.diasAtraso} días` : p.diasAtraso != null ? "al día" : `${p.antiguedad} días*`}
                                        </td>
                                        <td className="text-end">{pesos(p.total)}</td>
                                        <td className="text-end fw-semibold">{pesos(p.pendiente)}</td>
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      );
                    })}
                  </tbody>
                </table>
                <div className="small text-muted mt-2">* Sin plazo cargado: días desde el comprobante más viejo.</div>
              </div>
            )}
          </div>
        </div>
      </div>
    </Layout>
  );
};

export default ForratucMoraPage;
