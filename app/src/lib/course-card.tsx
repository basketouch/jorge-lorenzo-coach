import {readFile} from "node:fs/promises";
import {join} from "node:path";
import sharp from "sharp";
import {ImageResponse} from "next/og";
import type {ShareCourse} from "./course-share";
import {SCOUTING_SLUG} from "@/lib/scouting-payment-links";

const root=process.cwd();
const photos=[
  "jorge-formacion-fiba.jpeg","china.webp","Eurobasket banquillo 2025.JPG","clinic-fiba.webp"
];
const art:Record<string,number>={
  "laboratorio-2526":0,"laboratorio-2627":2,"en-la-formacion-y-en-la-elite":1,
};
const font=(name:string)=>readFile(join(root,"node_modules/@expo-google-fonts/jost",name,"Jost_"+name+".ttf"));
async function photo(c:ShareCourse) {
  const a=c.social?.settings;
  async function crop(bytes:Buffer,position="centre"){
    const img=sharp(bytes,{limitInputPixels:24000000}).rotate();
    if(!a || (a.zoom===100 && a.x===50 && a.y===50))
      return img.resize(650,630,{position}).jpeg({quality:92}).toBuffer();
    const {data,info}=await img.png().toBuffer({resolveWithObject:true});
    const scale=Math.min(info.width/650,info.height/630)*100/a.zoom;
    const width=Math.max(1,Math.floor(scale*650)),height=Math.max(1,Math.floor(scale*630));
    return sharp(data).extract({width,height,left:Math.round((info.width-width)*a.x/100),
      top:Math.round((info.height-height)*a.y/100)}).resize(650,630).jpeg({quality:92}).toBuffer();
  }
  if(c.social?.photo)return crop(Buffer.from(c.social.photo,"base64"));
  if(c.slug===SCOUTING_SLUG)return crop(await readFile(join(root,"public/fotos/seleccion-ricky.webp")));
  const curated=Object.hasOwn(art,c.slug);
  if(!curated && c.portada_url){
    try{
      const url=new URL(c.portada_url);
      // Only public course covers in our own storage, never signed URLs or redirects.
      if(url.origin==="https://otsbpiukzftacmvmkajy.supabase.co" &&
          url.pathname.startsWith("/storage/v1/object/public/portadas/") && !url.search){
        const res=await fetch(url,{redirect:"error",signal:AbortSignal.timeout(3500)});
        if(res.ok && /^image\/(png|jpeg|webp)$/.test(res.headers.get("content-type")||"") &&
          Number(res.headers.get("content-length"))<=4194304){
          const bytes=await res.arrayBuffer();
          if(bytes.byteLength<=4194304) return await crop(Buffer.from(bytes));
        }
      }
    }catch{ /* Unavailable covers use the course's stable fallback. */ }
  }
  const i=curated?art[c.slug]:Array.from(c.slug).reduce((n,ch)=>(n+ch.charCodeAt(0))%photos.length,0);
  return crop(await readFile(join(root,"public/fotos",photos[i])),i===1?"centre":"attention");
}

function layout(title:string,custom=false){
  const lab=title.match(/^El Lab\.? del Entrenador (\d{2}\/\d{2})$/i);
  if(!custom&&lab)return {lines:["EL LAB DEL","ENTRENADOR"],size:78,subtitle:"Temporada "+lab[1]};
  if(!custom&&title==="En la Formación y en la Élite")return {lines:["EN LA","FORMACIÓN"],size:85,subtitle:"y en la Élite"};
  const parts=custom?[]:title.trim().split(/:\s+/);
  const subtitle=parts.length===2 && parts[1].length<=21 ? parts[1] : "";
  const str=(subtitle?parts[0]:title).trim().replace(/\s+/g," ").toUpperCase();
  const width=(s:string)=>Array.from(s).reduce((n,ch)=>n+("I1 .,:’'".includes(ch)?.35:"WMOQG".includes(ch)?.94:.75),0);
  for(const size of [86,76,66,56,48,42,36]){
    const lines:string[]=[];
    let current="";
    for(const word of str.split(" ")){
      const next=current?current+" "+word:word;
      if(current && width(next)*size>590){lines.push(current);current="";}
      for(const ch of (current?" ":"")+word){
        if(width(current+ch)*size>590){lines.push(current);current="";}
        current+=ch;
      }
    }
    if(current)lines.push(current);
    if(lines.length*size<(subtitle?235:300) || size===36){
      if(lines.length>7)lines[6]=lines[6].slice(0,-2)+"…";
      return {lines:lines.slice(0,7),size,subtitle};
    }
  }
  throw Error("No se pudo componer el título");
}

export function cardDefaults(c:ShareCourse){
  if(c.slug===SCOUTING_SLUG)return {lines:["SCOUTING"],size:94,subtitle:"Del análisis al plan de partido",footer:"3 directos + 1 sesión individual de 45 min"};
  const detail=c.duracion_texto?.split("·")[0].trim();
  return {...layout(c.titulo),footer:detail&&detail.length<35?(/^\d+(?:[.,]\d+)? (?:horas?|meses?|semanas?)$/i.test(detail)?detail+" de formación":detail):"jorgelorenzo.coach"};
}
async function render(c:ShareCourse){
  const [background,picture,logo,bold,medium]=await Promise.all([
    sharp(join(root,"src/brand/textura.png")).resize(1200,630).jpeg().toBuffer(),photo(c),
    readFile(join(root,"src/brand/comunidad.png")),font("800ExtraBold"),font("500Medium")
  ]);
  const a=c.social?.settings;
  const defaults=cardDefaults(c);
  const {lines,size}=a?.title?layout(a.title,true):defaults;
  const subtitle=a?.subtitle||defaults.subtitle;
  const footer=a?.footer||defaults.footer;
  const gold="#e3c259";
  const overlay=new ImageResponse(
    <div style={{display:"flex",width:1200,height:630,color:"#faf8f2",fontFamily:"Jost",fontWeight:500}}>
      <div style={{display:"flex",position:"absolute",left:62,top:48,alignItems:"center",fontSize:28}}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img alt="" src={"data:image/png;base64,"+logo.toString("base64")} width={63} height={61} style={{objectFit:"contain",marginRight:15}}/>Jorge Lorenzo
      </div>
      <div style={{display:"flex",flexDirection:"column",position:"absolute",left:64,top:128,height:378,justifyContent:"center"}}>
        <div style={{display:"flex",color:gold,letterSpacing:3,fontSize:21,fontWeight:800,marginBottom:15}}>CURSO PARA ENTRENADORES</div>
        {lines.map((line,i)=><div key={i} style={{display:"flex",fontSize:size,lineHeight:1.04,fontWeight:800,letterSpacing:-1.6}}>{line}</div>)}
        {subtitle&&<div style={{display:"flex",color:gold,fontSize:Math.min(45,Math.floor(820/subtitle.length)),fontWeight:800,marginTop:8}}>{subtitle}</div>}
      </div>
      <div style={{display:"flex",position:"absolute",left:64,bottom:56,alignItems:"center",fontSize:Math.min(25,Math.floor(790/footer.length))}}>
        <div style={{width:42,height:2,marginRight:16,backgroundColor:gold}}/>
        {footer}
      </div>
    </div>,{width:1200,height:630,fonts:[{name:"Jost",data:bold,weight:800},{name:"Jost",data:medium,weight:500}]});
  const mask=Buffer.from('<svg width="650" height="630" xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="fade"><stop stop-color="white" stop-opacity="0"/><stop offset="0.35" stop-color="white"/></linearGradient></defs><rect width="650" height="630" fill="url(#fade)"/></svg>');
  const layer=await sharp(picture).ensureAlpha().composite([{input:mask,blend:"dest-in"}]).png().toBuffer();
  return sharp(background).composite([{input:layer,left:550,top:0},{input:Buffer.from(await overlay.arrayBuffer())}]).jpeg({quality:90}).toBuffer();
}

export async function courseCard(c:ShareCourse,preview=false){
  const a=c.social?.settings;
  const automatic=!c.social?.photo&&(!a||(!a.title&&!a.subtitle&&!a.footer&&a.x===50&&a.y===50&&a.zoom===100));
  const jpg=c.slug===SCOUTING_SLUG&&automatic?await readFile(join(root,"public/scouting/scouting-social-v1.jpg")):await render(c);
  return new Response(new Uint8Array(jpg),{headers:{
    "Content-Type":"image/jpeg","Cache-Control":preview?"private, no-store":"public, max-age=300, s-maxage=900",
    "X-Robots-Tag":"noindex"
  }});
}
