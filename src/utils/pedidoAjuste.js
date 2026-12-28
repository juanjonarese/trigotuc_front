import Swal from "sweetalert2";
import { escapeHtml } from "./escapeHtml";

/**
 * Autorización de ajustes de stock (2026-12-14). Cuando quien ajusta no es el
 * superadmin, el back no aplica el ajuste: deja un PEDIDO (202,
 * `{ pendienteAutorizacion, solicitud }`) y se aplica cuando el superadmin lo
 * aprueba. Esto avisa y devuelve true; si fue un ajuste directo, devuelve false.
 */
// `que`: lo que queda pendiente ("El ajuste", "El pago"…).
export const avisarPedidoAjuste = async (respuesta, que = "El ajuste") => {
  if (!respuesta?.pendienteAutorizacion) return false;
  const n = respuesta.solicitud?.numero || "";
  await Swal.fire({
    icon: "info",
    title: `Pedido ${escapeHtml(n)} enviado`,
    html: `${escapeHtml(que)} quedó <strong>pendiente de autorización</strong>: se aplica cuando lo apruebe ${escapeHtml(respuesta.resuelve || "el Super Admin")}.`
      + "<br><span class=\"text-muted small\">Te llega el aviso cuando lo resuelva.</span>",
  });
  return true;
};

export const esSuperadmin = () => localStorage.getItem("rolUsuario") === "superadmin";
