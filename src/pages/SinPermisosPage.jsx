import React from "react";
import Layout from "../components/Layout";

// Un usuario sin ninguna pantalla tildada (2026-11-30): en vez de redirigirlo en
// círculo, se le explica qué pasa.
const SinPermisosPage = () => (
  <Layout>
    <div className="container py-5 text-center" style={{ maxWidth: 520 }}>
      <i className="bi bi-shield-lock fs-1 text-secondary"></i>
      <h4 className="mt-3">Todavía no tenés pantallas habilitadas</h4>
      <p className="text-muted">
        Tu usuario no tiene ninguna sección tildada en esta empresa. Pedile al superadmin que te dé acceso
        desde <strong>Altas → Usuarios</strong>.
      </p>
    </div>
  </Layout>
);

export default SinPermisosPage;
