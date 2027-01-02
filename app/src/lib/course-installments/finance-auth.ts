import { timingSafeEqual } from "node:crypto";
export function authorizeFinance(supplied:string|null,expected:string|undefined){
  if(!supplied||!expected||!/^[a-f0-9]{64}$/.test(expected)||!/^[a-f0-9]{64}$/.test(supplied))return false;
  return timingSafeEqual(Buffer.from(supplied),Buffer.from(expected));
}
