import {publishedCourse} from "@/lib/course-share";
import {courseCard} from "@/lib/course-card";
export const dynamic="force-dynamic";
export async function GET(_req:Request,{params}:{params:Promise<{slug:string}>}){
  const course=await publishedCourse((await params).slug,true);
  return course ? courseCard(course) : new Response(null,{status:404});
}
