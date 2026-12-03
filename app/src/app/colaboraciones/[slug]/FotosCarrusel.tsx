"use client";

import { useRef, useState } from "react";
import Image from "next/image";

type Foto = { src: string; alt: string; pie: string; pos?: string };

// Carrusel de fotos con deslizamiento táctil (scroll-snap) y puntos para cambiar de foto.
export default function FotosCarrusel({ fotos, nombre }: { fotos: Foto[]; nombre: string }) {
  const pista = useRef<HTMLDivElement>(null);
  const [actual, setActual] = useState(0);

  function alDeslizar() {
    const el = pista.current;
    if (!el) return;
    setActual(Math.round(el.scrollLeft / el.clientWidth));
  }

  function ir(i: number) {
    const el = pista.current;
    if (!el) return;
    el.scrollTo({ left: i * el.clientWidth, behavior: "smooth" });
  }

  return (
    <div>
      <div style={{ border: "1px solid #3a3731", borderRadius: 12, overflow: "hidden", background: "#111" }}>
        <div
          ref={pista}
          onScroll={alDeslizar}
          style={{ display: "flex", overflowX: "auto", scrollSnapType: "x mandatory", scrollbarWidth: "none" }}
        >
          {fotos.map((foto, i) => (
            <div key={foto.src} style={{ position: "relative", flex: "0 0 100%", aspectRatio: "1 / 1.05", scrollSnapAlign: "start" }}>
              <Image
                src={foto.src}
                alt={foto.alt}
                fill
                sizes="(max-width: 760px) 100vw, 420px"
                priority={i === 0}
                style={{ objectFit: "cover", objectPosition: foto.pos ?? "50% 30%" }}
              />
            </div>
          ))}
        </div>
      </div>
      <p style={{ margin: "18px 0 4px", textAlign: "center", fontWeight: 800, color: "#f7f4ec" }}>{nombre}</p>
      <p aria-live="polite" style={{ margin: 0, textAlign: "center", fontSize: 14, color: "#bcb8af" }}>{fotos[actual]?.pie}</p>
      {fotos.length > 1 && (
      <div style={{ display: "flex", justifyContent: "center", gap: 8, marginTop: 16 }}>
        {fotos.map((foto, i) => (
          <button
            key={foto.src}
            type="button"
            onClick={() => ir(i)}
            aria-label={`Ver foto ${i + 1} de ${fotos.length}`}
            aria-current={i === actual}
            style={{
              width: i === actual ? 22 : 8,
              height: 8,
              padding: 0,
              border: 0,
              borderRadius: 8,
              background: i === actual ? "#d8b33f" : "#4a4640",
              cursor: "pointer",
              transition: "width .2s, background .2s",
            }}
          />
        ))}
      </div>
      )}
    </div>
  );
}
