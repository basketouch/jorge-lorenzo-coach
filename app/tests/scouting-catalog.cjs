const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");
const React = require("react");
const { renderToStaticMarkup } = require("react-dom/server");

const slug = "scouting-del-analisis-al-plan-de-partido";
const base = {id: 6, slug, titulo: "Scouting", precio: 9999, en_venta: true};
const lab = {id: 1, slug: "laboratorio-2526", titulo: "Lab", precio: 24999, en_venta: true};
let rows, access, offer, throwAccess, throwOffer, offerCalls, captured;
const db = {
  from: () => { const q = {select: () => q, eq: () => q, lte: () => q, order: () => Promise.resolve({data:rows}), or: () => Promise.resolve({data:[]})}; return q; }
};
function load(path, mock) {
  const exports = {};
  const code = ts.transpileModule(fs.readFileSync(path,"utf8"), {
    compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}
  }).outputText;
  new Function("exports","require",code)(exports, k => k in mock ? mock[k] : require(k));
  return exports.default;
}
const stub = () => null;
const Grid = load("src/app/cursos/CursosGrid.tsx",{
  "next/image":stub, "next/link":({href,children}) => React.createElement("a",{href},children),
  "@/components/CuentaAtrasVenta":stub,"@/components/CourseEditionLabel":stub,
  "@/lib/curso-landing":{readCourseEdition:()=>null},"@/lib/format-price":{formatPrecio:c=>(c/100).toFixed(2).replace(".",",")}
});
const Page = load("src/app/cursos/page.tsx",{
  "@/lib/supabase-admin":{createAdminClient:()=>db},
  "@/lib/supabase-server":{createClient:async()=>({auth:{getUser:async()=>({data:{user:null}})}})},
  "@/components/Footer":stub,"@/components/SiteNav":stub,
  "./CursosGrid": props => { captured=props; return React.createElement(Grid,props); },
  "@/lib/course-opening":{openingAccess:async s=>{assert.equal(s,slug); if(throwAccess)throw Error("Unavailable");return access;}},
  "@/lib/scouting-payment-links":{SCOUTING_SLUG:slug,scoutingOffer:async (...arg)=>{assert.deepEqual(arg,[false]);offerCalls++;if(throwOffer)throw Error("Stripe unavailable");return offer;}}
});
async function check(opts, expected, calls) {
  rows=[opts.course??base,lab];
  access=opts.access??{allowed:true,priority:false};
  offer=opts.offer??{estado:"disponible",precio:12000};
  throwAccess=opts.throwAccess;throwOffer=opts.throwOffer;offerCalls=0;
  const html=renderToStaticMarkup(await Page());
  assert(html.includes(expected),"missing "+expected);
  assert(html.includes("249,99€"));
  assert.equal(offerCalls,calls);
  assert.equal(captured.cursos[0].precio,9999);
  assert.equal(captured.cursos[1],lab);
  assert.equal(captured.cursos[0].catalogPrice,expected==="120,00€"?12000:expected==="99,99€"?9999:null);
  if(expected!=="99,99€")assert(!html.includes("99,99€"),"stale price exposed");
}
(async()=>{
  await check({},"120,00€",1);
  await check({offer:{estado:"disponible",precio:9999}},"99,99€",1);
  await check({offer:{estado:"agotado"}},"Consultar disponibilidad",1);
  await check({offer:{estado:"cerrado"}},"Consultar disponibilidad",1);
  await check({throwOffer:true},"Consultar disponibilidad",1);
  await check({throwAccess:true},"Consultar disponibilidad",0);
  await check({access:{allowed:false,priority:true}},"Consultar disponibilidad",0);
  await check({access:{allowed:true,priority:true,invitation:"private"}},"Consultar disponibilidad",0);
  await check({course:{...base,en_venta:false,fecha_apertura:"2099-12-31T12:00:00+00:00"}},"Consultar disponibilidad",0);
  await check({course:{...base,fecha_cierre:"2000-01-01T12:00:00+00:00"}},"Consultar disponibilidad",0);
  rows=[lab]; offerCalls=0; const html=renderToStaticMarkup(await Page()); assert(html.includes("249,99€"));assert.equal(offerCalls,0);
  console.log("OK · 11 casos catálogo: tarifa vigente, fallback sin precio obsoleto y otros cursos intactos");
})().catch(err=>{console.error(err);process.exit(1)});
