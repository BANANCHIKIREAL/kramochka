import {useState,useEffect,useRef} from 'react'
import {ArrowLeft,ArrowRight,Heart,MapPin,ChatCircleDots,ShareNetwork,PencilSimple,Trash,Bell,PaperPlaneRight,Checks,Check,User} from '@phosphor-icons/react'
import {Modal,formatPrice,api,when,Loading,useTask,Quiet} from './common.jsx'
export function Detail({item:l,me,onClose,onSave,open,refresh,toast}){
 const [index,setIndex]=useState(0),[confirm,setConfirm]=useState(false),[share,setShare]=useState('')
 async function copy(){
  const url=location.origin+'/#item/'+l.id
  try{await navigator.clipboard.writeText(url);setShare('Ссылка скопирована')}
  catch{setShare(url)}
 }
 const {execute,error,busy}=useTask()
 const own=l.owner===me.user?.id,saved=me.favorites.includes(l.id)
 function change(remove=false){
  execute(async()=>{
   await api(remove?'delete':'status',{id:l.id,active:!l.active})
   onClose();await refresh()
   toast(remove?'Объявление удалено':l.active?'Снято с публикации':'Объявление опубликовано')
  })
 }
 const step=n=>setIndex(i=>(i+n+l.photos.length)%l.photos.length)
 return <Modal title={l.category} wide onClose={onClose}>
 {confirm?<div className="stack"><h3>Удалить «{l.title}»?</h3><p>Фотографии и переписка по объявлению тоже удалятся.</p>
 <div className="actions"><button className="secondary" onClick={()=>setConfirm(false)}>Отмена</button><button className="danger" disabled={busy} onClick={()=>change(true)}>Удалить навсегда</button></div>{error}</div>:
 <div className="stack detail">
 <div className="gallery"><img src={'/photo/'+l.photos[index]} alt={l.title}/>
 {l.photos.length>1&&<><button className="square prev" aria-label="Предыдущее фото" onClick={()=>step(-1)}><ArrowLeft/></button><button className="square next" aria-label="Следующее фото" onClick={()=>step(1)}><ArrowRight/></button><small>{index+1} / {l.photos.length}</small></>}</div>
 <div><div className="row"><h2>{l.title}</h2><button className="square" aria-label="Скопировать ссылку" onClick={copy}><ShareNetwork size={23}/></button>
 {!own&&<button className="square" aria-label={saved?'Убрать из избранного':'В избранное'} onClick={()=>onSave(l)}><Heart weight={saved?'fill':'regular'} size={24}/></button>}</div>
 {share&&(share.startsWith('http')?<label>Ссылка на объявление<input readOnly onFocus={e=>e.target.select()} value={share}/></label>:<p role="status">{share}</p>)}
 <h3>{formatPrice(l.price)}</h3><p className="meta"><MapPin/>{l.city} • {when(l.created)} {l.condition!=='Не применимо'&&' • '+l.condition}</p></div>
 {!l.active&&<b>Снято с публикации</b>}
 <p className="bodyCopy">{l.description}</p>
 <div className="seller"><User size={22}/>{l.seller}</div>
 {own?<div className="actions"><button className="secondary" onClick={()=>open('edit',{item:l})}><PencilSimple size={19}/>Изменить</button><button className="primary" disabled={busy} onClick={()=>change()}>{l.active?'Снять с продажи':'Опубликовать'}</button>
 <button className="square delete" onClick={()=>setConfirm(true)} aria-label="Удалить объявление"><Trash size={22}/></button></div>:
 l.active&&<button className="primary" onClick={()=>open('chat',{id:l.id,other:l.owner})}><ChatCircleDots size={24}/>Написать продавцу</button>}
 {error}</div>}
 </Modal>
}
export function Inbox({notices,me,onClose,open,show,renew}){
 const rows=notices?me.notices:me.threads
 const {execute,error}=useTask()
 const mark=()=>execute(async()=>{await api('read',{id:rows[0].id});await renew()})
 return <Modal title={notices?'Уведомления':'Сообщения'} onClose={onClose}>
 {rows.length===0?<Quiet icon={notices?Bell:ChatCircleDots} title={notices?'Пока тихо':'Нет диалогов'} text={notices?'Здесь появятся новости о ваших публикациях, сообщениях и изменениях цен.':'Откройте объявление и напишите продавцу.'}/>:
 <div className="stack">
 {notices&&rows.some(x=>!x.seen)&&<button className="textBtn" onClick={mark}><Checks size={20}/>Отметить все прочитанными</button>}
 <div>{rows.map(r=><button className="inboxLine" key={r.id} onClick={async()=>{
 if(notices&&!r.seen){await api('readOne',{id:r.id});renew()}
 if(r.other)open('chat',{id:r.listing,other:r.other})
 else show(r.listing)
 }}>
 <div className="avatar">{notices?<Bell size={22}/>:r.name[0]}</div>
 <div><strong>{notices?(r.other?'Новое сообщение':'Объявление'):r.name+' • '+r.title}</strong><span>{r.body}</span><small>{when(r.created)}</small></div>
 {(notices?!r.seen:r.unread>0)&&<i className="dot"/>}</button>)}</div>
 {error}</div>}
 </Modal>
}
export function Chat({onClose,open,me,id,other,renew,show}){
 const [data,setData]=useState(null),[text,setText]=useState(''),[problem,setProblem]=useState('')
 const history=useRef(null)
 const {error,busy,execute}=useTask()
 useEffect(()=>{
  let stopped=false,timer
  async function poll(){
   try{
    const d=await api('dialog?id='+id+'&other='+other)
    if(stopped)return
    setData(prev=>prev?.messages.at(-1)?.id>d.messages.at(-1)?.id?prev:d);setProblem('')
    const last=d.messages.at(-1)
    if(last&&document.visibilityState==='visible'&&d.messages.some(m=>m.recipient===me.user.id&&!m.seen)){
     await api('dialog',{id,other,read:last.id});await renew()
    }
   }catch(e){if(!stopped)setProblem(e.message)}
   finally{if(!stopped)timer=setTimeout(poll,2500)}
  }
  poll();return ()=>{stopped=true;clearTimeout(timer)}
 },[id,other])
 useEffect(()=>{if(history.current)history.current.scrollTop=history.current.scrollHeight},[data?.messages.length])
 function send(e){
  e.preventDefault()
  if(!text.trim())return
  execute(async()=>{setData(await api('dialog',{id,other,text}));setText('');await renew()})
 }
 return <Modal title={data?.name||'Диалог'} onClose={onClose} back={<button className="square" aria-label="Все диалоги" onClick={()=>open('messages')}><ArrowLeft size={22}/></button>}>
 {problem&&<div className="error">{problem}</div>}
 {!data?!problem&&<Loading/>:<div className="stack">
 <button className="textBtn" onClick={()=>show(id)}>{data.title}<ArrowRight/></button>
 <div className="history" ref={history}>{data.messages.length?data.messages.map(m=><div key={m.id} className={m.sender===me.user.id?'bubble mine':'bubble'}>{m.body}<small>{when(m.created)} {m.sender===me.user.id&&(m.seen?<Checks/>:<Check/>)}</small></div>):<p className="muted">Задайте продавцу вопрос о товаре.</p>}</div>
 {error}
 {data.active?<form className="row" onSubmit={send}><input aria-label="Сообщение" value={text} onChange={e=>setText(e.target.value)} maxLength={2000} placeholder="Сообщение…" required/><button className="primary" disabled={!text.trim()||busy} aria-label="Отправить"><PaperPlaneRight size={22}/></button></form>:<p>Объявление снято с публикации</p>}
 </div>}
 </Modal>
}
