import React from "react";
import { Navigate, useLocation } from "react-router-dom";
import { puedeEntrarARuta } from "../utils/empresas";
import { puedeAbrirRuta, entradaUsuario } from "../utils/permisos";

// Guarda de las rutas. Ocultar el ítem del sidebar no alcanza: la URL sigue
// siendo alcanzable desde una pestaña vieja, un favorito o el botón "atrás", y
// ahí la pantalla se abre y el back contesta 403 con un cartel feo.
//
// Desde el 2026-11-30 decide por los PERMISOS del usuario (utils/permisos.js),
// no por el rol: reemplazó a `MODULO_POR_ROL` (reproductoras / producción
// acotados a su módulo), que ahora sale solo de sus tildes.
const ProtectedRoute = ({ children, blockedEmails = [] }) => {
  const isAuthenticated = localStorage.getItem("isAuthenticated") === "true";
  const emailUsuario = localStorage.getItem("emailUsuario");
  const location = useLocation();

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  if (blockedEmails.length > 0 && blockedEmails.includes(emailUsuario)) {
    return <Navigate to="/dashboard" replace />;
  }

  // Multiempresa (2026-10-26): una ruta de una empresa que el usuario no tiene
  // lo devuelve a su inicio. El back corta con `requiereEmpresa`.
  // Permisos (2026-11-30): una pantalla que no tiene tildada, lo mismo.
  if (!puedeEntrarARuta(location.pathname) || !puedeAbrirRuta(location.pathname)) {
    const destino = entradaUsuario();
    // Sin adónde ir (ninguna pantalla tildada), no redirigir en círculo.
    if (destino === location.pathname) return <Navigate to="/sin-permisos" replace />;
    return <Navigate to={destino} replace />;
  }

  return children;
};

export default ProtectedRoute;
