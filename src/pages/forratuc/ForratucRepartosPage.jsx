import React from "react";
import { useNavigate } from "react-router-dom";
import Layout from "../../components/Layout";
import RepartosForratuc from "../../components/forratuc/RepartosForratuc";

/**
 * Reparto en camión (2026-12-06, EN DESARROLLO: solo superadmin; punto 13 del
 * cliente). Forratuc lo arma con presupuestos emitidos; Producción lo carga desde
 * su solapa "Repartos". Todo en components/forratuc/RepartosForratuc.jsx.
 */
const ForratucRepartosPage = () => {
  const navigate = useNavigate();
  return (
    <Layout>
      <div className="container-fluid">
        <div className="d-flex flex-wrap gap-2 align-items-center mb-4">
          <button className="btn btn-outline-secondary btn-sm" onClick={() => navigate("/forratuc")}>
            <i className="bi bi-arrow-left"></i>
          </button>
          <h1 className="h3 mb-0">
            <i className="bi bi-signpost-split me-2 text-success"></i>
            Reparto en camión
          </h1>
        </div>
        <RepartosForratuc lado="forratuc" />
      </div>
    </Layout>
  );
};

export default ForratucRepartosPage;
