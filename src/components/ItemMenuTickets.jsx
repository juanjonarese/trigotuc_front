import React, { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { contarTickets } from "../services/api";
import { cadaTanto } from "../utils/sondeo";
import { EVENTO_TICKETS } from "../utils/tickets";

// Tickets en el menú (2026-12-30), con el numerito: al superadmin, los que esperan
// su respuesta; a los demás, los suyos con algo sin leer.
const ItemMenuTickets = () => {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [cantidad, setCantidad] = useState(0);
  useEffect(() => {
    let vigente = true;
    const leer = () => contarTickets().then((r) => vigente && setCantidad(r.cantidad || 0)).catch(() => {});
    leer();
    window.addEventListener(EVENTO_TICKETS, leer);
    const parar = cadaTanto(leer, 120000);
    return () => { vigente = false; window.removeEventListener(EVENTO_TICKETS, leer); parar(); };
  }, []);
  return (
    <a
      href="#"
      className={`nav-link d-flex align-items-center gap-2 mb-2 rounded ${pathname === "/tickets" ? "text-white" : "text-white-50"}`}
      onClick={(e) => { e.preventDefault(); navigate("/tickets"); }}
    >
      <i className="bi bi-chat-left-text fs-5"></i>
      <span>Tickets</span>
      {cantidad > 0 && <span className="badge rounded-pill bg-warning text-dark ms-auto" title="Tickets para ver">{cantidad}</span>}
    </a>
  );
};

export default ItemMenuTickets;
