// Server only. Keep the personal project out of public bundles and PWA snapshots.
export function englishTeacherUrl(userId: string | undefined) {
  const projectId = process.env.ENGLISH_TEACHER_PROJECT_ID?.trim();
  if (!userId || userId !== process.env.ENGLISH_TEACHER_OWNER_ID?.trim()) return null;
  if (!projectId || !/^g-p-[a-f0-9]{32}$/.test(projectId)) return null;
  return `https://chatgpt.com/g/${projectId}/project`;
}
