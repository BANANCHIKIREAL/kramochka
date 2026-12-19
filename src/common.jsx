import {useEffect,useRef,useState} from 'react'
import {DeviceMobile,CoatHanger,House,FlowerLotus,Bicycle,Car,Briefcase,PawPrint,DotsThree,SquaresFour,X,SpinnerGap} from '@phosphor-icons/react'
import {categories,cities} from '../shared.mjs'

export async function api(path,body){
 const r=await fetch('/api/'+path,body===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})
 const data=await r.json()
 if(!r.ok)throw new Error(data.error||'Не удалось выполнить действие')
 return data
}
export function formatPrice(amount){
 return amount?new Intl.NumberFormat('ru-RU',{minimumFractionDigits:amount%100?2:0,maximumFractionDigits:2}).format(amount/100)+' Br':'Бесплатно'
}
export function when(t){
 const d=new Date(t),y=new Date();y.setDate(y.getDate()-1)
 const day=d.toDateString()===new Date().toDateString()?'Сегодня':d.toDateString()===y.toDateString()?'Вчера':
 d.toLocaleDateString('ru-RU',{day:'numeric',month:'short',...(d.getFullYear()===new Date().getFullYear()?{}:{year:'numeric'})})
 return day+', '+d.toLocaleTimeString('ru-RU',{hour:'2-digit',minute:'2-digit'})
}
export function Bear({size=24,weight}){
 const solid=weight==='fill'
 return <svg width={size} height={size} viewBox="0 0 40 40" fill={solid?'currentColor':'none'} stroke="currentColor" strokeWidth={solid?1.4:2.4} strokeLinejoin="round" strokeLinecap="round" aria-hidden="true">
 <path d="M9 11C3 13 2 4 7 3Q11 2 13 6Q20 3 27 6C32-2 40 7 34 11L31 12C34 26 6 26 9 11Z"/>
 <path d="M10 20Q0 24 6 30M30 20Q40 24 34 30M13 22Q8 27 14 34Q20 38 26 34Q32 27 27 22" stroke={solid?'var(--tile)':'currentColor'} strokeWidth={solid?1.2:2.4}/>
 <g fill={solid?'var(--tile)':'currentColor'} stroke="none"><circle cx="15" cy="11" r="1.3"/><circle cx="25" cy="11" r="1.3"/><ellipse cx="20" cy="16" rx="4.2" ry="3.1"/></g>
 <path d="M19 15H21L20 16Z" stroke={solid?'currentColor':'var(--tile)'} strokeWidth="1.4"/>
 <g stroke={solid?'var(--tile)':'currentColor'} strokeWidth={solid?1.4:2.2}><ellipse cx="10" cy="32" rx="5" ry="6" transform="rotate(-28 10 32)"/><ellipse cx="30" cy="32" rx="5" ry="6" transform="rotate(28 30 32)"/></g>
 </svg>
}
export const icons=[DeviceMobile,CoatHanger,House,FlowerLotus,Bicycle,Bear,Car,Briefcase,PawPrint,DotsThree]
export function Cats({onPick,current,tiles=false}){
 const types=tiles?[...categories.slice(0,7),'']:['',...categories]
 return <div className={tiles?'tiles':'cats'}>
 {types.map(c=>{
  const Icon=c?icons[categories.indexOf(c)]:tiles?DotsThree:SquaresFour
  const name=c||'Все категории'
  return <button key={name} onClick={()=>onPick(c)} className={!tiles&&c===current?'selected':''}>
    <Icon size={tiles?44:26} weight={tiles?(!c?'bold':c==='Одежда и обувь'||c==='Спорт и хобби'?'regular':'fill'):'regular'}/>
    <span>{tiles&&c&&c!=='Дом и сад'?c.replace(' и ','\nи ').replace('Детские товары','Детские\nтовары'):name}</span>
   </button>
 })}
 </div>
}
export function CityList(){
 return <datalist id="cities">{cities.map(c=><option key={c} value={c}/>)}</datalist>
}
export function Modal({title,children,onClose,wide=false,back}){
 const ref=useRef(null)
 useEffect(()=>{
  const d=ref.current;d.showModal()
  document.body.classList.add('locked')
  return ()=>{d.close();document.body.classList.remove('locked')}
 },[])
 return <dialog ref={ref} aria-label={title} className={wide?'wide':''} onCancel={e=>{e.preventDefault();onClose()}} onClick={e=>{if(e.target===ref.current)onClose()}}>
 <div className="modalInner">
 <div className="dialogTop">{back}<h2>{title}</h2><button className="square" onClick={onClose} aria-label="Закрыть"><X size={22}/></button></div>
 {children}
 </div></dialog>
}
export function Loading(){return <div className="loading" role="status"><SpinnerGap size={30}/> Загружаем…</div>}
export function useTask(){
 const [busy,setBusy]=useState(false),[error,setError]=useState('')
 const execute=async fn=>{
  if(busy)return
  setError('');setBusy(true)
  try{await fn()}catch(e){setError(e.message==='Failed to fetch'?'Сервер недоступен. Проверьте подключение.':e.message)}
  finally{setBusy(false)}
 }
 return {execute,busy,error:error&&<div className="error" role="alert">{error}</div>,reset:()=>setError('')}
}
export function Quiet({icon:Icon,title,text,children}){
 return <div className="quiet"><Icon weight="duotone" size={54}/><h3>{title}</h3><p>{text}</p>{children}</div>
}
