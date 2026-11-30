import React from "react";

/**
 * La tabla de tildes de un usuario (2026-11-30, pedido del usuario): una casilla
 * por pantalla de cada empresa y, debajo, las acciones clave de esa pantalla.
 * El catálogo y los tildes de cada rol vienen del back
 * (`GET /usuarios/permisos/catalogo`, utils/permisos.js): no se repiten acá.
 *
 * Muestra solo las empresas que el usuario tiene tildadas (y las Altas, que son
 * del grupo). Una acción se puede tildar solo con su pantalla tildada.
 */
const NOMBRE_EMPRESA = { grupo: "Del grupo", avicola: "Avícola", forratuc: "Forratuc" };

const TablaPermisos = ({ catalogo, rol, empresas = [], valor = [], onChange }) => {
  const secciones = (catalogo?.secciones || []).filter((s) => s.empresa === "grupo" || empresas.includes(s.empresa));
  const delRol = catalogo?.porRol?.[rol] || [];
  const set = new Set(valor);
  const igualAlRol = delRol.length === valor.length && delRol.every((c) => set.has(c));

  const poner = (nuevo) => onChange([...nuevo]);
  const toggleSeccion = (s) => {
    const n = new Set(set);
    if (n.has(s.clave)) {
      n.delete(s.clave);
      (s.acciones || []).forEach((a) => n.delete(a.clave)); // sin la pantalla, sus acciones no sirven
    } else n.add(s.clave);
    poner(n);
  };
  const toggleAccion = (a) => {
    const n = new Set(set);
    if (n.has(a.clave)) n.delete(a.clave); else n.add(a.clave);
    poner(n);
  };
  const visibles = secciones.flatMap((s) => [s.clave, ...(s.acciones || []).map((a) => a.clave)]);

  // Agrupado: empresa → bloque del menú → pantallas.
  const porEmpresa = [];
  for (const s of secciones) {
    let e = porEmpresa.find((x) => x.empresa === s.empresa);
    if (!e) porEmpresa.push((e = { empresa: s.empresa, grupos: [] }));
    let g = e.grupos.find((x) => x.grupo === s.grupo);
    if (!g) e.grupos.push((g = { grupo: s.grupo, secciones: [] }));
    g.secciones.push(s);
  }

  return (
    <div>
      <div className="d-flex flex-wrap align-items-center gap-2 mb-2">
        <span className={`badge ${igualAlRol ? "bg-secondary" : "bg-warning text-dark"}`}>
          {igualAlRol ? "Los de su rol" : "Personalizados"}
        </span>
        <div className="ms-auto d-flex gap-1">
          <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => poner(new Set([...valor, ...visibles]))}>
            Tildar todo
          </button>
          <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => poner(new Set(valor.filter((c) => !visibles.includes(c))))}>
            Destildar todo
          </button>
          <button type="button" className="btn btn-sm btn-outline-primary" disabled={igualAlRol} onClick={() => poner(new Set(delRol))}
            title="Volver a lo que trae el rol">
            <i className="bi bi-arrow-counterclockwise me-1"></i>Los del rol
          </button>
        </div>
      </div>

      <div className="border rounded" style={{ maxHeight: "48vh", overflowY: "auto" }}>
        {porEmpresa.map((e) => (
          <div key={e.empresa}>
            <div className="px-2 py-1 bg-light border-bottom fw-semibold small text-uppercase" style={{ position: "sticky", top: 0, zIndex: 1 }}>
              {NOMBRE_EMPRESA[e.empresa] || e.empresa}
            </div>
            {e.grupos.map((g) => (
              <div key={g.grupo} className="px-2 pt-2 pb-1 border-bottom">
                {e.grupos.length > 1 && <div className="small text-muted mb-1">{g.grupo}</div>}
                {g.secciones.map((s) => {
                  const tiene = set.has(s.clave);
                  return (
                    <div key={s.clave} className="mb-1">
                      <div className="form-check">
                        <input id={`perm-${s.clave}`} type="checkbox" className="form-check-input" checked={tiene} onChange={() => toggleSeccion(s)} />
                        <label htmlFor={`perm-${s.clave}`} className="form-check-label">{s.etiqueta}</label>
                      </div>
                      {(s.acciones || []).map((a) => (
                        <div key={a.clave} className="form-check ms-4">
                          <input id={`perm-${a.clave}`} type="checkbox" className="form-check-input" disabled={!tiene}
                            checked={tiene && set.has(a.clave)} onChange={() => toggleAccion(a)} />
                          <label htmlFor={`perm-${a.clave}`} className={`form-check-label small ${tiene ? "" : "text-muted"}`}>{a.etiqueta}</label>
                        </div>
                      ))}
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
        ))}
        {porEmpresa.length === 0 && <div className="p-3 text-muted small">Tildá al menos una empresa arriba.</div>}
      </div>
      <div className="form-text">
        Lo que se destilda, el usuario no lo ve en el menú y el sistema no se lo deja hacer. Usuarios, Actividad y lo que está en
        desarrollo siguen siendo solo del superadmin.
      </div>
    </div>
  );
};

export default TablaPermisos;
