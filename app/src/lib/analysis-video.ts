export function analysisVideoId() {
  const id = process.env.SCOUTING_ANALYSIS_VIDEO_ID?.trim();
  return id && /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(id) ? id : null;
}
