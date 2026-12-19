import {useCallback,useEffect,useRef,useState} from 'react'
import {createRoot} from 'react-dom/client'
import {Heart,ChatCircleDots,Bell,MagnifyingGlass,CaretDown,MoonStars,Sun,ArrowRight,Plus,User,SignOut,Storefront,MapPin,SlidersHorizontal,X,House,SquaresFour,SignIn,CaretLeft,CaretRight} from '@phosphor-icons/react'
import {categories,cities} from '../shared.mjs'
import {api,Cats,Modal,when,formatPrice,Loading} from './common.jsx'
import {Editor,Filters,Account,defaults} from './forms.jsx'
import {Chat,Inbox} from './panels.jsx'
import {Product} from './product.jsx'
import './style.css'
import './responsive.css'
import './product.css'
const guest={user:null,favorites:[],notices:[],threads:[]}
const lower=s=>s.trim().toLocaleLowerCase('ru').replaceAll('ё','е')
function Hero({search,create,pick,blocked}){
 const [n,set]=useState(0)
 const [reducedMotion]=useState(()=>matchMedia('(prefers-reduced-motion: reduce)').matches)
 const [hover,over]=useState(false),[drag,move]=useState(0)
 const touch=useRef(null)
 const step=by=>set(old=>(old+by+3)%3)
 useEffect(()=>{
  if(reducedMotion||blocked||hover||drag)return
  const id=setInterval(()=>{if(!document.hidden)step(1)},4000)
  return ()=>clearInterval(id)
 },[n,reducedMotion,blocked,hover,drag])
 function down(e){
  if(!e.isPrimary||e.button!==0||e.target.closest('button'))return
  touch.current=e.clientX
  e.currentTarget.setPointerCapture(e.pointerId)
 }
 function up(e){
  if(touch.current===null)return
  const dx=e.clientX-touch.current
  if(Math.abs(dx)>38)step(dx<0?1:-1)
  touch.current=null;move(0)
 }
 const slides=[
 [<>Покупай.<br/>Продавай. <em>Легко!</em></>,'Твой маркетплейс в Беларуси','Начать поиск',search],
 [<>Дай вещам<br/><em>вторую жизнь.</em></>,'Сделай фото и расскажи о товаре','Подать объявление',create],
 [<>Что ищешь<br/><em>сегодня?</em></>,'Выбирай товары и услуги по категориям','Все категории',pick]]
 const [title,caption,cta,action]=slides[n]
 return <section className={'hero slide'+n+(drag?' dragging':'')} style={{'--offset':drag+'px'}} aria-label="Возможности площадки" aria-roledescription="карусель" tabIndex={0}
 onPointerEnter={e=>{if(e.pointerType==='mouse')over(true)}} onPointerLeave={()=>over(false)}
 onPointerDown={down} onPointerUp={up} onPointerCancel={()=>{touch.current=null;move(0)}}
 onPointerMove={e=>{if(touch.current!==null)move(Math.max(-45,Math.min(45,(e.clientX-touch.current)*.25)))}}
 onKeyDown={e=>{if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();step(e.key==='ArrowLeft'?-1:1)}}}>
 <img draggable={false} className="bag" alt="" src="/bag.svg"/>
 <button className="slideArrow left" onClick={()=>step(-1)} aria-label="Предыдущий слайд"><CaretLeft weight="bold"/></button>
 <button className="slideArrow right" onClick={()=>step(1)} aria-label="Следующий слайд"><CaretRight weight="bold"/></button>
 <div key={n} className="heroText">
 <b>kramochka<span>.by</span></b><h1>{title}</h1><p>{caption}</p>
 <button onClick={action}>{cta}<ArrowRight size={19} weight="bold"/></button>
 </div><div className="pager">{slides.map((s,i)=><button key={i} aria-label={'Слайд '+(i+1)} aria-pressed={i===n} onClick={()=>set(i)}/>)}</div>
 </section>
}
function Card({l,me,show,save}){
 const saved=me.favorites.includes(l.id)
 return <article className="listing">
 <button className="cardBody" onClick={()=>show(l.id)}>
 <img src={'/photo/'+l.photos[0]} alt="" loading="lazy"/>
 <div><strong>{formatPrice(l.price)}</strong><h3>{l.title}</h3>
 <p className="meta"><MapPin size={15}/>{l.city} • {when(l.created)}</p>
 {!l.active&&<span className="badge">Снято с продажи</span>}</div></button>
 {me.user?.id!==l.owner&&<button className={'like'+(saved?' liked':'')} aria-label={saved?'Убрать из избранного':'В избранное'} aria-pressed={saved} onClick={()=>save(l)}><Heart size={24} weight={saved?'fill':'bold'}/></button>}
 </article>
}
function App(){
 const [product,setProduct]=useState(null)
 const productRequest=useRef(0)
 const [me,setMe]=useState(guest),[view,setView]=useState('home'),[cat,setCat]=useState('')
 const [theme,setTheme]=useState(document.documentElement.dataset.theme)
 const [menu,setMenu]=useState(false),[modal,setModal]=useState(null),[msg,setMsg]=useState('')
 const [query,setQuery]=useState(''),[draft,setDraft]=useState(''),[filters,setFilters]=useState(defaults)
 const [ads,setAds]=useState(null),[failure,setFailure]=useState(''),[limit,setLimit]=useState(20)
 const profile=useRef(null),input=useRef(null),timer=useRef(),request=useRef(0)
 const toast=useCallback(t=>{setMsg(t);clearTimeout(timer.current);timer.current=setTimeout(()=>setMsg(''),3200)},[])
 const renew=useCallback(async()=>{const d=await api('me');setMe(d);return d},[])
 const load=useCallback(async(v)=>{
  const key=++request.current
  try{
   const rows=await api('list?view='+v)
   if(key===request.current){setAds(rows);setFailure('')}
  }catch{if(key===request.current)setFailure('Не удалось загрузить объявления')}
 },[])
 async function refresh(){await Promise.all([renew(),load(view)])}
 function close(){setModal(null)}
 function dismissItem(){
  productRequest.current++
  close();setProduct(null)
  if(location.hash.startsWith('#item/'))history.replaceState(null,'',location.pathname)
 }
 function back(){
  if(history.state?.kramItem)history.back()
  else dismissItem()
 }
 function open(type,args={}){
  setMenu(false)
  if(!me.user&&['mine','saved','add','messages','notifications','chat','profile'].includes(type)){
   setModal({type:'auth',joining:type==='add',next:{type,...args}});return
  }
  if(type==='mine'||type==='saved'){go(type);return}
  setModal({type,...args})
 }
 async function show(id,restore=false){
  const requestId=++productRequest.current
  try{
   const item=await api('listing?id='+id)
   if(requestId!==productRequest.current)return
   const hash='#item/'+id
   if(!restore&&location.hash!==hash){
    history.replaceState({...history.state,y:window.scrollY},'',location.href)
    history.pushState({kramItem:true},'',hash)
   }
   setMenu(false);close();setProduct(item)
   const y=restore?history.state?.y||0:0
   requestAnimationFrame(()=>window.scrollTo(0,y))
  }
  catch(e){if(requestId===productRequest.current){dismissItem();toast(e.message)}}
 }
 useEffect(()=>{
  const outside=e=>{if(!profile.current?.contains(e.target))setMenu(false)}
  const key=e=>{if(e.key==='Escape')setMenu(false)}
  function route(){
   const id=location.hash.match(/^#item\/(\d+)$/)?.[1]
   if(id)show(+id,true)
   else{
    dismissItem()
    const y=history.state?.y||0
    requestAnimationFrame(()=>window.scrollTo(0,y))
   }
  }
  history.scrollRestoration='manual';route()
  window.addEventListener('hashchange',route)
  document.addEventListener('pointerdown',outside)
  document.addEventListener('keydown',key)
  renew().catch(()=>toast('Не удалось загрузить профиль'))
  return ()=>{window.removeEventListener('hashchange',route);document.removeEventListener('pointerdown',outside);document.removeEventListener('keydown',key)}
 },[])
 useEffect(()=>{
  setAds(null);load(view)
  function update(){
   if(document.visibilityState!=='visible')return
   if(me.user)renew().catch(()=>{})
   load(view)
  }
  const id=setInterval(update,me.user?7000:18000)
  window.addEventListener('focus',update)
  return ()=>{clearInterval(id);window.removeEventListener('focus',update)}
 },[view,me.user?.id])
 function go(v='home',c='',q=''){
  setMenu(false);dismissItem();setView(v);setCat(c);setQuery(q);setDraft(q)
  setFilters(defaults);setLimit(20);window.scrollTo(0,0)
 }
 async function finish(note){
  const next=modal.next
  await renew();close()
  if(next){
   if(next.type==='save'){await api('favorite',{id:next.item.id,save:true});await renew();if(!product)show(next.item.id);note='Добавлено в избранное'}
   else if(['saved','mine'].includes(next.type))go(next.type)
   else setModal(next)
  }
  toast(note)
 }
 async function logout(){
  try{await api('logout',{});setMe(guest);go();toast('Вы вышли из профиля')}
  catch(e){toast(e.message)}
 }
 async function save(l){
  if(!me.user){setModal({type:'auth',next:{type:'save',item:l}});return}
  try{
   const add=!me.favorites.includes(l.id)
   await api('favorite',{id:l.id,save:add});await refresh()
   toast(add?'Добавлено в избранное':'Удалено из избранного')
  }catch(e){toast(e.message)}
 }
 function toggle(){
  const t=theme==='dark'?'light':'dark'
  document.documentElement.dataset.theme=t;localStorage.setItem('kram.theme',t);setTheme(t)
 }
 const isHome=view==='home',saved=view==='saved',mine=view==='mine'
 const activeFilters=Object.keys(defaults).filter(k=>filters[k]!==defaults[k]).length
 const rows=(ads||[]).filter(l=>
  (!cat||l.category===cat)&&(!query||lower(query).split(/\s+/).every(word=>lower([l.title,l.description,l.category,l.city].join(' ')).includes(word)))&&
  (!filters.city||lower(l.city)===lower(filters.city))&&(!filters.condition||l.condition===filters.condition)&&
  (!filters.min||l.price>=Math.round(+filters.min*100))&&(!filters.max||l.price<=Math.round(+filters.max*100)))
 if(isHome||filters.sort==='popular')rows.sort((a,b)=>b.likes-a.likes)
 else if(filters.sort!=='new')rows.sort((a,b)=>(a.price-b.price)*(filters.sort==='cheap'?1:-1))
 const title=isHome?'Популярные объявления':saved?'Избранное':mine?'Мои объявления':query?'Поиск «'+query+'»':cat||'Все объявления'
 const filtered=cat||query||activeFilters
 const empty=saved?'В избранном пока пусто':mine?'У вас пока нет объявлений':filtered?'Ничего не найдено':'Здесь пока нет объявлений'
 const help=saved?'Нажмите на сердечко в карточке, чтобы сохранить объявление.':mine?'Расскажите, что вы хотите продать.':filtered?'Попробуйте изменить запрос или выбрать другую категорию.':'Разместите первое объявление на kramochka.by'
 const dark=theme==='dark',themeName=dark?'Светлая тема':'Тёмная тема'
 const add=()=>open('add')
 const allCats=()=>open('cats')
 const pick=c=>go(c?'catalog':'home',c)
 const actions=[
 ['saved','Избранное',Heart,0],['messages','Сообщения',ChatCircleDots,me.threads.reduce((s,t)=>s+t.unread,0)],['notifications','Уведомления',Bell,me.notices.filter(n=>!n.seen).length]]
 function action([key,name,Icon,n]){
  return <button key={key} className={'navItem'+(view===key?' current':'')} onClick={()=>open(key)} aria-label={name}><Icon size={29} weight={view===key?'fill':'regular'}/><span>{name}</span>{n>0&&<b>{n}</b>}</button>
 }
 const m=modal?.type
 return <>
 <header><div className="head wrap">
 <button className="brand" onClick={()=>go()} aria-label="kramochka.by — Главная">
 <span className="brandArt"><img src="/logo.png" alt=""/></span>
 <strong>kramochka<span>.by</span></strong></button>
 <form role="search" className="search" onSubmit={e=>{e.preventDefault();go('catalog','',draft.trim());input.current.blur()}}>
 <button aria-label="Искать"><MagnifyingGlass size={26}/></button>
 <input type="text" ref={input} aria-label="Поиск по объявлениям" placeholder="Поиск по объявлениям..." maxLength={120} value={draft} onChange={e=>setDraft(e.target.value)}/>
 {draft&&<button type="button" aria-label="Очистить поиск" onClick={()=>{setDraft('');if(query)go();input.current.focus()}}><X size={19}/></button>}
 </form>
 <nav className="links">{actions.map(action)}</nav>
 <button className="theme square" aria-label={themeName} title={themeName} onClick={toggle}>{dark?<Sun size={25}/>:<MoonStars size={25}/>}</button>
 <div className="profile" ref={profile}>
 <button className="profileToggle" onClick={()=>setMenu(!menu)} aria-label="Меню профиля" aria-expanded={menu}><span className="avatar">{me.user?me.user.name[0].toUpperCase():<User size={45} weight="fill"/>}</span><CaretDown size={17} weight="bold"/></button>
 {menu&&<div className="dropdown">
 {me.user?<button onClick={()=>open('profile')}><User/>{me.user.name}</button>:<><button onClick={()=>open('auth')}><SignIn/>Войти</button><button onClick={()=>open('auth',{joining:true})}><User/>Регистрация</button></>}
 <button onClick={add}><Plus/>Подать объявление</button><button onClick={()=>open('mine')}><Storefront/>Мои объявления</button>
 <button onClick={()=>open('notifications')}><Bell/>Уведомления</button>
 {me.user&&<button onClick={logout}><SignOut/>Выйти</button>}</div>}
 </div>
 </div></header>
 {product?<Product key={product.id} item={product} update={v=>setProduct(p=>p?.id===v.id?v:p)} me={me} onSave={save} back={back} open={open} refresh={refresh} toast={toast} show={show} go={go} Card={Card} blocked={!!modal} dialog={modal} close={close}/>:<>
 <div className="layout wrap">
 <aside><Cats onPick={pick} current={cat}/><button className="primary create" onClick={add}><Plus size={21} weight="bold"/>Подать объявление</button></aside>
 <main>
 {isHome&&<><Hero search={()=>input.current.focus()} create={add} pick={allCats} blocked={!!modal||menu}/><Cats tiles onPick={c=>c?pick(c):allCats}/></>}
 {!isHome&&<div className="crumb"><button onClick={()=>go()}><House size={18}/>Главная</button><span>/</span><button onClick={allCats}>Все категории</button></div>}
 <div className="sectionHead"><h2>{title}</h2>
 {isHome?<button onClick={()=>go('catalog')} className="textBtn">Смотреть все <ArrowRight size={20}/></button>:
 mine?<button className="textBtn" onClick={add}><Plus size={20}/>Добавить</button>:
 <button className="secondary" onClick={()=>open('filters')}><SlidersHorizontal size={20}/>Фильтры{activeFilters?` (${activeFilters})`:''}</button>}
 </div>
 {!isHome&&activeFilters>0&&<button className="textBtn clear" onClick={()=>setFilters(defaults)}>Сбросить фильтры <X/></button>}
 {failure?<div className="quiet"><h3>{failure}</h3><button className="secondary" onClick={()=>load(view)}>Попробовать снова</button></div>:!ads?<Loading/>:
 rows.length?<><div className="grid">{rows.slice(0,isHome?10:limit).map(l=><Card key={l.id} l={l} me={me} show={show} save={save}/>)}</div>
 {!isHome&&rows.length>limit&&<button className="secondary more" onClick={()=>setLimit(limit+20)}>Показать ещё</button>}</>:
 <div className="empty">
 <img src="/parcel.svg" alt=""/>
 <h3>{empty}</h3><p>{help}</p>
 {filtered?<button onClick={()=>go(saved?'saved':'catalog')} className="secondary">Сбросить поиск</button>:saved?<button className="primary" onClick={()=>go('catalog')}>Перейти в каталог<ArrowRight size={18}/></button>:<button className="primary" onClick={add}><Plus weight="bold" size={20}/>Подать объявление</button>}
 </div>}
 </main></div>
 <nav className="mobile"><button className="navItem" onClick={()=>go()}><House size={24} weight={isHome?'fill':'regular'}/>Главная</button>
 <button className="navItem" onClick={allCats}><SquaresFour size={24}/>Категории</button>
 <button className="navItem mobAdd" onClick={add}><Plus size={28}/>Подать</button>
 {actions.slice(0,2).map(action)}</nav></>}
 {m==='auth'&&<Account onClose={close} finish={finish} joining={modal.joining}/>}
 {m==='profile'&&me.user&&<Account user={me.user} onClose={close} finish={finish}/>}
 {m==='cats'&&<Modal title="Категории" onClose={close}><Cats current={cat} onPick={c=>go('catalog',c)}/></Modal>}
 {m==='filters'&&<Filters value={filters} onClose={close} apply={v=>{setFilters(v);setLimit(20);close()}} towns={[...new Set([...(ads||[]).map(l=>l.city),...cities])]}/>}
 {(m==='add'||m==='edit')&&me.user&&<Editor user={me.user} item={modal.item} cat={cat} onClose={close} finish={async(id,note)=>{if(product&&m==='edit'){await show(id);await refresh()}else{go('mine');await load('mine');await renew()}toast(note)}}/>}
 {['notifications','messages'].includes(m)&&<Inbox notices={m==='notifications'} me={me} onClose={close} show={show} open={open} renew={renew}/>}
 {m==='chat'&&me.user&&<Chat {...modal} onClose={close} me={me} open={open} renew={renew} show={show}/>}
 {msg&&<div className="toast" role="status">{msg}</div>}
 </>
}
createRoot(document.getElementById('root')).render(<App/>)
