// Llamada de atención sobre la clase individual con Jorge, que forma parte de El Laboratorio del Entrenador 25/26.
// Se usa en las páginas públicas del curso. Solo texto y estilo: sin lógica.
export default function ClaseIndividualAviso({ compacto = false, style }: { compacto?: boolean; style?: React.CSSProperties }) {
  return (
    <div
      style={{
        display: "flex",
        gap: 16,
        alignItems: "flex-start",
        padding: compacto ? "14px 16px" : "20px 22px",
        border: "1px solid rgba(201,168,76,0.55)",
        borderRadius: 10,
        background: "linear-gradient(120deg, rgba(201,168,76,0.14), rgba(201,168,76,0.05))",
        textAlign: "left",
        ...style,
      }}
    >
      <span
        style={{
          flexShrink: 0,
          fontSize: 11,
          fontWeight: 800,
          letterSpacing: "0.1em",
          textTransform: "uppercase",
          padding: "4px 9px",
          borderRadius: 999,
          background: "var(--oro, #C8A747)",
          color: "#171717",
          marginTop: 2,
        }}
      >
        Nuevo
      </span>
      <div>
        <p style={{ margin: 0, fontSize: compacto ? 15 : 17, fontWeight: 700, lineHeight: 1.35 }}>
          Clase individual conmigo, incluida en el curso
        </p>
        <p style={{ margin: "6px 0 0", fontSize: compacto ? 13 : 14, lineHeight: 1.6, color: "var(--texto-suave, #b6b1a6)" }}>
          Al terminar, reserva una videollamada de 45 min conmigo: repasamos lo que más te ha servido y cómo aplicarlo con tu equipo. No tiene coste y con ella el curso suma <strong style={{ color: "var(--texto, #f4efe5)" }}>24 h 09 min</strong> (23 h 24 min de vídeo + 45 min), con certificado de formación completada.
        </p>
      </div>
    </div>
  );
}
