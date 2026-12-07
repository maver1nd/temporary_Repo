import crypto from 'node:crypto'; import { cookies } from 'next/headers';
const C='tecktrek_admin', AGE=43200;
function sign(v:string){const s=process.env.SESSION_SECRET;if(!s||s.length<32)throw new Error('SESSION_SECRET must be 32+ characters');return crypto.createHmac('sha256',s).update(v).digest('base64url')}
export function createSessionToken(){const p=Buffer.from(JSON.stringify({role:'admin',exp:Math.floor(Date.now()/1000)+AGE})).toString('base64url');return p+'.'+sign(p)}
export function verifySessionToken(t?:string){if(!t)return false;const [p,s]=t.split('.');if(!p||!s)return false;const e=sign(p),a=Buffer.from(s),b=Buffer.from(e);if(a.length!==b.length||!crypto.timingSafeEqual(a,b))return false;try{const d=JSON.parse(Buffer.from(p,'base64url').toString());return d.role==='admin'&&d.exp>Date.now()/1000}catch{return false}}
export async function isAdmin(){const c=await cookies();return verifySessionToken(c.get(C)?.value)}
export async function setAdminCookie(t:string){const c=await cookies();c.set(C,t,{httpOnly:true,secure:process.env.NODE_ENV==='production',sameSite:'strict',path:'/',maxAge:AGE})}
export async function clearAdminCookie(){const c=await cookies();c.set(C,'',{httpOnly:true,secure:process.env.NODE_ENV==='production',sameSite:'strict',path:'/',maxAge:0})}