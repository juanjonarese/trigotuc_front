// Tickets (2026-12-30): lo que comparten la pantalla y el menú.
export const EVENTO_TICKETS = "tickets-cambiaron";
export const avisarCambioTickets = () => window.dispatchEvent(new Event(EVENTO_TICKETS));

export const TIPO_TICKET = {
  error: { etiqueta: "Error", clase: "bg-danger" },
  cambio: { etiqueta: "Cambio", clase: "bg-primary" },
  consulta: { etiqueta: "Consulta", clase: "bg-secondary" },
};

// Cómo se lee el estado según quién mira: el que atiende o el que pidió.
export const estadoTicket = (t, atiende) => {
  if (t.estado === "finalizado") return { etiqueta: "Finalizado", clase: "bg-success" };
  if (t.esperando === "soporte") return atiende
    ? { etiqueta: "Sin responder", clase: "bg-warning text-dark" }
    : { etiqueta: "Esperando respuesta", clase: "bg-light text-dark border" };
  return atiende
    ? { etiqueta: "Esperando al cliente", clase: "bg-light text-dark border" }
    : { etiqueta: "Respondido", clase: "bg-info text-dark" };
};
