import {createHash} from "node:crypto";
import {isGiftToken,newGiftToken} from "./course-gift-token";

export const GIFT_PREFIX="giftv1_";
export const GIFT_CONTENT="01-01-regalo-reyes";
export const GIFT_START=Date.parse("2027-01-01T00:00:00+01:00");
export function giftIntentDigest(ref:unknown){
  if(typeof ref!=="string"||!ref.startsWith(GIFT_PREFIX))return null;
  const token=ref.slice(GIFT_PREFIX.length);
  return isGiftToken(token)?createHash("sha256").update("scouting-gift:v1:intent:"+token).digest("hex"):null;
}
export function newGiftIntent(){
  const ref=GIFT_PREFIX+newGiftToken().token;
  return {ref,digest:giftIntentDigest(ref)!};
}
export function giftEmailKey(){
  const encoded=process.env.SCOUTING_GIFT_EMAIL_HMAC_V1;
  if(!encoded||!/^[A-Za-z0-9_-]+$/.test(encoded))return null;
  const key=Buffer.from(encoded,"base64url");
  return key.length>=32&&key.toString("base64url")===encoded?key:null;
}
// Disable only the entry point; issued gifts remain redeemable and paid webhooks process.
export function newGiftSalesEnabled(now=Date.now()){
  return process.env.SCOUTING_GIFT_ENABLED==="1"&&process.env.SCOUTING_GIFT_HUB_READY==="1"&&Boolean(process.env.HUB_CONTACT_EVENTS_URL&&process.env.JORGE_LORENZO_COACH_CONTACT_EVENTS_SECRET)&&now>=GIFT_START&&Boolean(giftEmailKey());
}
export function giftReference(ref:unknown){return typeof ref==="string"&&ref.startsWith(GIFT_PREFIX);}
export function giftRequestAllowed(origin:string|null,requestOrigin:string){
  return origin!==null&&(origin===requestOrigin||origin==="https://www.jorgelorenzo.coach");
}
