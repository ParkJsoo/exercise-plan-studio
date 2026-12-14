const encoder=new TextEncoder();
export async function derive(password:string,salt:Uint8Array<ArrayBuffer>,extractable=false) {
  const material=await crypto.subtle.importKey('raw',encoder.encode(password),'PBKDF2',false,['deriveKey']);
  return crypto.subtle.deriveKey({name:'PBKDF2',salt,hash:'SHA-256',iterations:600000},material,
    {name:'AES-GCM',length:256},extractable,['encrypt','decrypt']);
}
