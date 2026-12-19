import {useEffect,useRef,useState} from 'react'
import {api} from './common.jsx'

let loading
function sdk(){
 if(!loading)loading=new Promise((ready,fail)=>{
  const tag=document.createElement('script')
  tag.src='https://accounts.google.com/gsi/client?hl=ru'
  tag.async=true
  tag.onload=()=>ready(window.google.accounts.id)
  tag.onerror=()=>{loading=null;fail(Error('Не удалось загрузить вход через Google'))}
  document.head.appendChild(tag)
 })
 return loading
}
export function GoogleSignIn({finish,link}){
 const mount=useRef(null)
 const [enabled,setEnabled]=useState(false),[problem,setProblem]=useState(''),[retry,setRetry]=useState(0)
 useEffect(()=>{
  let cancelled=false
  async function connect(){
   const {client,nonce}=await api('google')
   if(cancelled)return
   if(!client){setEnabled(false);return}
   setEnabled(true)
   const identity=await sdk()
   if(cancelled)return
   identity.initialize({client_id:client,nonce,auto_select:false,callback:async({credential})=>{
    if(cancelled)return
    try{
     await api('google',{credential,nonce})
     await finish(link?'Аккаунт Google подключён':'Вы вошли через Google')
    }catch(e){setProblem(e.message)}
   }})
   const button=mount.current
   button.replaceChildren()
   identity.renderButton(button,{type:'standard',theme:document.documentElement.dataset.theme==='dark'?'filled_black':'outline',size:'large',text:'continue_with',locale:'ru',shape:'pill',width:Math.floor(button.parentElement.clientWidth)})
  }
  connect().catch(e=>{if(!cancelled)setProblem(e.message)})
  return ()=>{cancelled=true}
 },[retry])
 return <div className="google" hidden={!enabled}>
 <div ref={mount} hidden={!!problem}/>
 {problem&&<div className="error">{problem} <button type="button" className="textBtn" onClick={()=>{setProblem('');setRetry(retry+1)}}>Повторить</button></div>}
 </div>
}
