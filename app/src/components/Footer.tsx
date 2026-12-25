import CookieSettingsLink from "@/components/CookieSettingsLink";

export default function Footer({ showRefunds = true }: { showRefunds?: boolean }) {
  return (
    <footer style={{ borderTop: "1px solid var(--borde)", padding: "32px 0 90px" }}>
      <div className="container" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12 }}>
        <p style={{ fontSize: 13, color: "var(--texto-suave)" }}>
          © {new Date().getFullYear()} Jorge Lorenzo
        </p>
        <div style={{ display: "flex", flexWrap: "wrap", minWidth: 0, gap: "14px 20px", alignItems: "center" }}>
          <a
            href="mailto:info@jorgelorenzo.coach"
            style={{ fontSize: 13, color: "var(--texto-suave)", textDecoration: "none", borderBottom: "1px solid var(--borde)", paddingBottom: 1 }}
          >
            info@jorgelorenzo.coach
          </a>
          <a
            href="/bio"
            style={{ fontSize: 13, color: "var(--texto-suave)", textDecoration: "none", borderBottom: "1px solid var(--borde)", paddingBottom: 1 }}
          >
            Bio &amp; enlaces
          </a>
          <a
            href="/privacidad"
            style={{ fontSize: 13, color: "var(--texto-suave)", textDecoration: "none", borderBottom: "1px solid var(--borde)", paddingBottom: 1 }}
          >
            Privacidad
          </a>
          {showRefunds && (<a
            href="/reembolsos"
            style={{ fontSize: 13, color: "var(--texto-suave)", textDecoration: "none", borderBottom: "1px solid var(--borde)", paddingBottom: 1 }}
          >
            Reembolsos
          </a>)}
          <a
            href="/pages/aceptacion-de-terminos-y-condiciones"
            style={{ fontSize: 13, color: "var(--texto-suave)", textDecoration: "none", borderBottom: "1px solid var(--borde)", paddingBottom: 1 }}
          >
            Términos y condiciones
          </a>
          <CookieSettingsLink style={{ fontSize: 13, color: "var(--texto-suave)" }} />
        </div>
      </div>
    </footer>
  );
}
