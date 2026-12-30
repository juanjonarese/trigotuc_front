import Swal from "sweetalert2";
import { escapeHtml } from "./escapeHtml";

// Emitir, editar o entregar pollitos sin stock (2026-12-30, pedido del usuario): el back
// avisa con "falta_stock"; confirmado, se hace igual y el stock queda en negativo.
// Devuelve null si no se confirmó.
export const conFaltaStock = async (accion, textoConfirmar) => {
  try {
    return await accion({});
  } catch (err) {
    if (err.codigo !== "falta_stock") throw err;
    const { isConfirmed } = await Swal.fire({
      icon: "warning",
      title: "No alcanza el stock",
      html: `${escapeHtml(err.message)}.<br><br>Si seguís, el stock puede quedar en <b>negativo</b> hasta el próximo nacimiento.`,
      showCancelButton: true,
      confirmButtonText: textoConfirmar,
      cancelButtonText: "Volver a revisar",
    });
    return isConfirmed ? accion({ confirmarFaltante: true }) : null;
  }
};
