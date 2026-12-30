import {createTransport} from "nodemailer";
let result: Promise<boolean> | undefined;
export async function POST(){
 result ??= createTransport({service:"gmail",connectionTimeout:8000,auth:{user:process.env.GMAIL_USER,pass:process.env.GMAIL_APP_PASS}}).verify().catch(()=>false);
 return new Response(null,{status:(await result)?204:503});
}
