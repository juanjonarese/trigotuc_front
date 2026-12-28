import Swal from "sweetalert2";
import { escapeHtml } from "../escapeHtml";
import { solicitarAutorizacionForratuc } from "../../services/api";

/**
 * Lo que necesita autorización del superadmin en Forratuc (2026-12-04): vender
 * en cuenta corriente a un cliente bloqueado (mora o tope) y cobrar con fecha
 * anterior a hoy. El back rebota con `codigo: "requiere_autorizacion"`:
 *   - al superadmin se le pregunta si lo autoriza y se reintenta con `autorizar: true`;
 *   - a los demás se les ofrece PEDIRLA (con motivo). Aceptada, vuelven a emitir:
 *     vale ese día y una sola vez.
 * Con `presupuesto` u `orden` (de carga del frigorífico; 2026-12-28) lo cargado viaja en el pedido y se emite solo al
 * aceptarlo; `alPedir` corre cuando quedó pedido (la pantalla se limpia).
 * Devuelve true si el error era ese (ya se avisó), false si es otro error.
 */
export const manejarAutorizacion = async (err, reintentar, { presupuesto, orden, alPedir } = {}) => {
  if (err?.codigo !== "requiere_autorizacion") return false;
  const a = err.autorizacion || {};
  if (a.puedeAutorizar) {
    const r = await Swal.fire({
      icon: "warning",
      title: "Necesita autorización",
      html: `${escapeHtml(a.detalle)}<br/><br/><strong>Sos superadmin:</strong> ¿lo autorizás igual?`,
      showCancelButton: true,
      confirmButtonText: "Autorizar y seguir",
      cancelButtonText: "No",
      confirmButtonColor: "#d97706",
    });
    if (r.isConfirmed) await reintentar({ autorizar: true });
    return true;
  }
  if (/Ya pediste la autorización/.test(a.detalle || "")) {
    await Swal.fire("Esperando la autorización", escapeHtml(a.detalle), "info");
    return true;
  }
  const r = await Swal.fire({
    icon: "warning",
    title: "Necesita autorización del superadmin",
    html: escapeHtml(a.detalle),
    input: "text",
    inputPlaceholder: "Por qué hay que autorizarlo (lo lee el superadmin)",
    inputValidator: (v) => (!v?.trim() ? "Escribí el motivo." : undefined),
    showCancelButton: true,
    confirmButtonText: "Pedir autorización",
    cancelButtonText: "Volver",
  });
  if (!r.isConfirmed) return true;
  try {
    await solicitarAutorizacionForratuc({
      tipo: a.tipo, cliente: a.cliente, motivo: r.value.trim(), detalle: a.detalle,
      importe: a.importe ?? undefined, fecha: a.fecha ?? undefined, presupuesto, orden,
    });
    alPedir?.();
    await Swal.fire("Autorización pedida", orden
      ? "Le llegó un aviso al superadmin. No hace falta que la vuelvas a cargar: cuando la acepte se emite sola y te aparece acá para bajar el PDF."
      : presupuesto
      ? "Le llegó un aviso al superadmin. No hace falta que lo vuelvas a cargar: cuando lo acepte se emite solo y te aparece acá para imprimirlo."
      : "Le llegó un aviso al superadmin. Cuando la acepte, volvé a emitir: vale hoy y una sola vez.", "info");
  } catch (e) {
    Swal.fire("Error", e.message || "No se pudo pedir la autorización.", "error");
  }
  return true;
};
