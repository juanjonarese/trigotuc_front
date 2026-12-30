import React, { useState, useEffect, useCallback } from "react";
import { useSearchParams } from "react-router-dom";
import Swal from "sweetalert2";
import Layout from "../components/Layout";
import { formatearFechaLocal, formatearHoraLocal } from "../utils/dateUtils";
import {
  obtenerConstantesTickets, obtenerTickets, obtenerTicket, crearTicket, responderTicket, finalizarTicket, reabrirTicket,
} from "../services/api";
import { nombreEmpresa, colorEmpresa } from "../utils/empresas";
import { TIPO_TICKET, estadoTicket, avisarCambioTickets } from "../utils/tickets";

/**
 * Tickets (2026-12-30, pedido del usuario): el registro de los cambios, errores y
 * consultas del cliente. Cada uno dice de qué empresa y sección es, lleva la
 * conversación, se finaliza y se reabre. El que atiende es el desarrollador
 * (sin uno cargado, el superadmin).
 *
 * Lo que se escribe acá respeta minúsculas (`data-minusculas`): es una charla, no un dato.
 */
const fechaHora = (f) => `${formatearFechaLocal(f)} ${formatearHoraLocal(f)}`;
const avisarError = (e) => Swal.fire("Error", e.message || "No se pudo completar la operación.", "error");
const sinTildes = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

const BadgeEmpresa = ({ clave }) => (
  <span className="badge" style={{ background: colorEmpresa(clave), color: "#212529" }}>{nombreEmpresa(clave)}</span>
);
const BadgeTipo = ({ tipo }) => <span className={`badge ${TIPO_TICKET[tipo]?.clase}`}>{TIPO_TICKET[tipo]?.etiqueta || tipo}</span>;
const BadgeEstado = ({ ticket, atiende }) => {
  const e = estadoTicket(ticket, atiende);
  return <span className={`badge ${e.clase}`}>{e.etiqueta}</span>;
};
const nombreSeccion = (t) => [t.seccionGrupo, t.seccionNombre].filter((x, i, l) => x && l.indexOf(x) === i && t.seccion !== "otro").join(" → ") || t.seccionNombre;

const Ventana = ({ titulo, onCerrar, children, pie, ancho = "modal-lg" }) => (
  <div className="modal show d-block" tabIndex="-1" style={{ background: "rgba(0,0,0,.5)" }} data-minusculas>
    <div className={`modal-dialog modal-dialog-scrollable ${ancho}`}>
      <div className="modal-content">
        <div className="modal-header">
          <h5 className="modal-title">{titulo}</h5>
          <button type="button" className="btn-close" aria-label="Cerrar" onClick={onCerrar}></button>
        </div>
        <div className="modal-body">{children}</div>
        <div className="modal-footer">{pie}</div>
      </div>
    </div>
  </div>
);

const NuevoTicket = ({ constantes, onCerrar, onCreado }) => {
  const { empresas, secciones, tipos } = constantes;
  const [datos, setDatos] = useState({ empresa: empresas.length === 1 ? empresas[0] : "", seccion: "", tipo: "", titulo: "", detalle: "" });
  const [guardando, setGuardando] = useState(false);
  const poner = (campo, valor) =>
    setDatos((d) => ({ ...d, [campo]: valor, ...(campo === "empresa" ? { seccion: "" } : {}) }));
  // Las de la empresa elegida, agrupadas como en el menú, y las del grupo.
  const grupos = {};
  for (const s of secciones.filter((x) => datos.empresa && ["grupo", datos.empresa].includes(x.empresa))) {
    (grupos[s.grupo] = grupos[s.grupo] || []).push(s);
  }
  const completo = datos.empresa && datos.seccion && datos.tipo && datos.titulo.trim() && datos.detalle.trim();
  const guardar = async () => {
    setGuardando(true);
    try {
      onCreado(await crearTicket(datos));
    } catch (e) {
      avisarError(e);
      setGuardando(false);
    }
  };
  return (
    <Ventana
      titulo="Nuevo ticket" ancho="modal-alta" onCerrar={onCerrar}
      pie={<>
        <button className="btn btn-secondary" onClick={onCerrar}>Cancelar</button>
        <button className="btn btn-primary" disabled={!completo || guardando} onClick={guardar}>{guardando ? "Guardando…" : "Crear ticket"}</button>
      </>}
    >
      <div className="row g-3">
        <div className="col-sm-5">
          <label className="form-label" htmlFor="tk-empresa">Empresa</label>
          <select id="tk-empresa" className="form-select" value={datos.empresa} onChange={(e) => poner("empresa", e.target.value)}>
            <option value="">Elegir…</option>
            {empresas.map((c) => <option key={c} value={c}>{nombreEmpresa(c)}</option>)}
          </select>
        </div>
        <div className="col-sm-7">
          <label className="form-label" htmlFor="tk-seccion">Sección</label>
          <select id="tk-seccion" className="form-select" value={datos.seccion} disabled={!datos.empresa} onChange={(e) => poner("seccion", e.target.value)}>
            <option value="">{datos.empresa ? "Elegir…" : "Primero la empresa"}</option>
            {Object.entries(grupos).map(([g, lista]) => (
              <optgroup key={g} label={g}>
                {lista.map((s) => <option key={s.clave} value={s.clave}>{s.etiqueta}</option>)}
              </optgroup>
            ))}
          </select>
        </div>
        <div className="col-12">
          <div className="btn-group w-100" role="group" aria-label="Qué es">
            {tipos.map((t) => (
              <button key={t.key} type="button" className={`btn ${datos.tipo === t.key ? "btn-primary" : "btn-outline-primary"}`}
                aria-pressed={datos.tipo === t.key} onClick={() => poner("tipo", t.key)}>{t.etiqueta}</button>
            ))}
          </div>
        </div>
        <div className="col-12">
          <label className="form-label" htmlFor="tk-titulo">Título</label>
          <input id="tk-titulo" className="form-control" maxLength={120} value={datos.titulo} onChange={(e) => poner("titulo", e.target.value)} />
        </div>
        <div className="col-12">
          <label className="form-label" htmlFor="tk-detalle">Qué necesitás</label>
          <textarea id="tk-detalle" className="form-control" rows={7} maxLength={5000} value={datos.detalle} onChange={(e) => poner("detalle", e.target.value)}
            placeholder="Contalo con un ejemplo: número de comprobante, cliente, fecha, qué salió y qué tendría que salir." />
        </div>
      </div>
    </Ventana>
  );
};

const HITO = {
  finalizado: { icono: "bi-check-circle-fill text-success", texto: "finalizó el ticket" },
  reabierto: { icono: "bi-arrow-counterclockwise text-danger", texto: "reabrió el ticket" },
};
const Mensaje = ({ m }) => (
  <div className={`border rounded p-2 mb-2 ${m.soporte ? "bg-info-subtle ms-4" : "bg-light me-4"}`}>
    <div className="small text-muted">
      {HITO[m.tipo] && <i className={`bi ${HITO[m.tipo].icono} me-1`}></i>}
      <span className="fw-semibold">{m.porNombre}</span> {HITO[m.tipo]?.texto} · {fechaHora(m.en)}
    </div>
    {m.texto && <div style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{m.texto}</div>}
  </div>
);

const DetalleTicket = ({ id, atiende, puedeFinalizar, onCerrar, onCambio }) => {
  const [t, setT] = useState(null);
  const [texto, setTexto] = useState("");
  const [ocupado, setOcupado] = useState(false);
  useEffect(() => {
    let vigente = true;
    obtenerTicket(id)
      .then((r) => { if (vigente) { setT(r); onCambio(); } })
      .catch((e) => { if (vigente) { avisarError(e); onCerrar(); } });
    return () => { vigente = false; };
  }, [id, onCambio, onCerrar]);

  const hacer = async (accion) => {
    setOcupado(true);
    try {
      setT(await accion(id, texto));
      setTexto("");
      onCambio();
    } catch (e) {
      avisarError(e);
    } finally {
      setOcupado(false);
    }
  };
  const abierto = t?.estado === "abierto";
  return (
    <Ventana
      titulo={t ? `${t.numero} — ${t.titulo}` : "Ticket"} onCerrar={onCerrar}
      pie={t && (
        <div className="w-100 m-0">
          <textarea className="form-control mb-2" rows={3} maxLength={5000} value={texto} onChange={(e) => setTexto(e.target.value)}
            aria-label={abierto ? "Respuesta" : "Motivo para reabrir"}
            placeholder={abierto ? "Escribí una respuesta…" : "Para reabrirlo, contá qué faltó o qué se entendió mal…"} />
          <div className="d-flex justify-content-end gap-2">
            {abierto && puedeFinalizar && (
              <button className="btn btn-success" disabled={ocupado} onClick={() => hacer(finalizarTicket)}
                title="Lo que escribiste queda como comentario final">
                <i className="bi bi-check-circle me-1"></i>{texto.trim() ? "Responder y finalizar" : "Finalizar"}
              </button>
            )}
            {abierto
              ? <button className="btn btn-primary" disabled={ocupado || !texto.trim()} onClick={() => hacer(responderTicket)}><i className="bi bi-send me-1"></i>Responder</button>
              : <button className="btn btn-warning" disabled={ocupado || !texto.trim()} onClick={() => hacer(reabrirTicket)}><i className="bi bi-arrow-counterclockwise me-1"></i>Reabrir</button>}
          </div>
        </div>
      )}
    >
      {!t ? (
        <div className="text-center py-4"><div className="spinner-border text-primary" role="status"></div></div>
      ) : (
        <>
          <div className="d-flex flex-wrap align-items-center gap-2 mb-3">
            <BadgeEmpresa clave={t.empresa} /><BadgeTipo tipo={t.tipo} /><BadgeEstado ticket={t} atiende={atiende} />
            <span className="small text-muted">{nombreSeccion(t)}</span>
          </div>
          <Mensaje m={{ porNombre: t.creadoPorNombre, en: t.createdAt, texto: t.detalle }} />
          {t.mensajes.map((m) => <Mensaje key={m._id} m={m} />)}
        </>
      )}
    </Ventana>
  );
};

const TicketsPage = () => {
  const [constantes, setConstantes] = useState(null);
  const [tickets, setTickets] = useState(null);
  const [solapa, setSolapa] = useState("abierto");
  const [filtros, setFiltros] = useState({ empresa: "", seccion: "", tipo: "", texto: "" });
  const [creando, setCreando] = useState(false);
  // El ticket abierto va en la dirección (?ticket=): así entra directo desde la notificación.
  const [params, setParams] = useSearchParams();
  const elegido = params.get("ticket");
  const cerrar = useCallback(() => setParams({}, { replace: true }), [setParams]);

  const cargar = useCallback(async () => {
    try {
      setTickets(await obtenerTickets());
      avisarCambioTickets();
    } catch (e) {
      setTickets((t) => t || []);
      avisarError(e);
    }
  }, []);
  useEffect(() => {
    let vigente = true;
    Promise.all([obtenerConstantesTickets(), obtenerTickets()])
      .then(([c, l]) => { if (vigente) { setConstantes(c); setTickets(l); } })
      .catch((e) => { if (vigente) { setTickets([]); avisarError(e); } });
    return () => { vigente = false; };
  }, []);

  const atiende = !!constantes?.atiende;
  const varios = !!constantes?.veTodos;
  const lista = tickets || [];
  const poner = (campo, valor) => setFiltros((f) => ({ ...f, [campo]: valor, ...(campo === "empresa" ? { seccion: "" } : {}) }));
  const deEmpresa = lista.filter((t) => !filtros.empresa || t.empresa === filtros.empresa);
  // Solo las secciones que tienen algún ticket.
  const secciones = [...new Map(deEmpresa.map((t) => [t.seccion, nombreSeccion(t)]))].sort((a, b) => a[1].localeCompare(b[1]));
  const buscado = sinTildes(filtros.texto.trim());
  const filtrados = deEmpresa.filter((t) =>
    (!filtros.seccion || t.seccion === filtros.seccion) &&
    (!filtros.tipo || t.tipo === filtros.tipo) &&
    (!buscado || sinTildes(`${t.numero} ${t.titulo} ${t.detalle} ${t.creadoPorNombre}`).includes(buscado)));
  const visibles = filtrados.filter((t) => t.estado === solapa);
  const cuantos = (estado) => filtrados.filter((t) => t.estado === estado).length;

  return (
    <Layout>
      <div className="container-fluid" data-minusculas>
        <div className="d-flex flex-wrap justify-content-between align-items-center mb-3 gap-2">
          <div>
            <h1 className="h3 mb-0"><i className="bi bi-chat-left-text me-2"></i>Tickets</h1>
            <p className="text-muted small mb-0">Pedidos de cambios, errores y consultas sobre el sistema.</p>
          </div>
          <div className="d-flex gap-2">
            <button className="btn btn-outline-secondary" onClick={cargar} title="Actualizar"><i className="bi bi-arrow-clockwise"></i></button>
            <button className="btn btn-primary" disabled={!constantes} onClick={() => setCreando(true)}><i className="bi bi-plus-lg me-1"></i>Nuevo ticket</button>
          </div>
        </div>

        <ul className="nav nav-tabs mb-3">
          {[["abierto", "Abiertos"], ["finalizado", "Finalizados"]].map(([clave, texto]) => (
            <li key={clave} className="nav-item">
              <button className={`nav-link ${solapa === clave ? "active" : ""}`} onClick={() => setSolapa(clave)}>{texto} ({cuantos(clave)})</button>
            </li>
          ))}
        </ul>

        <div className="row g-2 mb-3">
          {constantes?.empresas.length > 1 && (
            <div className="col-6 col-md-2">
              <select className="form-select" aria-label="Empresa" value={filtros.empresa} onChange={(e) => poner("empresa", e.target.value)}>
                <option value="">Todas las empresas</option>
                {constantes.empresas.map((c) => <option key={c} value={c}>{nombreEmpresa(c)}</option>)}
              </select>
            </div>
          )}
          <div className="col-6 col-md-3">
            <select className="form-select" aria-label="Sección" value={filtros.seccion} onChange={(e) => poner("seccion", e.target.value)}>
              <option value="">Todas las secciones</option>
              {secciones.map(([clave, nombre]) => <option key={clave} value={clave}>{nombre}</option>)}
            </select>
          </div>
          <div className="col-6 col-md-2">
            <select className="form-select" aria-label="Tipo" value={filtros.tipo} onChange={(e) => poner("tipo", e.target.value)}>
              <option value="">Todos los tipos</option>
              {Object.entries(TIPO_TICKET).map(([clave, t]) => <option key={clave} value={clave}>{t.etiqueta}</option>)}
            </select>
          </div>
          <div className="col">
            <input type="search" className="form-control" placeholder="Buscar por número, texto o quién lo pidió" value={filtros.texto} onChange={(e) => poner("texto", e.target.value)} />
          </div>
        </div>

        {!tickets ? (
          <div className="text-center py-5"><div className="spinner-border text-primary" role="status"></div></div>
        ) : !visibles.length ? (
          <p className="text-muted text-center py-4">No hay tickets {solapa === "abierto" ? "abiertos" : "finalizados"}{lista.length ? " con esos filtros" : ""}.</p>
        ) : (
          <div className="card shadow-sm">
            <div className="table-responsive">
              <table className="table table-hover align-middle mb-0">
                <thead className="table-light">
                  <tr><th>Ticket</th><th>Empresa y sección</th><th>Pedido</th>{varios && <th>Lo pidió</th>}<th>Último movimiento</th><th>Estado</th></tr>
                </thead>
                <tbody>
                  {visibles.map((t) => (
                    <tr key={t._id} role="button" onClick={() => setParams({ ticket: t._id })}>
                      <td className="text-nowrap">
                        <button className="btn btn-link p-0 fw-semibold text-decoration-none">{t.numero}</button>
                        <div className="small text-muted">{formatearFechaLocal(t.createdAt)}</div>
                      </td>
                      <td><BadgeEmpresa clave={t.empresa} /><div className="small">{nombreSeccion(t)}</div></td>
                      <td style={{ overflowWrap: "anywhere" }}>
                        <BadgeTipo tipo={t.tipo} /> <span className={t.novedadAutor && !atiende ? "fw-bold" : ""}>{t.titulo}</span>
                        {t.vecesReabierto > 0 && <span className="badge bg-danger-subtle text-danger-emphasis ms-1">Reabierto{t.vecesReabierto > 1 ? ` ${t.vecesReabierto} veces` : ""}</span>}
                      </td>
                      {varios && <td>{t.creadoPorNombre}</td>}
                      <td className="small text-nowrap">{fechaHora(t.ultimoMovimiento)}</td>
                      <td><BadgeEstado ticket={t} atiende={atiende} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {creando && (
        <NuevoTicket constantes={constantes} onCerrar={() => setCreando(false)}
          onCreado={(t) => {
            setCreando(false);
            setSolapa("abierto");
            cargar();
            Swal.fire({ icon: "success", title: `Ticket ${t.numero} creado`, timer: 1500, showConfirmButton: false });
          }} />
      )}
      {elegido && constantes && <DetalleTicket key={elegido} id={elegido} atiende={atiende} puedeFinalizar={constantes.puedeFinalizar} onCerrar={cerrar} onCambio={cargar} />}
    </Layout>
  );
};

export default TicketsPage;
