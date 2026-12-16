"use client";

export default function BotonDescargar() {
  return (
    <button
      type="button"
      onClick={() => window.print()}
      className="btn-primary no-print"
      style={{ cursor: "pointer" }}
    >
      Descargar PDF
    </button>
  );
}
