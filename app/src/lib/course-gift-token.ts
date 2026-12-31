import {createHash,createHmac,randomBytes,timingSafeEqual} from "node:crypto";

/** Server-side only. This module never grants access; the transaction RPC owns redemption. */
const DOMAIN="scouting-gift:v1";
const GIFT_ORIGIN="https://www.jorgelorenzo.coach";
const RAW_TOKEN=/^[A-Za-z0-9_-]{43}$/;
const HEX_256=/^[0-9a-f]{64}$/;
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isGiftToken(token:unknown):token is string {
  if(typeof token!=="string"||!RAW_TOKEN.test(token))return false;
  const bytes=Buffer.from(token,"base64url");
  return bytes.length===32&&bytes.toString("base64url")===token;
}

export function giftTokenDigest(token:unknown):string|null {
  return isGiftToken(token)?createHash("sha256").update(DOMAIN+":token:"+token).digest("hex"):null;
}

export function newGiftToken():{token:string;tokenHash:string}{
  const token=randomBytes(32).toString("base64url");
  return {token,tokenHash:giftTokenDigest(token)!};
}

/** Only an opaque fragment: no email, name, notes, purchase reference or auth session. */
export function giftShareUrl(token:string):string {
  if(!isGiftToken(token))throw new Error("invalid_gift_token");
  // Test links must point at isolated staging, not at the production site.
  let origin=GIFT_ORIGIN;
  if(process.env.VERCEL_ENV!=="production"&&process.env.COURSE_TEST_FULFILLMENT==="1"&&process.env.SCOUTING_GIFT_TEST_ORIGIN){
    const u=new URL(process.env.SCOUTING_GIFT_TEST_ORIGIN);
    if(u.origin!==process.env.SCOUTING_GIFT_TEST_ORIGIN||
       (u.protocol!=="https:"&&!(u.protocol==="http:"&&["localhost","127.0.0.1"].includes(u.hostname))))
       throw new Error("invalid_gift_test_origin");
    origin=u.origin;
  }
  return origin+"/regalo#g="+token;
}

export function parseGiftFragment(fragment:unknown):string|null{
  if(typeof fragment!=="string"||!fragment.startsWith("#g="))return null;
  const token=fragment.slice(3);
  return isGiftToken(token)?token:null;
}

export function normalizedGiftEmail(value:unknown):string|null {
  if(typeof value!=="string")return null;
  const email=value.trim().toLowerCase();
  // No alias folding: matches existing checkout identity convention.
  return email.length<=254&&/^[^@\s\x00-\x1f\x7f]+@[^@\s\x00-\x1f\x7f]+$/.test(email)?email:null;
}

/** Give each gift its own digest namespace; secret comes from server configuration, never client. */
export function recipientEmailDigest(giftId:unknown,email:unknown,secret:Uint8Array):string|null{
  if(secret.byteLength<32)throw new Error("gift_email_key_invalid");
  if(typeof giftId!=="string"||!UUID.test(giftId))return null;
  const normalized=normalizedGiftEmail(email);
  if(!normalized)return null;
  return createHmac("sha256",secret)
    .update(DOMAIN+":recipient:"+giftId.toLowerCase()+":"+normalized).digest("hex");
}

export function equalDigest(a:unknown,b:unknown):boolean{
  return typeof a==="string"&&typeof b==="string"&&HEX_256.test(a)&&HEX_256.test(b)&&
    timingSafeEqual(Buffer.from(a,"hex"),Buffer.from(b,"hex"));
}

export function validatePersonalization(name:unknown,dedication:unknown):{name:string;dedication:string}|null{
  if(typeof name!=="string"||typeof dedication!=="string")return null;
  const cleanName=name.trim(),cleanDedication=dedication.replace(/\r\n?/g,"\n").trim();
  if(!cleanName||Array.from(cleanName).length>36||Array.from(cleanDedication).length>150||
     /[\x00-\x1f\x7f]/.test(cleanName)||/[\x00-\x09\x0b-\x1f\x7f]/.test(cleanDedication))return null;
  return {name:cleanName,dedication:cleanDedication};
}
