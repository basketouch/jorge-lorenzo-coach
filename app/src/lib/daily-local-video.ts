/** Identifica las cámaras virtuales que expone OBS en macOS y Windows. */
export function isObsVirtualCamera(label: string | null | undefined) {
  return /\bobs\b.*\b(?:virtual|camera)\b|\b(?:virtual|camera)\b.*\bobs\b/i.test(label || "");
}

/**
 * Daily Prebuilt muestra la cámara local con un espejo visual. OBS ya entrega
 * una composición final y no debe invertirse en la previsualización local.
 * La inversión compensatoria se aplica al contenedor visual, nunca a la pista
 * WebRTC enviada.
 */
export function localVideoMirrorTransform(deviceLabel: string | null | undefined) {
  return isObsVirtualCamera(deviceLabel) ? "scaleX(-1)" : "";
}
