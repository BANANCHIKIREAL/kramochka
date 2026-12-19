import {useState,useRef,useEffect} from 'react'
import {ArrowLeft,ArrowRight,CaretRight,CaretLeft,Star,Heart,MapPin,ChatCircleDots,ShareNetwork,PencilSimple,Trash,ArrowsOutSimple,Clock,Storefront,MagnifyingGlassPlus,MagnifyingGlassMinus,X} from '@phosphor-icons/react'
import {api,formatPrice,when,useTask,Modal,Loading} from './common.jsx'
import {Review,Reviews,score,reviewCount} from './reviews.jsx'

function Gallery({item,blocked}){
 const [index,set]=useState(0),[zoom,setZoom]=useState(false),[large,enlarge]=useState(false)
 const drag=useRef(null),lightbox=useRef(),skipClick=useRef(false)
 const {photos,title}=item,n=photos.length,idx=Math.min(n-1,index)
 function choose(i){enlarge(false);set((i+n)%n)}
 function hide(){setZoom(false);enlarge(false)}
 useEffect(()=>{
  if(!large)return
  const frame=lightbox.current?.querySelector('.closeUp')
  if(frame)frame.scrollTo((frame.scrollWidth-frame.clientWidth)/2,(frame.scrollHeight-frame.clientHeight)/2)
 },[large])
 useEffect(()=>{
  if(!zoom)return
  const d=lightbox.current
  d.showModal();document.body.classList.add('locked')
  return ()=>{d.close();document.body.classList.remove('locked')}
 },[zoom])
 useEffect(()=>{
  function key(e){
   if(blocked||/INPUT|TEXTAREA|SELECT/.test(e.target.tagName))return
   if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();choose(idx+(e.key==='ArrowLeft'?-1:1))}
  }
  window.addEventListener('keydown',key)
  return ()=>window.removeEventListener('keydown',key)
 },[blocked,n,idx])
 const thumbs=n>1&&<div className="thumbnails">{photos.map((p,i)=><button onClick={()=>choose(i)} key={p} aria-pressed={idx===i} aria-label={'Фото '+(i+1)}><img src={'/photo/'+p} alt=""/></button>)}</div>
 function frame(expanded){
  return <div className="imageStage">
  <button className={'imageMain'+(expanded&&large?' closeUp':'')} aria-label={expanded?(large?'Уменьшить':'Увеличить'):'Открыть фото на весь экран'}
    onPointerDown={e=>{skipClick.current=false;if(!large&&e.isPrimary){drag.current=e.clientX;e.currentTarget.setPointerCapture(e.pointerId)}}}
    onPointerCancel={()=>drag.current=null}
    onPointerUp={e=>{if(drag.current==null)return;const dx=e.clientX-drag.current;drag.current=null;if(Math.abs(dx)>40){choose(idx+(dx<0?1:-1));skipClick.current=true}}}
    onClick={()=>{if(skipClick.current){skipClick.current=false;return}expanded?enlarge(!large):setZoom(true)}}>
   <img draggable="false" alt={title} src={'/photo/'+photos[idx]}/>
  </button>
  {n>1&&<><button className="photoStep left" aria-label="Предыдущее фото" onClick={()=>choose(idx-1)}><CaretLeft weight="bold"/></button>
  <button className="photoStep right" aria-label="Следующее фото" onClick={()=>choose(idx+1)}><CaretRight weight="bold"/></button>
  <span className="position" aria-live="polite">{idx+1} / {n}</span></>}
  {!expanded&&<button className="expandPhoto" onClick={()=>setZoom(true)} aria-label="Развернуть галерею"><ArrowsOutSimple weight="bold"/></button>}
  </div>
 }
 return <div className="photoColumn">
 {thumbs}{frame(false)}
 {zoom&&<dialog className="lightbox" ref={lightbox} aria-label="Фотографии" onCancel={e=>{e.preventDefault();hide()}}>
  <div className="zoomControls"><button className="square" aria-label={large?'Уменьшить фото':'Увеличить фото'} onClick={()=>enlarge(!large)}>{large?<MagnifyingGlassMinus/>:<MagnifyingGlassPlus/>}</button><button className="square" aria-label="Закрыть фото" onClick={hide}><X/></button></div>
  {frame(true)}{thumbs}
 </dialog>}
 </div>
}
function Seller({seller}){
 return <div className="sellerIdentity">
 <span className="avatar">{seller.name[0].toUpperCase()}</span>
 <div><strong>{seller.name}</strong><small>На сайте с {new Date(seller.created).toLocaleDateString('ru-RU',{month:'2-digit',year:'numeric'})}</small>
 <span className="reputation"><Star weight="fill" className={seller.count?'gold':''}/>{seller.count?score(seller.rating)+' · '+reviewCount(seller.count):'Пока без оценок'}</span></div>
 </div>
}
function Profile({id,close,show,me}){
 const [data,setData]=useState(null),[tab,choose]=useState('offers')
 const {execute,error}=useTask()
 useEffect(()=>{execute(async()=>setData(await api('seller?id='+id)))},[id])
 return <Modal title="Продавец" wide onClose={close}>
 {error||(!data?<Loading/>:<div className="stack">
 <Seller seller={data}/>
 <div className="shopTabs"><button aria-pressed={tab==='offers'} onClick={()=>choose('offers')}>Объявления · {data.total}</button>
 <button aria-pressed={tab==='feedback'} onClick={()=>choose('feedback')}>Отзывы · {data.count}</button></div>
 {tab==='offers'?<div>{data.listings.length?data.listings.map(x=><button key={x.id} className="shopLine" onClick={()=>show(x.id)}><img src={'/photo/'+x.photos[0]} alt=""/><div><strong>{x.title}</strong><small>{x.city}</small></div><b>{formatPrice(x.price)}</b><CaretRight/></button>):<p>Активных объявлений нет.</p>}</div>:
 <div>{data.reviews.length?data.reviews.map(r=><Review key={r.id} {...{r,me,show}}/>):<p>Оценок пока нет.</p>}</div>}
 </div>)}
 </Modal>
}

export function Product({item:l,me,back,open,close,onSave,show,go,refresh,toast,dialog,update,blocked,Card}){
 const [share,setShare]=useState(''),[expanded,expand]=useState(false)
 const {execute,error,busy}=useTask()
 const own=l.owner===me.user?.id,saved=me.favorites.includes(l.id)
 const count=l.reviews.length
 const average=count?l.reviews.reduce((total,r)=>total+r.stars,0)/count:0
 const details=[['Категория',l.category],...(l.condition==='Не применимо'?[]:[['Состояние',l.condition]]),...l.attributes.map(a=>[a.label,a.value])]
 useEffect(()=>{
  const original=document.title
  document.title=l.title+' — kramochka.by'
  return ()=>{document.title=original}
 },[l.title])
 useEffect(()=>{
  let cancel=false
  async function sync(){
   if(document.hidden||blocked)return
   try{
    const current=await api('listing?id='+l.id)
    if(!cancel)update(current)
   }catch(e){if(!cancel&&e.message==='Объявление удалено'){go('catalog');toast(e.message)}}
  }
  const timer=setInterval(sync,12000)
  window.addEventListener('focus',sync)
  return ()=>{cancel=true;clearInterval(timer);window.removeEventListener('focus',sync)}
 },[l.id,blocked,me.user?.id])
 async function copy(){
  const url=location.origin+'/#item/'+l.id
  try{await navigator.clipboard.writeText(url);toast('Ссылка скопирована')}
  catch{setShare(url);open('link')}
 }
 function change(remove=false){
  execute(async()=>{
   await api(remove?'delete':'status',{id:l.id,active:!l.active})
   if(remove)go('mine')
   else update(await api('listing?id='+l.id))
   await refresh()
   toast(remove?'Объявление удалено':l.active?'Снято с публикации':'Объявление опубликовано')
  })
 }
 const slideToReviews=()=>document.getElementById('reviews').scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'})
 const price=<div className="amount">{formatPrice(l.price)}</div>
 const chat=<button className="primary contact" onClick={()=>open('chat',{id:l.id,other:l.owner})}><ChatCircleDots size={24}/>Написать продавцу</button>
 const fav=<button className={'square favAction'+(saved?' chosen':'')} aria-pressed={saved} aria-label={saved?'Убрать из избранного':'В избранное'} onClick={()=>onSave(l)}><Heart size={24} weight={saved?'fill':'regular'}/></button>
 return <main className="product wrap">
 <nav className="productNav">
 <button onClick={back}><ArrowLeft weight="bold"/>Назад</button><span className="divider"/>
 <button onClick={()=>go('catalog')}>Каталог</button><CaretRight size={13}/><button onClick={()=>go('catalog',l.category)}>{l.category}</button>
 <div className={'itemTools'+(l.active?' activeOffer':'')}><button className="square" aria-label="Скопировать ссылку" onClick={copy}><ShareNetwork size={23}/></button>{!own&&fav}</div>
 </nav>
 <div className="productOverview">
 <Gallery item={l} blocked={blocked}/>
 <div className="productInfo">
 <h1>{l.title}</h1>
 <div className="reviewJump"><button onClick={slideToReviews}><Star weight="fill" className={count?'gold':''}/>{count?score(average)+' · '+reviewCount(count):'Нет отзывов'}</button>
 <span>№ {l.id}</span></div>
 <div className="mobileAmount">{price}</div>
 <h3>Характеристики</h3>
 <dl>{details.map(([name,value],i)=><div key={i}><dt>{name}</dt><i/><dd>{value}</dd></div>)}</dl>
 <h3>Описание</h3>
 <p className={'bodyCopy description'+(!expanded&&l.description.length>360?' shorten':'')}>{l.description}</p>
 {l.description.length>360&&<button className="textBtn" onClick={()=>expand(!expanded)}>{expanded?'Свернуть':'Читать полностью'}</button>}
 </div>
 <div className="purchase">
 <div className="offerBox">
 {price}
 {!l.active&&<strong className="offline">Объявление снято с продажи</strong>}
 <div className="location"><MapPin size={21}/>{l.city}</div><div className="location"><Clock size={21}/>{when(l.created)}</div>
 {own?<div className="stack manage">
 <button className="primary" onClick={()=>open('edit',{item:l})}><PencilSimple size={20}/>Изменить</button>
 <div className="row"><button className="secondary" disabled={busy} onClick={()=>change()}>{l.active?'Снять с продажи':'Опубликовать'}</button>
 <button className="square delete" aria-label="Удалить объявление" onClick={()=>open('remove')}><Trash/></button></div>
 </div>:l.active&&<div className="contactArea">{chat}{fav}</div>}
 {dialog?.type!=='remove'&&error}
 </div>
 <button className="sellerBox" onClick={()=>open('seller')}>
 <div className="sellerTitle">Продавец<CaretRight/></div>
 <Seller seller={l.sellerInfo}/>
 <div className="storeLink"><Storefront size={20}/>Все объявления ({l.sellerInfo.total})<ArrowRight/></div>
 </button>
 </div>
 </div>
 <Reviews item={l} me={me} owner={own} {...{open,dialog,close}} updated={(v,note)=>{update(v);toast(note)}}/>
 {l.related.length>0&&<section className="similar"><div className="sectionHead"><h2>Похожие объявления</h2><button className="textBtn" onClick={()=>go('catalog',l.category)}>Все в категории<ArrowRight/></button></div>
 <div className="grid">{l.related.map(entry=><Card key={entry.id} l={entry} me={me} show={show} save={onSave}/>)}</div></section>}
 {dialog?.type==='link'&&<Modal title="Поделиться" onClose={close}><label>Ссылка на объявление<input readOnly onFocus={e=>e.target.select()} value={share}/></label></Modal>}
 {dialog?.type==='seller'&&<Profile id={l.owner} {...{show,me,close}}/>}
 {dialog?.type==='remove'&&<Modal title="Удалить объявление?" onClose={close}><div className="stack"><p>Отменить удаление нельзя. Фотографии, отзывы и переписка по этому объявлению тоже удалятся.</p>
 <div className="actions"><button className="secondary" onClick={close}>Отмена</button><button className="danger" disabled={busy} onClick={()=>change(true)}>Удалить навсегда</button></div>{error}</div></Modal>}
 </main>
}
