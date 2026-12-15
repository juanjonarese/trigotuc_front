/**
 * Búsqueda "con include" mientras se escribe (2026-12-14, pedido del usuario).
 * Sin tildes ni mayúsculas, y cada palabra buscada tiene que aparecer en cualquier
 * parte (en cualquier orden): "perez jua" encuentra "JUAN PÉREZ".
 */
export const sinTildes = (s) =>
  String(s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

export const coincide = (texto, busqueda) => {
  const palabras = sinTildes(busqueda).trim().split(/\s+/).filter(Boolean);
  if (!palabras.length) return true;
  const t = sinTildes(texto);
  return palabras.every((p) => t.includes(p));
};
