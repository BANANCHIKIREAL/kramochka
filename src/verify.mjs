import {createRemoteJWKSet,jwtVerify} from 'jose'
const keys=createRemoteJWKSet(new URL('https://www.googleapis.com/oauth2/v3/certs'))
export async function verifyGoogle(credential,clientId,nonce){
 const {payload}=await jwtVerify(credential,keys,{
  algorithms:['RS256'],audience:clientId,issuer:['accounts.google.com','https://accounts.google.com'],
  requiredClaims:['exp','iat','sub','email','nonce'],maxTokenAge:'10m'
 })
 if(payload.email_verified!==true||!payload.sub||payload.nonce!==nonce)throw Error('Invalid Google account')
 return {subject:payload.sub,email:payload.email.trim().toLowerCase(),name:(payload.name||payload.email.split('@')[0]||'Пользователь').slice(0,48)}
}
