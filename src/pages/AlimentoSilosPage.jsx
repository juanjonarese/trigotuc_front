import React, { useState, useEffect, useCallback } from "react";
import Layout from "../components/Layout";
import {
  obtenerConstantesAlimento,
  obtenerStockSilos,
  ajustarSilo,
  editarAjusteSilo,
  eliminarAjusteSilo,
  deshacerRecepcionAlimento,
  obtenerAjustesSilo,
  obtenerEnviosAlimento,
  transferirAlimentoSilo,
  editarTransferenciaSilo,
  eliminarTransferenciaSilo,
  obtenerTransferenciasSilo,
} from "../services/api";
import RecepcionAlimentoModal from "../components/RecepcionAlimentoModal";
import { formatearFechaLocal, obtenerFechaHoy, ajustarFechaParaGuardar } from "../utils/dateUtils";
import Swal from "sweetalert2";
import { avisarPedidoAjuste, esSuperadmin } from "../utils/pedidoAjuste";

const fmt = (n) =>
  n != null ? new Intl.NumberFormat("es-AR", { maximumFractionDigits: 2 }).format(n) : "—";

/**
 * Stock de alimento en los silos, y su ajuste contra el recuento real.
 *
 * ⚠️ El saldo que muestra esta pantalla es una ESTIMACIÓN: lo que entró se pesa,
 * pero el consumo se declara por semana. Por eso existe el ajuste — y por eso la
 * pantalla lo dice en voz alta en vez de mostrar el número como si fuera exacto.
 *
 * Desde el 2026-09-30 la RECEPCIÓN vive acá (antes era su propia página): el
 * alimento se recibe donde están los silos, y lo que se pesa al camión es lo que
 * entra. Las diferencias contra lo despachado quedan en el historial de abajo.
 *
 * Desde el 2026-11-21 la usa también la Granja de engorde (/granja/silos), con
 * sus dos establecimientos (Cañete y Los Pinos): `destinos` dice cuáles muestra
 * y, si son varios, arriba se elige. Reproductoras sigue en /alimento/silos.
 */
const AlimentoSilosPage = ({ destinos = ["reproductoras"] }) => {
  const [destino, setDestino] = useState(destinos[0]);
  const [constantes, setConstantes] = useState(null);
  const [stock, setStock] = useState(null);
  const [ajustes, setAjustes] = useState([]);
  const [enViaje, setEnViaje] = useState([]);
  const [recibidos, setRecibidos] = useState([]);
  const [loading, setLoading] = useState(true);
  const [ajustando, setAjustando] = useState(null); // { silo, tipo?, kgSistema }
  const [recibiendo, setRecibiendo] = useState(null); // envío abierto para recibir
  const [transferencias, setTransferencias] = useState([]);
  const [transfiriendo, setTransfiriendo] = useState(null); // { siloOrigen?, tipo? } o { transferencia }

  const cargar = useCallback(async () => {
    setLoading(true);
    try {
      const [cons, st, aj, viaje, rec, trs] = await Promise.all([
        obtenerConstantesAlimento(),
        obtenerStockSilos(destino),
        obtenerAjustesSilo({ destino, limite: 30 }),
        obtenerEnviosAlimento({ destino, estado: "en_viaje" }),
        obtenerEnviosAlimento({ destino, estado: "aceptado", limite: 30 }),
        obtenerTransferenciasSilo({ destino, limite: 30 }),
      ]);
      setConstantes(cons);
      setStock(st);
      setAjustes(aj);
      setTransferencias(trs);
      setEnViaje(viaje);
      setRecibidos(rec);
    } catch (err) {
      Swal.fire("Error", err.message || "No se pudo cargar el stock de los silos.", "error");
    } finally {
      setLoading(false);
    }
  }, [destino]);

  useEffect(() => { cargar(); }, [cargar]);

  // ── Corregir / deshacer (2026-09-30) ─────────────────────────────────────
  // Solo el último ajuste de cada (silo, tipo) se puede tocar: la lista viene
  // del más nuevo al más viejo, así que es el primero que aparece de cada uno.
  const ultimosAjustes = new Set();
  {
    const vistos = new Set();
    for (const a of ajustes) {
      const k = `${a.silo}|${a.tipo}`;
      if (!vistos.has(k)) { vistos.add(k); ultimosAjustes.add(a._id); }
    }
  }

  const deshacerRecepcion = async (e) => {
    const { isConfirmed } = await Swal.fire({
      icon: "warning",
      title: `¿Deshacer la recepción de ${e.numero}?`,
      html:
        `Salen de los silos los <strong>${fmt(e.kgTotalesReales)} kg</strong> que entraron y el envío ` +
        `vuelve a <strong>Por recibir</strong>, para recibirlo de nuevo.` +
        `<br/><span class="text-muted">Solo se puede si todavía no se usó alimento de este envío.</span>`,
      showCancelButton: true,
      confirmButtonText: "Sí, deshacer",
      cancelButtonText: "Cancelar",
      confirmButtonColor: "#dc3545",
    });
    if (!isConfirmed) return;
    try {
      await deshacerRecepcionAlimento(e._id);
      await cargar();
      Swal.fire({ icon: "success", title: "Recepción deshecha", text: `${e.numero} quedó por recibir.`, timer: 2500, showConfirmButton: false });
    } catch (err) {
      Swal.fire("No se pudo deshacer", err.message, "error");
    }
  };

  const borrarAjuste = async (a) => {
    const { isConfirmed } = await Swal.fire({
      icon: "warning",
      title: "¿Borrar el ajuste?",
      html:
        `Silo ${a.silo}, ${etiquetaTipo(a.tipo)}: se deshacen sus ` +
        `<strong>${a.diferencia > 0 ? "+" : ""}${fmt(a.diferencia)} kg</strong> y el silo vuelve a lo que tenía antes.`,
      showCancelButton: true,
      confirmButtonText: "Sí, borrar",
      cancelButtonText: "Cancelar",
      confirmButtonColor: "#dc3545",
    });
    if (!isConfirmed) return;
    try {
      await eliminarAjusteSilo(a._id);
      await cargar();
      Swal.fire({ icon: "success", title: "Ajuste borrado", timer: 2000, showConfirmButton: false });
    } catch (err) {
      Swal.fire("No se pudo borrar", err.message, "error");
    }
  };

  const borrarTransferencia = async (t) => {
    const { isConfirmed } = await Swal.fire({
      icon: "warning",
      title: "¿Deshacer la transferencia?",
      html:
        `Los <strong>${fmt(t.kg)} kg</strong> de ${etiquetaTipo(t.tipo)} vuelven del silo ${t.siloDestino} ` +
        `al silo ${t.siloOrigen}.` +
        `<br/><span class="text-muted">Solo se puede si en el silo ${t.siloDestino} todavía no se usó nada de eso.</span>`,
      showCancelButton: true,
      confirmButtonText: "Sí, deshacer",
      cancelButtonText: "Cancelar",
      confirmButtonColor: "#dc3545",
    });
    if (!isConfirmed) return;
    try {
      await eliminarTransferenciaSilo(t._id);
      await cargar();
      Swal.fire({ icon: "success", title: "Transferencia deshecha", timer: 2000, showConfirmButton: false });
    } catch (err) {
      Swal.fire("No se pudo deshacer", err.message, "error");
    }
  };

  const tipos = constantes?.tipos || [];
  const etiquetaTipo = (key) => tipos.find((t) => t.key === key)?.etiqueta || key;

  return (
    <Layout>
      <div className="container-fluid py-3">
        <div className="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-3">
          <div>
            <h4 className="mb-0">
              <i className="bi bi-database me-2"></i>Silos — {stock?.etiquetaDestino || "Reproductoras"}
            </h4>
            <div className="text-muted small">
              Entra por la recepción (lo que se pesa acá), sale por el consumo semanal.
            </div>
            {destinos.length > 1 && (
              <div className="btn-group btn-group-sm mt-2" role="group">
                {destinos.map((d) => (
                  <button key={d} type="button" className={`btn ${destino === d ? "btn-primary" : "btn-outline-primary"}`}
                    onClick={() => setDestino(d)} disabled={loading}>
                    {(constantes?.destinos || []).find((x) => x.key === d)?.etiqueta || d}
                  </button>
                ))}
              </div>
            )}
          </div>
          <div className="d-flex gap-2">
            <button className="btn btn-outline-secondary" onClick={cargar} disabled={loading}>
              <i className="bi bi-arrow-clockwise me-1"></i>Actualizar
            </button>
            <button className="btn btn-info" onClick={() => setTransfiriendo({})}>
              <i className="bi bi-arrow-left-right me-1"></i>Transferir entre silos
            </button>
            <button className="btn btn-warning" onClick={() => setAjustando({})}>
              <i className="bi bi-sliders me-1"></i>Ajustar por recuento
            </button>
          </div>
        </div>

        {/* El número es estimativo y la pantalla lo dice: el consumo se declara,
            no se mide, así que el saldo se despega con el tiempo. */}
        <div className="alert alert-light border py-2 small">
          <i className="bi bi-info-circle me-1"></i>
          Estos kg son <strong>estimativos</strong>: lo que entró se pesó, pero el consumo
          se carga por semana. Cuando midas un silo, usá <strong>Ajustar por recuento</strong> y
          queda registrado quién lo ajustó y por qué.
        </div>

        {loading ? (
          <div className="card shadow-sm"><div className="card-body text-center text-muted py-5">
            <span className="spinner-border spinner-border-sm me-2"></span>Cargando…
          </div></div>
        ) : (
          <>
            {/* ── Por recibir: lo despachado que todavía no entró a los silos ── */}
            {enViaje.length > 0 && (
              <div className="card shadow-sm mb-3 border-warning">
                <div className="card-header bg-warning-subtle py-2 fw-semibold">
                  <i className="bi bi-truck me-1"></i>
                  Por recibir ({enViaje.length})
                </div>
                <div className="list-group list-group-flush">
                  {enViaje.map((e) => (
                    <div
                      key={e._id}
                      className="list-group-item d-flex flex-wrap justify-content-between align-items-center gap-2"
                    >
                      <div>
                        <div className="fw-semibold">
                          {e.numero}
                          <span className="text-muted fw-normal small">
                            {" "}· salió el {formatearFechaLocal(e.fechaEnvio)}
                            {e.numeroRemito && <> · remito {e.numeroRemito}</>}
                            {e.camion && <> · {e.camion.marca} {e.camion.patente}</>}
                          </span>
                        </div>
                        <div className="small text-muted">
                          {(e.lineas || [])
                            .map((l) =>
                              `${etiquetaTipo(l.tipo)} ` +
                              (l.presentacion === "bolsa"
                                ? `(${fmt(l.bolsas)} bolsas × ${fmt(l.kgPorBolsa)} kg)`
                                : `(${fmt(l.kg)} kg granel)`)
                            )
                            .join(" · ")}
                          {" — "}<strong>{fmt(e.kgTotales)} kg</strong> despachados
                        </div>
                      </div>
                      <button className="btn btn-success btn-sm" onClick={() => setRecibiendo(e)}>
                        <i className="bi bi-box-arrow-in-down me-1"></i>Recibir y pesar
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="card shadow-sm mb-3 border-primary">
              <div className="card-body d-flex flex-wrap justify-content-between align-items-center gap-2 py-2">
                <div>
                  <span className="text-muted small me-2">Total en los silos</span>
                  <span className="fs-4 fw-bold">{fmt(stock?.kgTotal)}</span>
                  <span className="text-muted small"> de {fmt(stock?.capacidadTotalKg)} kg</span>
                </div>
                <div className="text-muted small">
                  {(stock?.silos || []).length} silos de {fmt(stock?.silos?.[0]?.capacidadKg)} kg
                </div>
              </div>
            </div>

            {/* Un bloque por galpón (o pareja): cada galpón come solo de sus silos,
                así que es la unidad con la que se decide cuándo mandar más. */}
            <div className="row g-3 mb-3">
              {(stock?.grupos || []).map((g) => (
                <div className="col-12 col-lg-6" key={g.clave}>
                  <div className="card shadow-sm h-100">
                    <div className="card-header bg-white d-flex justify-content-between align-items-center py-2">
                      <span className="fw-bold">
                        <i className="bi bi-house me-1"></i>{g.nombre}
                      </span>
                      <span className="badge bg-primary">
                        {fmt(g.kg)} / {fmt(g.capacidadKg)} kg
                      </span>
                    </div>
                    <div className="card-body">
                      <div className="row g-2">
                        {(stock?.silos || [])
                          .filter((s) => g.silos.includes(s.silo))
                          .map((s) => {
                            const pct = s.capacidadKg ? Math.min(100, (s.kg / s.capacidadKg) * 100) : 0;
                            return (
                              <div className={g.silos.length > 1 ? "col-12 col-sm-6" : "col-12"} key={s.silo}>
                                <div className="border rounded p-2 h-100">
                                  <div className="d-flex justify-content-between align-items-baseline">
                                    <span className="fw-semibold small">{s.nombre}</span>
                                    <span className="small">
                                      <strong>{fmt(s.kg)}</strong>
                                      <span className="text-muted"> / {fmt(s.capacidadKg)} kg</span>
                                    </span>
                                  </div>
                                  <div className="progress my-1" style={{ height: 8 }}>
                                    <div
                                      className={`progress-bar ${pct >= 90 ? "bg-success" : pct <= 15 ? "bg-danger" : "bg-primary"}`}
                                      style={{ width: `${pct}%` }}
                                    ></div>
                                  </div>
                                  <div className="text-muted mb-1" style={{ fontSize: ".72rem" }}>
                                    libre {fmt(s.libreKg)} kg
                                  </div>
                                  {s.tipos.length === 0 ? (
                                    <div className="text-muted small">Vacío</div>
                                  ) : (
                                    s.tipos.map((t) => (
                                      <div
                                        key={t.tipo}
                                        className="d-flex justify-content-between align-items-center border-top py-1"
                                      >
                                        <div>
                                          <div className="small fw-semibold">{t.etiqueta}</div>
                                          <div className="text-muted" style={{ fontSize: ".72rem" }}>
                                            desde {formatearFechaLocal(t.desde)}
                                          </div>
                                        </div>
                                        <div className="text-end">
                                          <div className="fw-semibold small">{fmt(t.kg)} kg</div>
                                          <button
                                            className="btn btn-link btn-sm p-0 text-decoration-none me-2"
                                            style={{ fontSize: ".72rem" }}
                                            onClick={() => setTransfiriendo({ siloOrigen: s.silo, tipo: t.tipo })}
                                          >
                                            transferir
                                          </button>
                                          <button
                                            className="btn btn-link btn-sm p-0 text-decoration-none"
                                            style={{ fontSize: ".72rem" }}
                                            onClick={() => setAjustando({ silo: s.silo, tipo: t.tipo, kgSistema: t.kg })}
                                          >
                                            ajustar
                                          </button>
                                        </div>
                                      </div>
                                    ))
                                  )}
                                </div>
                              </div>
                            );
                          })}
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* ── Recepciones: lo despachado contra lo que se pesó acá ── */}
            <div className="card shadow-sm mb-3">
              <div className="card-header bg-white py-2 fw-semibold">
                Recepciones
              </div>
              <div className="card-body p-0">
                {recibidos.length === 0 ? (
                  <div className="p-4 text-center text-muted small">
                    Todavía no se recibió ningún envío.
                  </div>
                ) : (
                  <div className="table-responsive">
                    <table className="table table-sm align-middle mb-0">
                      <thead className="table-light">
                        <tr>
                          <th className="small">Recibido</th>
                          <th className="small">Envío</th>
                          <th className="small">Qué</th>
                          <th className="small text-end">Despachado</th>
                          <th className="small text-end">Pesado</th>
                          <th className="small text-end">Diferencia</th>
                          <th className="small">Motivo</th>
                          <th className="small">Quién</th>
                          <th></th>
                        </tr>
                      </thead>
                      <tbody>
                        {recibidos.map((e) => {
                          // Los recibidos antes del 2026-09-30 no tienen la diferencia
                          // guardada: se deriva para mostrarla igual.
                          const dif = e.diferenciaKg ?? (e.kgTotalesReales ?? 0) - (e.kgTotales ?? 0);
                          return (
                            <tr key={e._id}>
                              <td className="small">{formatearFechaLocal(e.fechaAcepta)}</td>
                              <td className="small fw-semibold">{e.numero}</td>
                              <td className="small">
                                {(e.lineas || []).map((l) => (
                                  <div key={l._id}>
                                    {etiquetaTipo(l.tipo)}
                                    {l.reparto?.length ? (
                                      <span className="text-muted">
                                        {" → "}{l.reparto.map((t) => `silo ${t.silo}`).join(" + ")}
                                      </span>
                                    ) : null}
                                  </div>
                                ))}
                              </td>
                              <td className="small text-end text-muted">{fmt(e.kgTotales)}</td>
                              <td className="small text-end fw-semibold">{fmt(e.kgTotalesReales)}</td>
                              <td
                                className={`small text-end fw-semibold ${
                                  dif === 0 ? "text-muted" : dif < 0 ? "text-danger" : "text-success"
                                }`}
                              >
                                {dif === 0 ? "—" : `${dif > 0 ? "+" : ""}${fmt(dif)}`}
                              </td>
                              <td className="small">{e.motivoDiferencia || ""}</td>
                              <td className="small text-muted">{e.aceptadoPor?.nombreUsuario || "—"}</td>
                              <td className="text-end text-nowrap">
                                <button className="btn btn-sm btn-link p-0 me-2" title="Corregir la recepción"
                                  onClick={() => setRecibiendo(e)}>
                                  <i className="bi bi-pencil"></i>
                                </button>
                                <button className="btn btn-sm btn-link text-danger p-0" title="Deshacer la recepción"
                                  onClick={() => deshacerRecepcion(e)}>
                                  <i className="bi bi-arrow-counterclockwise"></i>
                                </button>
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

            {/* ── Transferencias: alimento que se pasó de un silo a otro ── */}
            <div className="card shadow-sm mb-3">
              <div className="card-header bg-white py-2 fw-semibold">
                Transferencias entre silos
              </div>
              <div className="card-body p-0">
                {transferencias.length === 0 ? (
                  <div className="p-4 text-center text-muted small">
                    Todavía no se pasó alimento de un silo a otro.
                  </div>
                ) : (
                  <div className="table-responsive">
                    <table className="table table-sm align-middle mb-0">
                      <thead className="table-light">
                        <tr>
                          <th className="small">Fecha</th>
                          <th className="small">De → a</th>
                          <th className="small">Tipo</th>
                          <th className="small text-end">Kg</th>
                          <th className="small">Motivo</th>
                          <th className="small">Quién</th>
                          <th></th>
                        </tr>
                      </thead>
                      <tbody>
                        {transferencias.map((t) => (
                          <tr key={t._id}>
                            <td className="small">{formatearFechaLocal(t.fecha)}</td>
                            <td className="small">
                              Silo {t.siloOrigen} <i className="bi bi-arrow-right"></i> Silo {t.siloDestino}
                            </td>
                            <td className="small">{etiquetaTipo(t.tipo)}</td>
                            <td className="small text-end fw-semibold">{fmt(t.kg)}</td>
                            <td className="small">{t.motivo || ""}</td>
                            <td className="small text-muted">{t.registradoPor?.nombreUsuario || "—"}</td>
                            <td className="text-end text-nowrap">
                              <button className="btn btn-sm btn-link p-0 me-2" title="Corregir la transferencia"
                                onClick={() => setTransfiriendo({ transferencia: t })}>
                                <i className="bi bi-pencil"></i>
                              </button>
                              <button className="btn btn-sm btn-link text-danger p-0" title="Deshacer la transferencia"
                                onClick={() => borrarTransferencia(t)}>
                                <i className="bi bi-arrow-counterclockwise"></i>
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>

            {/* ── Historial de ajustes: el rastro de las correcciones ── */}
            <div className="card shadow-sm">
              <div className="card-header bg-white py-2 fw-semibold">
                Ajustes registrados
              </div>
              <div className="card-body p-0">
                {ajustes.length === 0 ? (
                  <div className="p-4 text-center text-muted small">
                    Todavía no se ajustó ningún silo.
                  </div>
                ) : (
                  <div className="table-responsive">
                    <table className="table table-sm align-middle mb-0">
                      <thead className="table-light">
                        <tr>
                          <th className="small">Fecha</th>
                          <th className="small">Silo</th>
                          <th className="small">Tipo</th>
                          <th className="small text-end">Decía</th>
                          <th className="small text-end">Se contó</th>
                          <th className="small text-end">Diferencia</th>
                          <th className="small">Motivo</th>
                          <th className="small">Quién</th>
                          <th></th>
                        </tr>
                      </thead>
                      <tbody>
                        {ajustes.map((a) => (
                          <tr key={a._id}>
                            <td className="small">{formatearFechaLocal(a.fecha)}</td>
                            <td className="small">Silo {a.silo}</td>
                            <td className="small">{etiquetaTipo(a.tipo)}</td>
                            <td className="small text-end text-muted">{fmt(a.kgSistema)}</td>
                            <td className="small text-end fw-semibold">{fmt(a.kgReal)}</td>
                            <td className={`small text-end fw-semibold ${a.diferencia < 0 ? "text-danger" : "text-success"}`}>
                              {a.diferencia > 0 ? "+" : ""}{fmt(a.diferencia)}
                            </td>
                            <td className="small">{a.motivo}</td>
                            <td className="small text-muted">{a.registradoPor?.nombreUsuario || "—"}</td>
                            <td className="text-end text-nowrap">
                              {ultimosAjustes.has(a._id) ? (
                                <>
                                  {/* 14/12: corregir un ajuste cambia el stock: solo el superadmin
                                      (los demás piden un ajuste nuevo, que pasa por autorización). */}
                                  {esSuperadmin() && (
                                    <button className="btn btn-sm btn-link p-0 me-2" title="Corregir el ajuste"
                                      onClick={() => setAjustando({ ajuste: a })}>
                                      <i className="bi bi-pencil"></i>
                                    </button>
                                  )}
                                  <button className="btn btn-sm btn-link text-danger p-0" title="Borrar el ajuste"
                                    onClick={() => borrarAjuste(a)}>
                                    <i className="bi bi-trash"></i>
                                  </button>
                                </>
                              ) : (
                                <i className="bi bi-lock text-muted small"
                                  title="Hubo otro ajuste después de este en el mismo silo y tipo: solo se corrige el último"></i>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          </>
        )}
      </div>

      {ajustando && (
        <AjusteModal
          inicial={ajustando}
          silos={(constantes?.destinos || []).find((d) => d.key === destino)?.silos || []}
          destino={destino}
          tipos={tipos}
          stock={stock}
          onClose={() => setAjustando(null)}
          onHecho={async () => { setAjustando(null); await cargar(); }}
        />
      )}

      {transfiriendo && (
        <TransferenciaModal
          inicial={transfiriendo}
          silos={(constantes?.destinos || []).find((d) => d.key === destino)?.silos || []}
          destino={destino}
          tipos={tipos}
          stock={stock}
          onClose={() => setTransfiriendo(null)}
          onHecho={async () => { setTransfiriendo(null); await cargar(); }}
        />
      )}

      {recibiendo && (
        <RecepcionAlimentoModal
          envio={recibiendo}
          silos={(constantes?.destinos || []).find((d) => d.key === recibiendo.destino)?.silos || []}
          grupos={(constantes?.destinos || []).find((d) => d.key === recibiendo.destino)?.grupos || []}
          stock={stock}
          etiquetaTipo={etiquetaTipo}
          onClose={() => setRecibiendo(null)}
          onHecho={async () => { setRecibiendo(null); await cargar(); }}
        />
      )}
    </Layout>
  );
};

// ── Modal: ajuste por recuento ──────────────────────────────────────────────
// Se carga LO QUE SE MIDIÓ, no la diferencia: es más difícil equivocarse anotando
// un recuento que una corrección con signo. El sistema hace la resta.
const AjusteModal = ({ inicial, silos, destino, tipos, stock, onClose, onHecho }) => {
  // Con `inicial.ajuste` el modal CORRIGE ese ajuste (2026-09-30): silo y tipo
  // quedan fijos, y el back lo deshace antes de aplicar el recuento nuevo.
  const ajuste = inicial.ajuste || null;
  const edicion = !!ajuste;
  const [silo, setSilo] = useState(inicial.silo ? String(inicial.silo) : ajuste ? String(ajuste.silo) : "");
  const [tipo, setTipo] = useState(inicial.tipo || ajuste?.tipo || "");
  const [kgReal, setKgReal] = useState(edicion ? String(ajuste.kgReal) : "");
  const [motivo, setMotivo] = useState(edicion ? ajuste.motivo || "" : "");
  const [fecha, setFecha] = useState(
    edicion ? String(ajuste.fecha).split("T")[0] : obtenerFechaHoy()
  );
  const [saving, setSaving] = useState(false);

  // Lo que el sistema cree que hay de ese (silo, tipo), para mostrar la resta
  // antes de confirmar. Al corregir, sin el efecto de este mismo ajuste.
  const kgSistema = (() => {
    if (!silo || !tipo) return null;
    const s = (stock?.silos || []).find((x) => x.silo === Number(silo));
    const hoy = s?.tipos.find((t) => t.tipo === tipo)?.kg ?? 0;
    return edicion ? hoy - ajuste.diferencia : hoy;
  })();

  const real = Number(kgReal);
  const hayReal = kgReal !== "" && Number.isFinite(real) && real >= 0;
  const diferencia = hayReal && kgSistema != null ? real - kgSistema : null;
  const puedeGuardar = !!silo && !!tipo && hayReal && !!motivo.trim() && diferencia !== 0;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!puedeGuardar) return;
    setSaving(true);
    try {
      if (edicion) {
        await editarAjusteSilo(ajuste._id, {
          kgReal: real,
          motivo: motivo.trim(),
          fecha: ajustarFechaParaGuardar(fecha),
        });
      } else {
        const r = await ajustarSilo({
          destino,
          silo: Number(silo),
          tipo,
          kgReal: real,
          motivo: motivo.trim(),
          fecha: ajustarFechaParaGuardar(fecha),
        });
        // 14/12: si no es el superadmin, quedó como pedido de autorización.
        if (await avisarPedidoAjuste(r)) { await onHecho(); return; }
      }
      await onHecho();
      Swal.fire({
        icon: "success",
        title: edicion ? "Ajuste corregido" : "Silo ajustado",
        html:
          `Quedó en <strong>${fmt(real)} kg</strong>` +
          `<br/><span class="text-muted">${diferencia > 0 ? "+" : ""}${fmt(diferencia)} kg respecto de lo que decía el sistema.</span>`,
        timer: 3000,
        showConfirmButton: false,
      });
    } catch (err) {
      Swal.fire("Error", err.message || "No se pudo ajustar.", "error");
      setSaving(false);
    }
  };

  return (
    <>
      <div className="modal show d-block" tabIndex="-1">
        <div className="modal-dialog modal-dialog-centered modal-dialog-scrollable">
          <div className="modal-content">
            <div className="modal-header bg-warning py-2">
              <h5 className="modal-title fs-6">
                <i className="bi bi-sliders me-2"></i>{edicion ? "Corregir ajuste" : "Ajustar por recuento"}
              </h5>
              <button className="btn-close" onClick={onClose} disabled={saving}></button>
            </div>
            <form
              onSubmit={handleSubmit}
              className="d-flex flex-column flex-grow-1"
              style={{ minHeight: 0 }}
            >
              <div className="modal-body py-2">
                <p className="small text-muted">
                  Cargá <strong>los kg que medís</strong>, no la diferencia: el sistema hace la
                  resta contra lo que tenía calculado.
                </p>

                <div className="row g-2 mb-2">
                  <div className="col-6">
                    <label className="form-label fw-semibold small mb-1">Silo</label>
                    <select
                      className="form-select form-select-sm"
                      value={silo}
                      onChange={(e) => setSilo(e.target.value)}
                      disabled={saving || edicion}
                    >
                      <option value="">— Elegí —</option>
                      {silos.map((s) => (
                        <option key={s.numero} value={s.numero}>
                          {s.nombre} (galpón {(s.galpones || []).join(" y ")})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="col-6">
                    <label className="form-label fw-semibold small mb-1">Tipo de alimento</label>
                    <select
                      className="form-select form-select-sm"
                      value={tipo}
                      onChange={(e) => setTipo(e.target.value)}
                      disabled={saving || edicion}
                    >
                      <option value="">— Elegí —</option>
                      {tipos.filter((t) => t.activo !== false || t.key === tipo).map((t) => (
                        <option key={t.key} value={t.key}>{t.etiqueta}</option>
                      ))}
                    </select>
                  </div>
                </div>

                {kgSistema != null && (
                  <div className="alert alert-light border py-1 px-2 small mb-2">
                    {edicion ? "Sin este ajuste, el" : "El"} sistema tiene <strong>{fmt(kgSistema)} kg</strong> de eso en ese silo.
                  </div>
                )}

                <label className="form-label fw-semibold small mb-1">
                  ¿Cuántos kg contaste?
                </label>
                <input
                  type="number" min="0" step="0.1"
                  className="form-control form-control-sm mb-2"
                  value={kgReal}
                  onChange={(e) => setKgReal(e.target.value)}
                  disabled={saving || !silo || !tipo}
                  placeholder="0"
                />

                <label className="form-label fw-semibold small mb-1">Fecha del recuento</label>
                <input
                  type="date" className="form-control form-control-sm mb-2"
                  value={fecha} onChange={(e) => setFecha(e.target.value)}
                  disabled={saving} required
                />

                <label className="form-label fw-semibold small mb-1">
                  Por qué se ajusta <span className="text-danger">*</span>
                </label>
                <input
                  type="text" className="form-control form-control-sm"
                  value={motivo}
                  onChange={(e) => setMotivo(e.target.value)}
                  disabled={saving}
                  placeholder="Ej: medición con varilla"
                />
                <div className="form-text">
                  Es obligatorio: sin el motivo, después no se puede saber de dónde venía
                  el descuadre.
                </div>

                {diferencia != null && (
                  <div
                    className={`alert py-2 mt-3 mb-0 small ${
                      diferencia === 0 ? "alert-secondary" : diferencia < 0 ? "alert-danger" : "alert-success"
                    }`}
                  >
                    {diferencia === 0 ? (
                      "Es el mismo valor que ya tiene: no hay nada que ajustar."
                    ) : diferencia < 0 ? (
                      <>
                        Se van a <strong>dar de baja {fmt(Math.abs(diferencia))} kg</strong> que el
                        sistema tenía y no están.
                      </>
                    ) : (
                      <>
                        Se van a <strong>sumar {fmt(diferencia)} kg</strong> que aparecieron y el
                        sistema no tenía.
                      </>
                    )}
                  </div>
                )}

                <div className="alert alert-warning py-2 mt-2 mb-0 small">
                  <i className="bi bi-exclamation-triangle me-1"></i>
                  Un ajuste no se edita ni se borra. Si te equivocás, se hace otro.
                </div>
              </div>
              <div className="modal-footer py-2">
                <button type="button" className="btn btn-outline-secondary" onClick={onClose} disabled={saving}>
                  Cancelar
                </button>
                <button type="submit" className="btn btn-warning" disabled={saving || !puedeGuardar}>
                  {saving && <span className="spinner-border spinner-border-sm me-1"></span>}
                  <i className="bi bi-check2-circle me-1"></i>Registrar ajuste
                </button>
              </div>
            </form>
          </div>
        </div>
      </div>
      <div className="modal-backdrop show"></div>
    </>
  );
};

// ── Modal: transferencia entre silos (2026-10-01) ───────────────────────────
// Sale del silo de origen (lo más viejo primero) y entra al de destino arriba de
// lo que ya tenía. Con `inicial.transferencia` corrige esa transferencia: el back
// la deshace y la vuelve a aplicar.
const TransferenciaModal = ({ inicial, silos, destino, tipos, stock, onClose, onHecho }) => {
  const tr = inicial.transferencia || null;
  const edicion = !!tr;
  const [siloOrigen, setSiloOrigen] = useState(
    String(tr?.siloOrigen ?? inicial.siloOrigen ?? "")
  );
  const [siloDestino, setSiloDestino] = useState(String(tr?.siloDestino ?? ""));
  const [tipo, setTipo] = useState(tr?.tipo || inicial.tipo || "");
  const [kg, setKg] = useState(edicion ? String(tr.kg) : "");
  const [motivo, setMotivo] = useState(tr?.motivo || "");
  const [fecha, setFecha] = useState(edicion ? String(tr.fecha).split("T")[0] : obtenerFechaHoy());
  const [saving, setSaving] = useState(false);

  const siloDeStock = (n) => (stock?.silos || []).find((s) => s.silo === Number(n));

  // Al corregir, lo que esta misma transferencia movió vuelve a contarse donde
  // estaba: el back la deshace antes de aplicar la nueva.
  const mismaTr = (silo, t) => edicion && t === tr.tipo && Number(silo) === tr.siloOrigen;
  const kgDe = (silo, t) => {
    const hoy = siloDeStock(silo)?.tipos.find((x) => x.tipo === t)?.kg ?? 0;
    return hoy + (mismaTr(silo, t) ? tr.kg : 0);
  };

  // En el origen solo se ofrecen los tipos que tiene.
  const tiposOrigen = siloOrigen
    ? tipos.filter((t) => kgDe(siloOrigen, t.key) > 0 || (edicion && t.key === tr.tipo))
    : [];

  const disponible = siloOrigen && tipo ? kgDe(siloOrigen, tipo) : null;
  const libreDestino = (() => {
    if (!siloDestino) return null;
    let libre = siloDeStock(siloDestino)?.libreKg ?? 0;
    if (edicion && Number(siloDestino) === tr.siloDestino) libre += tr.kg;
    if (edicion && Number(siloDestino) === tr.siloOrigen) libre -= tr.kg;
    return libre;
  })();

  const n = Number(kg);
  const hayKg = kg !== "" && Number.isFinite(n) && n > 0;
  const pasaOrigen = hayKg && disponible != null && n > disponible + 0.001;
  const pasaDestino = hayKg && libreDestino != null && n > libreDestino + 0.001;
  const mismoSilo = siloOrigen && siloOrigen === siloDestino;
  const puedeGuardar =
    !!siloOrigen && !!siloDestino && !mismoSilo && !!tipo && hayKg && !pasaOrigen && !pasaDestino;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!puedeGuardar) return;
    setSaving(true);
    const data = {
      destino,
      siloOrigen: Number(siloOrigen),
      siloDestino: Number(siloDestino),
      tipo,
      kg: n,
      motivo: motivo.trim(),
      fecha: ajustarFechaParaGuardar(fecha),
    };
    try {
      if (edicion) await editarTransferenciaSilo(tr._id, data);
      else await transferirAlimentoSilo(data);
      await onHecho();
      Swal.fire({
        icon: "success",
        title: edicion ? "Transferencia corregida" : "Alimento transferido",
        html: `${fmt(n)} kg del silo ${siloOrigen} al silo ${siloDestino}.`,
        timer: 2500,
        showConfirmButton: false,
      });
    } catch (err) {
      Swal.fire("Error", err.message || "No se pudo transferir.", "error");
      setSaving(false);
    }
  };

  const opcionSilo = (s) => (
    <option key={s.numero} value={s.numero}>
      {s.nombre} (galpón {(s.galpones || []).join(" y ")}) — {fmt(siloDeStock(s.numero)?.kg ?? 0)} kg
    </option>
  );

  return (
    <>
      <div className="modal show d-block" tabIndex="-1">
        <div className="modal-dialog modal-dialog-centered modal-dialog-scrollable">
          <div className="modal-content">
            <div className="modal-header bg-info py-2">
              <h5 className="modal-title fs-6">
                <i className="bi bi-arrow-left-right me-2"></i>
                {edicion ? "Corregir transferencia" : "Transferir entre silos"}
              </h5>
              <button className="btn-close" onClick={onClose} disabled={saving}></button>
            </div>
            <form onSubmit={handleSubmit} className="d-flex flex-column flex-grow-1" style={{ minHeight: 0 }}>
              <div className="modal-body py-2">
                <p className="small text-muted">
                  Sale del silo de origen (lo más viejo primero) y entra al de destino, arriba de
                  lo que ya tiene. El total de los silos no cambia.
                </p>

                <div className="row g-2 mb-2">
                  <div className="col-6">
                    <label className="form-label fw-semibold small mb-1">De (origen)</label>
                    <select
                      className="form-select form-select-sm"
                      value={siloOrigen}
                      onChange={(e) => { setSiloOrigen(e.target.value); setTipo(""); }}
                      disabled={saving}
                    >
                      <option value="">— Elegí —</option>
                      {silos.map(opcionSilo)}
                    </select>
                  </div>
                  <div className="col-6">
                    <label className="form-label fw-semibold small mb-1">A (destino)</label>
                    <select
                      className="form-select form-select-sm"
                      value={siloDestino}
                      onChange={(e) => setSiloDestino(e.target.value)}
                      disabled={saving}
                    >
                      <option value="">— Elegí —</option>
                      {silos.filter((s) => String(s.numero) !== siloOrigen).map(opcionSilo)}
                    </select>
                  </div>
                </div>

                <label className="form-label fw-semibold small mb-1">Tipo de alimento</label>
                <select
                  className="form-select form-select-sm mb-2"
                  value={tipo}
                  onChange={(e) => setTipo(e.target.value)}
                  disabled={saving || !siloOrigen}
                >
                  <option value="">
                    {siloOrigen && tiposOrigen.length === 0 ? "— El silo está vacío —" : "— Elegí —"}
                  </option>
                  {tiposOrigen.map((t) => (
                    <option key={t.key} value={t.key}>
                      {t.etiqueta} ({fmt(kgDe(siloOrigen, t.key))} kg)
                    </option>
                  ))}
                </select>

                <label className="form-label fw-semibold small mb-1">¿Cuántos kg se pasaron?</label>
                <input
                  type="number" min="0" step="0.1"
                  className={`form-control form-control-sm ${pasaOrigen || pasaDestino ? "is-invalid" : ""}`}
                  value={kg}
                  onChange={(e) => setKg(e.target.value)}
                  disabled={saving || !tipo}
                  placeholder="0"
                />
                <div className="form-text mb-2">
                  {disponible != null && <>En el origen hay {fmt(disponible)} kg de eso. </>}
                  {libreDestino != null && <>Al destino le entran {fmt(libreDestino)} kg.</>}
                </div>
                {pasaOrigen && (
                  <div className="alert alert-danger py-1 px-2 small mb-2">
                    El origen no tiene tanto. Si en el silo hay más de lo que dice el sistema,
                    primero ajustalo por recuento.
                  </div>
                )}
                {pasaDestino && (
                  <div className="alert alert-danger py-1 px-2 small mb-2">
                    No entra en el silo de destino.
                  </div>
                )}

                <label className="form-label fw-semibold small mb-1">Fecha</label>
                <input
                  type="date" className="form-control form-control-sm mb-2"
                  value={fecha} onChange={(e) => setFecha(e.target.value)}
                  disabled={saving} required
                />

                <label className="form-label fw-semibold small mb-1">Motivo (opcional)</label>
                <input
                  type="text" className="form-control form-control-sm"
                  value={motivo}
                  onChange={(e) => setMotivo(e.target.value)}
                  disabled={saving}
                  placeholder="Ej: limpieza del silo"
                />
              </div>
              <div className="modal-footer py-2">
                <button type="button" className="btn btn-outline-secondary" onClick={onClose} disabled={saving}>
                  Cancelar
                </button>
                <button type="submit" className="btn btn-info" disabled={saving || !puedeGuardar}>
                  {saving && <span className="spinner-border spinner-border-sm me-1"></span>}
                  <i className="bi bi-check2-circle me-1"></i>
                  {edicion ? "Guardar corrección" : "Transferir"}
                </button>
              </div>
            </form>
          </div>
        </div>
      </div>
      <div className="modal-backdrop show"></div>
    </>
  );
};

export default AlimentoSilosPage;
