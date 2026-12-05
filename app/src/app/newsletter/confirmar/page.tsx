import type { Metadata } from "next";
import ReconfirmClient from "./ReconfirmClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Confirma tu suscripción · Jorge Lorenzo Coach",
  robots: { index: false, follow: false },
};

export default async function NewsletterReconfirmPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token } = await searchParams;
  return <ReconfirmClient token={token} />;
}
