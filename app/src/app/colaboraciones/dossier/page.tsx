import type { Metadata } from "next";
import Dossier from "../_dossier";

export const metadata: Metadata = {
  title: "Dossier para colaboradores · El Laboratorio del Entrenador 25/26",
  robots: { index: false, follow: false },
};

export default function DossierEntidadesPage() {
  return <Dossier federacion={false} />;
}
