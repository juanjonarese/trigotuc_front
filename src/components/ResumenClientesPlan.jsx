import React, { useMemo, useState } from "react";
import BotonExcel from "./BotonExcel";
import { formatearNumero } from "../utils/reproductoresUtils";
import { nombreCliente, textoClave } from "../utils/planPollitos";
import { exportarTablaExcel } from "../utils/exportarExcel";
import { escapeHtml } from "../utils/escapeHtml";
import { imprimirHtml } from "../utils/imprimirHtml";
import { coincide } from "../utils/buscarTexto";

// Plan de Pollitos — solapa "Por cliente" (2026-12-14, pedido del usuario: "un
// resumen por cliente de los pollitos asignados"). Solo lectura y sin datos
// propios: junta las reservas a clientes de las filas del plan (las mismas del
// almanaque), así que muestra lo que entra en la ventana elegida arriba.
//
// Por cliente: lo acordado, lo entregado (lo que se LLEVÓ), lo que falta
// entregar (con orden emitida o sin orden), lo comprometido a futuro (cargas
// proyectadas) y la próxima fecha. Al tocarlo, el detalle carga por carga.

const estadoLinea = (l) => {
  if (l.estado === "entregada") return { texto: "entregada", clase: "bg-success" };
  if (l.proyectada) return { texto: "a futuro", clase: "bg-secondary-subtle text-secondary-emphasis" };
  if (l.orden?.estado === "pendiente") return { texto: `${l.orden.numero} pendiente`, clase: "bg-warning text-dark" };
  return { texto: "sin orden", clase: "bg-light text-dark border" };
};

const ResumenClientesPlan = ({ filas, claveHoy, onAbrirCarga }) => {
  const [busqueda, setBusqueda] = useState("");
  const [abierto, setAbierto] = useState(null);
  const [soloPendientes, setSoloPendientes] = useState(true);

  const clientes = useMemo(() => {
    const m = new Map();
    for (const f of filas) {
      for (const l of f.lineas || []) {
        if (l.destino !== "cliente" || !l.cliente || l.estado === "cancelada") continue;
        const id = String(l.cliente._id);
        const c = m.get(id) || {
          id, nombre: nombreCliente(l.cliente), telefono: l.cliente.telefono || "",
          acordado: 0, entregado: 0, conOrden: 0, sinOrden: 0, futuro: 0, proxima: null, detalle: [],
        };
        const entregado = l.estado === "entregada" ? l.cantidadEntregada ?? l.cantidad : 0;
        c.acordado += l.cantidad;
        c.entregado += entregado;
        if (l.estado === "reservada") {
          if (l.proyectada) c.futuro += l.cantidad;
          else if (l.orden?.estado === "pendiente") c.conOrden += l.cantidad;
          else c.sinOrden += l.cantidad;
          if (f.claveNacimiento >= claveHoy && (!c.proxima || f.claveNacimiento < c.proxima)) c.proxima = f.claveNacimiento;
        }
        c.detalle.push({ fila: f, linea: l, entregado });
        m.set(id, c);
      }
    }
    return [...m.values()]
      .map((c) => ({
        ...c,
        porEntregar: c.conOrden + c.sinOrden + c.futuro,
        detalle: c.detalle.sort((a, b) => a.fila.claveNacimiento.localeCompare(b.fila.claveNacimiento)),
      }))
      .sort((a, b) => b.porEntregar - a.porEntregar || a.nombre.localeCompare(b.nombre));
  }, [filas, claveHoy]);

  // Mientras se escribe, sin tildes y por palabras en cualquier orden (14/12).
  const visibles = clientes.filter(
    (c) => (!soloPendientes || c.porEntregar > 0) && coincide(`${c.nombre} ${c.telefono}`, busqueda)
  );
  const tot = visibles.reduce(
    (a, c) => ({
      acordado: a.acordado + c.acordado, entregado: a.entregado + c.entregado,
      conOrden: a.conOrden + c.conOrden, sinOrden: a.sinOrden + c.sinOrden,
      futuro: a.futuro + c.futuro, porEntregar: a.porEntregar + c.porEntregar,
    }),
    { acordado: 0, entregado: 0, conOrden: 0, sinOrden: 0, futuro: 0, porEntregar: 0 }
  );

  const COLS = [
    { header: "Cliente", valor: (c) => c.nombre },
    { header: "Teléfono", valor: (c) => c.telefono },
    { header: "Acordado", valor: (c) => c.acordado },
    { header: "Entregado", valor: (c) => c.entregado },
    { header: "Por entregar", valor: (c) => c.porEntregar },
    { header: "Con orden", valor: (c) => c.conOrden },
    { header: "Sin orden", valor: (c) => c.sinOrden },
    { header: "A futuro", valor: (c) => c.futuro },
    { header: "Próximo nacimiento", valor: (c) => (c.proxima ? textoClave(c.proxima) : "") },
  ];

  const excel = () =>
    exportarTablaExcel({
      filas: visibles,
      columnas: COLS.map((col) => ({ header: col.header, valor: col.valor })),
      nombreHoja: "Por cliente",
      nombreArchivo: "pollitos-por-cliente",
    });

  const imprimir = () => {
    const filasHtml = visibles
      .map(
        (c) => `<tr><td>${escapeHtml(c.nombre)}</td>${COLS.slice(2, 8)
          .map((col) => `<td class="n">${formatearNumero(col.valor(c))}</td>`)
          .join("")}<td>${c.proxima ? textoClave(c.proxima) : ""}</td></tr>`
      )
      .join("");
    imprimirHtml(`<!DOCTYPE html><html lang="es"><head><meta charset="UTF-8"><title>Pollitos por cliente</title>
<style>
  @page { size: A4 landscape; margin: 10mm; }
  body { font-family: Arial, sans-serif; font-size: 11px; color: #222; }
  h1 { font-size: 16px; margin: 0 0 8px; }
  table { width: 100%; border-collapse: collapse; }
  th, td { border: 1px solid #ccc; padding: 4px 6px; }
  th { background: #f1f1f1; text-align: left; }
  .n { text-align: right; }
  tfoot td { font-weight: 700; background: #fafafa; }
</style></head><body>
<h1>Pollitos asignados por cliente</h1>
<table><thead><tr>${COLS.filter((c) => c.header !== "Teléfono").map((c) => `<th>${c.header}</th>`).join("")}</tr></thead>
<tbody>${filasHtml}</tbody>
<tfoot><tr><td>Total</td>${["acordado", "entregado", "porEntregar", "conOrden", "sinOrden", "futuro"]
      .map((k) => `<td class="n">${formatearNumero(tot[k])}</td>`).join("")}<td></td></tr></tfoot></table>
</body></html>`);
  };

  return (
    <div className="card shadow-sm border-top-0 rounded-top-0">
      <div className="card-header bg-white d-flex flex-wrap gap-2 align-items-center py-2">
        <input
          className="form-control form-control-sm"
          style={{ maxWidth: 260 }}
          placeholder="Buscar cliente (nombre o teléfono)…"
          value={busqueda}
          onChange={(e) => setBusqueda(e.target.value)}
        />
        <div className="form-check form-switch mb-0">
          <input className="form-check-input" type="checkbox" id="soloPend" checked={soloPendientes}
            onChange={(e) => setSoloPendientes(e.target.checked)} />
          <label className="form-check-label small" htmlFor="soloPend">Solo con pollitos por entregar</label>
        </div>
        <div className="ms-auto d-flex gap-2">
          <BotonExcel onClick={excel} disabled={visibles.length === 0} titulo="Descargar el resumen" />
          <button className="btn btn-outline-secondary btn-sm" onClick={imprimir} disabled={visibles.length === 0}>
            <i className="bi bi-printer me-1"></i>Imprimir
          </button>
        </div>
      </div>

      {visibles.length === 0 ? (
        <div className="card-body text-center text-muted py-5">
          <i className="bi bi-people fs-1 d-block mb-2"></i>
          No hay clientes con pollitos asignados en esta ventana.
        </div>
      ) : (
        <div className="table-responsive">
          <table className="table table-sm table-hover align-middle mb-0">
            <thead className="table-light">
              <tr className="small">
                <th>Cliente</th>
                <th className="text-end">Acordado</th>
                <th className="text-end">Entregado</th>
                <th className="text-end">Por entregar</th>
                <th className="text-end" title="Con orden de carga emitida, sin retirar">Con orden</th>
                <th className="text-end">Sin orden</th>
                <th className="text-end" title="Sobre cargas proyectadas">A futuro</th>
                <th>Próximo nacimiento</th>
              </tr>
            </thead>
            <tbody>
              {visibles.map((c) => (
                <React.Fragment key={c.id}>
                  <tr style={{ cursor: "pointer" }} onClick={() => setAbierto(abierto === c.id ? null : c.id)}>
                    <td>
                      <i className={`bi ${abierto === c.id ? "bi-chevron-down" : "bi-chevron-right"} me-1 text-muted`}></i>
                      <span className="fw-semibold">{c.nombre}</span>
                      {c.telefono && <span className="text-muted small"> · {c.telefono}</span>}
                    </td>
                    <td className="text-end">{formatearNumero(c.acordado)}</td>
                    <td className="text-end text-success">{c.entregado ? formatearNumero(c.entregado) : "-"}</td>
                    <td className="text-end fw-bold">{formatearNumero(c.porEntregar)}</td>
                    <td className="text-end">{c.conOrden ? formatearNumero(c.conOrden) : "-"}</td>
                    <td className="text-end">{c.sinOrden ? formatearNumero(c.sinOrden) : "-"}</td>
                    <td className="text-end text-muted">{c.futuro ? formatearNumero(c.futuro) : "-"}</td>
                    <td>{c.proxima ? textoClave(c.proxima) : "-"}</td>
                  </tr>
                  {abierto === c.id && (
                    <tr className="table-light">
                      <td colSpan={8} className="p-2">
                        <table className="table table-sm mb-0 small bg-white">
                          <thead>
                            <tr className="text-muted">
                              <th>Nacimiento</th>
                              <th className="text-end">Acordado</th>
                              <th className="text-end">Se llevó</th>
                              <th>Estado</th>
                              <th></th>
                            </tr>
                          </thead>
                          <tbody>
                            {c.detalle.map(({ fila, linea, entregado }) => {
                              const e = estadoLinea(linea);
                              return (
                                <tr key={linea._id}>
                                  <td>{textoClave(fila.claveNacimiento)}</td>
                                  <td className="text-end">{formatearNumero(linea.cantidad)}</td>
                                  <td className="text-end">{linea.estado === "entregada" ? formatearNumero(entregado) : "-"}</td>
                                  <td><span className={`badge ${e.clase}`}>{e.texto}</span></td>
                                  <td className="text-end">
                                    <button type="button" className="btn btn-link btn-sm p-0" onClick={() => onAbrirCarga(fila)}>
                                      ver la carga
                                    </button>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </td>
                    </tr>
                  )}
                </React.Fragment>
              ))}
            </tbody>
            <tfoot className="table-light fw-bold">
              <tr>
                <td>Total ({visibles.length} cliente{visibles.length === 1 ? "" : "s"})</td>
                <td className="text-end">{formatearNumero(tot.acordado)}</td>
                <td className="text-end">{formatearNumero(tot.entregado)}</td>
                <td className="text-end">{formatearNumero(tot.porEntregar)}</td>
                <td className="text-end">{formatearNumero(tot.conOrden)}</td>
                <td className="text-end">{formatearNumero(tot.sinOrden)}</td>
                <td className="text-end">{formatearNumero(tot.futuro)}</td>
                <td></td>
              </tr>
            </tfoot>
          </table>
        </div>
      )}
      <div className="card-footer bg-white small text-muted">
        Lo que entra en la ventana elegida arriba. "Entregado" es lo que el cliente se llevó.
      </div>
    </div>
  );
};

export default ResumenClientesPlan;
