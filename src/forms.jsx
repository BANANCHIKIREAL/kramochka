import {useState} from 'react'
import {GoogleSignIn} from './google.jsx'
import {Eye,EyeSlash,Camera,X,Plus} from '@phosphor-icons/react'
import {api,Modal,CityList,useTask} from './common.jsx'
import {categories,conditions} from '../shared.mjs'
const fields=form=>Object.fromEntries(new FormData(form))

export function Account({onClose,finish,user,joining}){
 const [join,setJoin]=useState(joining),[visible,setVisible]=useState(false)
 const {busy,error,execute,reset}=useTask()
 function submit(e){
  e.preventDefault()
  const body=fields(e.currentTarget)
  execute(async()=>{
   await api(user?'profile':join?'register':'login',body)
   await finish(user?'Профиль обновлён':join?'Профиль создан':'Вы вошли в профиль')
  })
 }
 return <Modal title={user?'Профиль':join?'Регистрация':'Вход'} onClose={onClose}>
 <form className="stack" onSubmit={submit}>
 {user?<p className="muted">{user.email}</p>:<div className="authBrand"><div className="logoCrop"><img src="/logo.png" alt="kramochka.by"/></div></div>}
 {!user&&<><GoogleSignIn finish={finish}/><div className="authDivider">или по почте</div></>}
 {(join||user)&&<label>Ваше имя<input name="name" required minLength={2} maxLength={48} defaultValue={user?.name} autoComplete="name" placeholder="Имя для объявлений"/></label>}
 {user?<label>Город<input name="city" list="cities" placeholder="Укажите город" defaultValue={user.city} maxLength={60}/><CityList/></label>:<>
 <label>Электронная почта<input name="email" type="email" required maxLength={160} placeholder="name@example.com" autoComplete="email"/></label>
 <label>Пароль<div className="password"><input name="password" type={visible?'text':'password'} minLength={8} maxLength={128} autoComplete={join?'new-password':'current-password'} required placeholder="От 8 символов"/>
 <button type="button" className="square" onClick={()=>setVisible(v=>!v)} aria-label={visible?'Скрыть пароль':'Показать пароль'}>{visible?<EyeSlash size={20}/>:<Eye size={20}/>}</button></div></label></>}
 {error}
 <button className="primary" disabled={busy}>{user?'Сохранить':join?'Зарегистрироваться':'Войти'}</button>
 {!user&&<button type="button" className="textBtn" onClick={()=>{setJoin(!join);reset()}}>{join?'Уже есть профиль? Войти':'Создать профиль'}</button>}
 {user&&(user.google?<small className="muted">Аккаунт Google подключён</small>:<GoogleSignIn link finish={finish}/>)}
 </form></Modal>
}

async function convert(file){
 if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>15*1024*1024)throw Error('Выберите JPG, PNG или WebP до 15 МБ')
 let img
 try{img=await createImageBitmap(file)}catch{throw Error('Не получилось прочитать фото')}
 const canvas=document.createElement('canvas'),scale=Math.min(1,1440/Math.max(img.width,img.height))
 canvas.width=Math.max(1,Math.round(img.width*scale));canvas.height=Math.max(1,Math.round(img.height*scale))
 const ctx=canvas.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(img,0,0,canvas.width,canvas.height);img.close()
 let data=canvas.toDataURL('image/webp',.85)
 if(data.length>2000000)data=canvas.toDataURL('image/webp',.65)
 if(!data.startsWith('data:image/webp;')||data.length>2100000)throw Error('Попробуйте другое фото или откройте сайт в Edge, Chrome или Firefox')
 return data
}

export function Editor({onClose,user,item,finish,cat}){
 const [photos,setPhotos]=useState(item?.photos||[])
 const [attributes,setAttributes]=useState(item?.attributes||[])
 function editAttributes(next){setAttributes(next);setChanged(true)}
 const {busy,error,execute}=useTask()
 const [changed,setChanged]=useState(false),[discard,setDiscard]=useState(false)
 const close=()=>changed?setDiscard(true):onClose()
 function add(e){
  const files=[...e.target.files];e.target.value=''
  execute(async()=>{
   if(files.length+photos.length>6)throw Error('Можно загрузить до 6 фото')
   const newPhotos=[...photos]
   for(const file of files)newPhotos.push(await convert(file))
   setPhotos(newPhotos);setChanged(true)
  })
 }
 function submit(e){
  e.preventDefault()
  const body=fields(e.currentTarget)
  execute(async()=>{
   if(!photos.length)throw Error('Добавьте хотя бы одну фотографию')
   const price=body.price.trim().replace(',','.')
   if(!/^\d{1,9}(\.\d{1,2})?$/.test(price))throw Error('Введите цену в рублях, до двух знаков после запятой')
   if(body.title.trim().length<3||body.description.trim().length<5||body.city.trim().length<2)throw Error('Проверьте название, описание и город')
   const specs=attributes.filter(a=>a.label.trim()||a.value.trim())
   if(specs.some(a=>!a.label.trim()||!a.value.trim()))throw Error('Заполните оба поля характеристики или удалите строку')
   const result=await api('listing',{...body,id:item?.id,photos,attributes:specs,price:Math.round(Number(price)*100)})
   await finish(result.id,item?'Изменения сохранены':'Объявление опубликовано')
  })
 }
 return <Modal title={item?'Редактировать объявление':'Новое объявление'} onClose={close} wide>
 {discard&&<div className="stack"><h3>Закрыть без сохранения?</h3><div className="actions"><button className="secondary" onClick={()=>setDiscard(false)}>Продолжить</button><button className="danger" onClick={onClose}>Закрыть</button></div></div>}
 <form className="stack" hidden={discard} onSubmit={submit} onChange={()=>setChanged(true)}>
 <div><b>Фотографии</b><p className="hint">До 6 фото. Первое станет обложкой.</p>
 <div className="upload">
 {photos.map((p,i)=><div key={i} className="photoEdit">
 <button title="Сделать обложкой" type="button" disabled={busy} onClick={()=>{setPhotos([p,...photos.filter((_,j)=>j!==i)]);setChanged(true)}}><img alt={`Фото ${i+1}`} src={typeof p==='number'?'/photo/'+p:p}/></button>
 <button type="button" disabled={busy} className="deletePic" aria-label="Убрать фото" onClick={()=>{setPhotos(photos.filter((_,j)=>j!==i));setChanged(true)}}><X size={15}/></button></div>)}
 {photos.length<6&&<label className="pick"><Camera size={30}/><span>Добавить</span><input type="file" disabled={busy} multiple accept="image/jpeg,image/png,image/webp" onChange={add}/></label>}</div></div>
 <label>Название<input name="title" required minLength={3} maxLength={100} defaultValue={item?.title} placeholder="Что вы хотите продать?"/></label>
 <div className="two"><label>Категория<select required name="category" defaultValue={item?.category||cat||''}><option value="" disabled>Выберите категорию</option>{categories.map(c=><option key={c}>{c}</option>)}</select></label>
 <label>Состояние<select name="condition" defaultValue={item?.condition||'Б/у'}>{conditions.map(c=><option key={c}>{c}</option>)}</select></label></div>
 <label>Описание<textarea name="description" rows="4" minLength={5} maxLength={3000} required defaultValue={item?.description} placeholder="Расскажите о состоянии, особенностях и передаче товара"/></label>
 <div className="specEditor">
 {attributes.map((a,i)=><div key={i} className="row">
 {['label','value'].map(key=><input key={key} aria-label={(key==='label'?'Характеристика ':'Значение ')+(i+1)} maxLength={key==='label'?40:120} placeholder={key==='label'?'Например, цвет':'Чёрный'} value={a[key]} onChange={e=>editAttributes(attributes.map((x,j)=>i===j?{...x,[key]:e.target.value}:x))}/>)}
 <button type="button" className="square" aria-label="Удалить характеристику" onClick={()=>editAttributes(attributes.filter((_,j)=>j!==i))}><X size={18}/></button>
 </div>)}
 {attributes.length<12&&<button type="button" className="textBtn" onClick={()=>editAttributes([...attributes,{label:'',value:''}])}><Plus weight="bold"/>Добавить характеристику</button>}
 </div>
 <div className="two">
 <label>Цена, Br<input inputMode="decimal" required name="price" defaultValue={item?item.price/100:''} placeholder="0 — бесплатно"/></label>
 <label>Город<input maxLength={60} minLength={2} required list="cities" name="city" placeholder="Укажите город" defaultValue={item?.city||user.city}/><CityList/></label></div>
 {error}
 <button disabled={busy} className="primary">{busy?'Обработка…':item?'Сохранить изменения':'Опубликовать'}</button>
 </form></Modal>
}
export const defaults={city:'',condition:'',min:'',max:'',sort:'new'}
export function Filters({value,apply,onClose,towns}){
 const [error,setError]=useState('')
 function submit(e){
  e.preventDefault()
  const body=fields(e.currentTarget)
  if(body.min&&body.max&&+body.min>+body.max)return setError('Минимальная цена выше максимальной')
  apply(body)
 }
 return <Modal title="Фильтры" onClose={onClose}><form className="stack" onSubmit={submit}>
 <label>Город<input list="towns" name="city" defaultValue={value.city} maxLength={60} placeholder="Вся Беларусь"/>
 <datalist id="towns">{towns.map(c=><option key={c} value={c}/>)}</datalist></label>
 <div className="two">{['min','max'].map((key,i)=><label key={key}>{i?'Цена до, Br':'Цена от, Br'}<input defaultValue={value[key]} name={key} type="number" min="0" step=".01" placeholder={i?'Без лимита':'0'}/></label>)}</div>
 <label>Состояние<select name="condition" defaultValue={value.condition}><option value="">Любое</option>{conditions.map(c=><option key={c}>{c}</option>)}</select></label>
 <label>Сортировка<select name="sort" defaultValue={value.sort}><option value="new">Сначала новые</option><option value="cheap">Сначала дешевле</option><option value="expensive">Сначала дороже</option><option value="popular">По популярности</option></select></label>
 {error&&<div className="error">{error}</div>}
 <div className="actions"><button className="secondary" type="button" onClick={()=>apply(defaults)}>Сбросить</button><button className="primary">Применить</button></div>
 </form></Modal>
}
