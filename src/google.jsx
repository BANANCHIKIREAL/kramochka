import {useEffect,useRef,useState} from 'react'
import {api} from './common.jsx'

let loading
function sdk(){
 if(!loading)loading=new Promise((ready,fail)=>{
  const tag=document.createElement('script')
  tag.src='https://accounts.google.com/gsi/client?hl=ru'
  tag.async=true
  const failed=()=>{
   loading=null
   tag.remove()
   fail(Error('Не удалось загрузить вход через Google'))
  }
  tag.onload=()=>window.google?.accounts?.id?ready(window.google.accounts.id):failed()
  tag.onerror=failed
  document.head.appendChild(tag)
 })
 return loading
}

export function GoogleSignIn({finish,link=false}){
 const mount=useRef(null),done=useRef(finish)
 done.current=finish
 const [stage,setStage]=useState('loading'),[problem,setProblem]=useState(''),[retry,setRetry]=useState(0)
 useEffect(()=>{
  let cancelled=false,resize,expiry
  const fail=e=>{
   if(cancelled)return
   setProblem(e.message==='Failed to fetch'?'Не удалось связаться с сервером':e.message)
   setStage('failed')
  }
  async function connect(){
   const {client,nonce}=await api('google')
   if(cancelled)return
   if(!client){setStage('off');return}
   const identity=await sdk()
   if(cancelled)return
   let sending=false
   identity.initialize({client_id:client,nonce,auto_select:false,callback:async({credential})=>{
    if(cancelled||sending)return
    sending=true
    clearTimeout(expiry)
    try{
     setStage('sending')
     await api('google',{credential,nonce})
     if(!cancelled)await done.current(link?'Аккаунт Google подключён':'Вы вошли через Google')
    }catch(e){fail(e)}
   }})
   const target=mount.current
   let lastWidth=0
   function render(){
    const width=Math.min(400,Math.floor(target.parentElement.clientWidth))
    if(!width||width===lastWidth||cancelled||sending)return
    lastWidth=width
    target.replaceChildren()
    identity.renderButton(target,{
     type:'standard',theme:document.documentElement.dataset.theme==='dark'?'filled_black':'outline',
     size:'large',text:'continue_with',locale:'ru',shape:'pill',width:String(width)
    })
    setStage('ready')
   }
   render()
   resize=new ResizeObserver(render)
   resize.observe(target.parentElement)
   expiry=setTimeout(()=>{if(!cancelled)setRetry(x=>x+1)},9*60*1000)
  }
  connect().catch(fail)
  return ()=>{cancelled=true;resize?.disconnect();clearTimeout(expiry)}
 },[retry])
 return <div className="google">
 <div className="googleSlot">
 <div className="googleMount" aria-hidden={stage!=='ready'} ref={mount}/>
 {stage!=='ready'&&<button className="googlePending" type="button" disabled>
 <span className="googleMark"><img src="/google-signin.svg" alt=""/></span>
 {stage==='sending'?'Входим…':'Продолжить с Google'}
 </button>}
 </div>
 {stage==='off'&&<small>Вход через Google пока недоступен</small>}
 {stage==='failed'&&<div className="error" role="alert">{problem} <button type="button" className="textBtn" onClick={()=>{setProblem('');setStage('loading');setRetry(x=>x+1)}}>Повторить</button></div>}
 </div>
}
