/**
 * TODO EN MAYÚSCULAS (2026-12-14, pedido del usuario: "que se escriba siempre en
 * mayúsculas porque si no hay un entrevero"). Un solo listener para toda la app:
 * en la fase de captura del `input` (antes que el onChange de React, que lee
 * `target.value`) pasa a mayúsculas lo que se tipea en cualquier campo de texto o
 * textarea, manteniendo el cursor donde estaba.
 *
 * Quedan afuera:
 *  - los que no son de texto (número, fecha, mail, contraseña, url…);
 *  - por nombre/id: mail, contraseña, clave, url/web/link, CBU y alias;
 *  - todo lo que esté dentro de un elemento con `data-minusculas` (el login, el
 *    chat del asistente). Un campo nuevo que tenga que respetar minúsculas: ponerle
 *    `data-minusculas`.
 */
const TIPOS_TEXTO = new Set(["text", "search", ""]);
// "usuario" NO va (14/12): el nombre en Usuarios y el del chofer en Camiones se llaman
// `nombreUsuario` y tienen que ir en mayúsculas. El login queda afuera por su `data-minusculas`.
const NOMBRES_FUERA = /(e-?mail|correo|contrase|password|clave|url|web|link|cbu|alias)/i;

const vaEnMayusculas = (el) => {
  if (!el || el.readOnly || el.disabled) return false;
  if (el.tagName === "TEXTAREA") {
    // sigue
  } else if (el.tagName === "INPUT") {
    if (!TIPOS_TEXTO.has((el.getAttribute("type") || "").toLowerCase())) return false;
  } else return false;
  if (NOMBRES_FUERA.test(`${el.name || ""} ${el.id || ""} ${el.getAttribute("autocomplete") || ""}`)) return false;
  if (el.closest("[data-minusculas]")) return false;
  return true;
};

// ⚠️ El valor se escribe con el setter NATIVO del prototipo, no con `el.value = …`.
// React lleva un registro del último valor que vio (lo engancha en `el.value`):
// asignar `el.value` actualiza ese registro, y entonces React cree que no cambió
// nada y NO dispara el onChange (bug del 14/12: no filtraba ni guardaba mientras
// se escribía; recién al borrar una letra). Con el setter nativo el registro queda
// con el valor viejo y React ve el cambio.
const setterNativo = (el) =>
  Object.getOwnPropertyDescriptor(el.tagName === "TEXTAREA" ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype, "value").set;

export const instalarMayusculas = () => {
  if (typeof document === "undefined" || window.__mayusculas) return;
  window.__mayusculas = true;
  document.addEventListener("input", (e) => {
    const el = e.target;
    if (e.isComposing || !vaEnMayusculas(el)) return;
    const v = el.value;
    const M = v.toLocaleUpperCase("es-AR");
    if (M === v) return;
    const { selectionStart: a, selectionEnd: b } = el;
    setterNativo(el).call(el, M);
    try { if (a != null) el.setSelectionRange(a, b); } catch { /* algunos tipos no lo permiten */ }
  }, true);
};
