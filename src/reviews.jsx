import {useState} from 'react'
import {Star,ChatTeardropText,Trash,PencilSimple,ArrowBendDownRight} from '@phosphor-icons/react'
import {api,when,Modal,useTask} from './common.jsx'

export function reviewCount(n){
 const plural=new Intl.PluralRules('ru').select(n)
 return n+' '+({one:'отзыв',few:'отзыва',many:'отзывов'}[plural]||'отзыва')
}
export function score(value){return Number(value).toFixed(1).replace('.',',')}
export function Stars({value}){
 return <span className="stars" aria-label={value+' из 5'}>{[1,2,3,4,5].map(s=>
  <Star key={s} weight="fill" className={s<=Math.round(value)?'gold':''}/>)}</span>
}
export function Review({r,owner,me,open,show}){
 const ownReview=me.user?.id===r.author
 return <article className="feedback">
 <div className="byline"><span className="avatar">{r.name[0].toUpperCase()}</span>
 <div><strong>{r.name}</strong><small>{when(r.updated)} {r.updated!==r.created&&' · изменён'}</small></div>
 <Stars value={r.stars}/></div>
 {show&&<button className="textBtn forProduct" onClick={()=>show(r.listing)}>{r.title}</button>}
 <p className="bodyCopy">{r.body}</p>
 {r.reply&&<div className="sellerReply"><b><ArrowBendDownRight/> Ответ продавца</b>
 <small>{when(r.replied)}</small><p className="bodyCopy">{r.reply}</p></div>}
 {!show&&ownReview&&<button className="textBtn" onClick={()=>open('review',{review:r})}><PencilSimple/>Изменить отзыв</button>}
 {!show&&owner&&<button className="textBtn" onClick={()=>open('reply',{review:r})}>{r.reply?'Изменить ответ':'Ответить'}</button>}
 </article>
}

function Composer({dialog,item,close,updated}){
 const {review:r}=dialog,reply=dialog.type==='reply'
 const existing=reply?r.reply:r?.body
 const [stars,setStars]=useState(r?.stars||0),[hover,setHover]=useState(0)
 const [text,setText]=useState(existing||''),[confirm,setConfirm]=useState(false)
 const {execute,error,busy}=useTask()
 function send(remove){
  execute(async()=>{
   if(!remove&&!reply&&!stars)throw Error('Выберите оценку')
   if(!remove&&text.trim().length<(reply?1:3))throw Error('Напишите чуть подробнее')
   const data=await api(reply?'reply':'review',{id:item.id,review:r?.id,stars,text,remove})
   close();updated(data,remove?'Удалено':existing?'Изменения сохранены':reply?'Ответ опубликован':'Отзыв опубликован')
  })
 }
 return <Modal title={confirm?(reply?'Удалить ответ?':'Удалить отзыв?'):reply?'Ответ на отзыв':existing?'Изменить отзыв':'Оставить отзыв'} onClose={close}>
 {confirm?<div className="stack"><p>Это действие нельзя отменить.</p><div className="actions"><button className="secondary" onClick={()=>setConfirm(false)}>Отмена</button><button className="danger" disabled={busy} onClick={()=>send(true)}>Удалить</button></div>{error}</div>:
 <form className="stack" onSubmit={e=>{e.preventDefault();send(false)}}>
 <div className="reviewOf"><img alt="" src={'/photo/'+item.photos[0]}/><div><strong>{item.title}</strong><small>{reply?r.name:item.seller}</small></div></div>
 {reply?<p className="bodyCopy">{r.body}</p>:<div className="chooseScore" onMouseLeave={()=>setHover(0)}>
 <div>{[1,2,3,4,5].map(s=><button type="button" key={s} aria-label={'Оценка '+s+' из 5'} aria-pressed={stars===s} className={(hover||stars)>=s?'gold':''} onMouseEnter={()=>setHover(s)} onClick={()=>setStars(s)}><Star weight="fill"/></button>)}</div>
 <span>{['Ваша оценка','Очень плохо','Плохо','Нормально','Хорошо','Отлично'][hover||stars]}</span>
 </div>}
 <label>{reply?'Ответ продавца':'Ваш отзыв'}<textarea rows="5" maxLength={1500} required minLength={reply?1:3} value={text} onChange={e=>setText(e.target.value)} placeholder={reply?'Напишите ответ':'Расскажите о товаре и общении с продавцом'}/></label>
 {error}<button className="primary" disabled={busy}>{existing?'Сохранить изменения':reply?'Опубликовать ответ':'Опубликовать отзыв'}</button>
 {existing&&<button type="button" className="textBtn delete" onClick={()=>setConfirm(true)}><Trash size={17}/>{reply?'Удалить ответ':'Удалить отзыв'}</button>}
 </form>}
 </Modal>
}

export function Reviews({item,me,owner,open,close,updated,dialog}){
 const [order,sort]=useState('recent'),[limit,more]=useState(5),[filter,narrow]=useState(0)
 const reviews=item.reviews
 const mine=reviews.find(r=>r.author===me.user?.id)
 const count=reviews.length
 const avg=count?reviews.reduce((sum,r)=>sum+r.stars,0)/count:0
 const visible=reviews.filter(r=>!filter||r.stars===filter)
 if(order!=='recent')visible.sort((a,b)=>(order==='good'?-1:1)*(a.stars-b.stars))
 const write=()=>me.user?open('review'):open('auth',{next:{type:'review'}})
 return <section id="reviews" className="reviewSection">
 <div className="sectionHead"><h2>Отзывы <span>{count}</span></h2>
 {count>1&&<select aria-label="Порядок отзывов" value={order} onChange={e=>sort(e.target.value)}><option value="recent">Сначала новые</option><option value="good">Выше оценка</option><option value="bad">Ниже оценка</option></select>}</div>
 {count?<div className="reviewsLayout">
 <div className="reviewSummary">
 <div className="row"><strong>{score(avg)}</strong><div><Stars value={avg}/><small>{reviewCount(count)}</small></div></div>
 <div className="bars">{[5,4,3,2,1].map(n=>{
  const size=reviews.filter(r=>r.stars===n).length
  return <button key={n} disabled={!size} aria-pressed={n===filter} aria-label={'Отзывы с оценкой '+n} onClick={()=>{narrow(n===filter?0:n);more(5)}}>{n}<Star weight="fill"/><span><i style={{width:100*size/count+'%'}}/></span>{size}</button>
 })}</div>
 {!owner&&!mine&&<button className="secondary" onClick={write}>Оставить отзыв</button>}
 </div>
 <div className="reviewList">
 {!!filter&&<button className="textBtn" onClick={()=>narrow(0)}>Все оценки</button>}
 {visible.slice(0,limit).map(r=><Review key={r.id} {...{r,me,owner,open}}/>)}
 {visible.length>limit&&<button className="secondary" onClick={()=>more(limit+5)}>Ещё отзывы</button>}
 </div></div>:<div className="noReviews"><ChatTeardropText size={42} weight="duotone"/>
 <div><h3>Отзывов пока нет</h3><p>{owner?'Здесь появятся оценки и комментарии покупателей.':'Поделитесь впечатлениями о товаре или продавце.'}</p></div>
 {!owner&&<button className="secondary" onClick={write}>Оставить отзыв</button>}</div>}
 {['review','reply'].includes(dialog?.type)&&me.user&&<Composer {...{item,dialog,close}} updated={(v,note)=>{narrow(0);sort('recent');updated(v,note)}}/>}
 </section>
}
