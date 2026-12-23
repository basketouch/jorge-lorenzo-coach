export default function CourseEditionLabel({ edition }: { edition: string }) {
  if (!edition) return null;
  return <span className="course-edition-label">{edition}</span>;
}
