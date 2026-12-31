import {previewCourse} from "@/lib/course-share";
import {courseCard} from "@/lib/course-card";
export const dynamic="force-dynamic";
export async function GET(_req:Request,{params}:{params:Promise<{id:string}>}){
  const id=Number((await params).id);
  const course=Number.isSafeInteger(id)&&id>0?await previewCourse(id):null;
  return course ? courseCard(course,true) : new Response(null,{status:404});
}
