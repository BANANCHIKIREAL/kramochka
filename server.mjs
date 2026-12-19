import {createServer} from 'node:http'
import {networkInterfaces} from 'node:os'
import {BlockList} from 'node:net'
import {openDatabase} from './database.mjs'
import {readFileSync,createReadStream,statSync,existsSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {extname} from 'node:path'
import {promisify} from 'node:util'
import {randomBytes,scrypt,timingSafeEqual,createHash} from 'node:crypto'
import {categories,conditions} from './shared.mjs'
import {verifyGoogle} from './verify.mjs'

const root=fileURLToPath(new URL('.',import.meta.url))
const port=Number(process.env.PORT||8082)
const host='127.0.0.1'
const allowed=new Set([host+':'+port,'localhost:'+port])
const wifi=process.argv.includes('--wifi')
const interfaces=Object.entries(networkInterfaces())
const network=wifi&&interfaces.flatMap(([name,addrs])=>addrs.filter(a=>
 a.family==='IPv4'&&!a.internal&&/^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(a.address)
 &&(process.env.KRAM_LAN_IP?a.address===process.env.KRAM_LAN_IP:/wi-?fi|wireless|wlan|беспроводн/i.test(name))
))[0]
const localClients=new BlockList()
if(network){
 const subnet=network.address.split('.').map((v,i)=>Number(v)&Number(network.netmask.split('.')[i])).join('.')
 localClients.addSubnet(subnet,Number(network.cidr.split('/')[1]),'ipv4')
}else if(wifi)console.warn('Нет подходящего Wi-Fi. Укажите IPv4 своего интерфейса через KRAM_LAN_IP.')
const db=openDatabase()
const run=(sql,...args)=>db.prepare(sql).run(...args)
const get=(sql,...args)=>db.prepare(sql).get(...args)
const all=(sql,...args)=>db.prepare(sql).all(...args)
const now=()=>Date.now()
const derive=promisify(scrypt)
const digest=t=>createHash('sha256').update(t).digest('hex')
const token=()=>randomBytes(32).toString('hex')
const lifetime=30*86400
const attempts=new Map()
const nonces=new Map()
function clientId(){
 const config=root+'google-client-id.txt'
 const value=(process.env.GOOGLE_CLIENT_ID||(existsSync(config)?readFileSync(config,'utf8'):'')).trim()
 return /^\d+-[\w-]+\.apps\.googleusercontent\.com$/.test(value)?value:''
}
function check(ok,reason='Проверьте заполненные поля',status=400){
 if(!ok) throw Object.assign(new Error(reason),{status})
}
function clean(v,min,max){
 check(typeof v==='string'&&v.trim().length>=min&&v.trim().length<=max&&!v.includes('\0'))
 return v.trim()
}
function transact(fn){
 db.exec('BEGIN IMMEDIATE')
 try{const value=fn();db.exec('COMMIT');return value}
 catch(e){db.exec('ROLLBACK');throw e}
}
function notify(user,listing,body,other=null){
 run('INSERT INTO notices(user,listing,other,body,created) VALUES(?,?,?,?,?)',user,listing,other,body,now())
}
function photos(id){
 return all('SELECT id FROM pictures WHERE listing=? ORDER BY position',id).map(x=>x.id)
}
function photoData(data){
 check(typeof data==='string'&&data.startsWith('data:image/webp;base64,'),'Неверный формат фото')
 const b=Buffer.from(data.slice(23),'base64')
 check(b.length>=30&&b.length<=1600000&&b.toString('ascii',0,4)==='RIFF'&&
 b.readUInt32LE(4)+8===b.length&&b.toString('ascii',8,15)==='WEBPVP8','Загрузите другое фото')
 return b
}
async function json(req){
 check(req.headers['content-type']==='application/json','Нужны данные JSON',415)
 const chunks=[];let bytes=0
 for await(const chunk of req){
  bytes+=chunk.length;check(bytes<14000000,'Слишком большой запрос',413)
  chunks.push(chunk)
 }
 try{const data=JSON.parse(Buffer.concat(chunks));if(data&&typeof data==='object')return data}
 catch{}
 check(false,'Некорректные данные')
}
const listingSQL=`SELECT l.*,u.name AS seller,(SELECT count(*) FROM favorites WHERE listing=l.id) AS likes
 FROM listings l JOIN users u ON l.owner=u.id`
const reviewSQL=`SELECT r.*,u.name,l.title FROM reviews r JOIN users u ON u.id=r.author
 JOIN listings l ON l.id=r.listing`
function sellerStats(owner){
 return get(`SELECT u.id,u.name,u.created,
  (SELECT count(*) FROM listings WHERE owner=u.id AND active=1) AS total,
  count(r.id) AS count, round(avg(r.stars),1) AS rating
  FROM users u LEFT JOIN listings l ON l.owner=u.id LEFT JOIN reviews r ON r.listing=l.id
  WHERE u.id=? GROUP BY u.id`,owner)
}
function listingDetails(l){
 const id=l.id
 const reviews=all(reviewSQL+' WHERE r.listing=? ORDER BY r.updated DESC,r.id DESC',id)
 const attributes=all('SELECT label,value FROM attributes WHERE listing=? ORDER BY position',id)
 const related=all(listingSQL+` WHERE l.active=1 AND l.id<>? AND l.category=?
   ORDER BY (l.city=?) DESC,l.created DESC LIMIT 5`,id,l.category,l.city)
 return {...l,photos:photos(id),attributes,reviews,sellerInfo:sellerStats(l.owner),
  related:related.map(x=>({...x,photos:photos(x.id)}))}
}
async function api(req,res,path,params){
 const write=req.method==='POST'
 const body=write?await json(req):{}
 const session=digest(req.headers.cookie?.match(/(?:^|;\s*)kram=([a-f0-9]{64})(?:;|$)/)?.[1]||'')
 const user=get(`SELECT u.id,name,email,city,created FROM users u JOIN sessions s ON s.user=u.id
 WHERE token=? AND expires>?`,session,now())
 const uid=user?.id
 function cookie(t,seconds){
  res.setHeader('Set-Cookie',`kram=${t}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${seconds}`)
 }
 function login(id){
  const key=token()
  run('DELETE FROM sessions WHERE expires<=? OR token=?',now(),session)
  run('INSERT INTO sessions VALUES(?,?,?)',digest(key),id,now()+lifetime*1000)
  cookie(key,lifetime)
  return {id}
 }
 if(!write&&path==='/api/google'){
  if(req.socket.localAddress!==host)return {client:''}
  const client=clientId()
  if(!client)return {client:''}
  for(const [key,x] of nonces)if(x.expires<now())nonces.delete(key)
  const nonce=token(),secret=token()
  nonces.set(secret,{nonce,expires:now()+600000})
  res.setHeader('Set-Cookie','kram_oidc='+secret+'; HttpOnly; Path=/api/google; SameSite=Strict; Max-Age=600')
  return {client,nonce}
 }
 if(write&&path==='/api/google'){
  check(req.socket.localAddress===host,'Для Google нужен локальный адрес или HTTPS',403)
  const client=clientId()
  check(client,'Google пока не подключён',503)
  const secret=req.headers.cookie?.match(/(?:^|;\s*)kram_oidc=([a-f0-9]{64})(?:;|$)/)?.[1]
  const challenge=nonces.get(secret)
  check(challenge&&challenge.expires>now()&&body.nonce===challenge.nonce,'Откройте окно входа заново',403)
  nonces.delete(secret)
  let info
  try{info=await verifyGoogle(clean(body.credential,50,10000),client,challenge.nonce)}
  catch{check(false,'Не удалось подтвердить вход. Откройте окно входа заново.',401)}
  const known=get('SELECT user FROM google_accounts WHERE subject=?',info.subject)
  if(known){
   check(!uid||known.user===uid,'Этот аккаунт уже привязан к другому профилю',409)
   return login(known.user)
  }
  const existing=get('SELECT id FROM users WHERE email=?',info.email)
  check(!existing||existing.id===uid,'Эта почта занята. Войдите по паролю и подключите Google в профиле.',409)
  check(!uid||existing?.id===uid,'Выберите Google-аккаунт с почтой профиля',409)
  if(uid)check(!get('SELECT 1 FROM google_accounts WHERE user=?',uid),'Google уже подключён',409)
  return transact(()=>{
   const id=uid||run('INSERT INTO users(name,email,password,created) VALUES(?,?,?,?)',info.name,info.email,'google',now()).lastInsertRowid
   run('INSERT INTO google_accounts(subject,user) VALUES(?,?)',info.subject,id)
   return login(id)
  })
 }
 if(write&&['/api/register','/api/login'].includes(path)){
  const email=clean(body.email,5,160).toLowerCase()
  check(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email),'Проверьте адрес почты')
  check(typeof body.password==='string'&&body.password.length>=8&&body.password.length<=128,'Пароль должен содержать от 8 до 128 символов')
  const recent=(attempts.get(email)||[]).filter(t=>now()-t<60000)
  check(recent.length<10,'Слишком много попыток. Повторите через минуту',429)
  attempts.set(email,[...recent,now()])
  let id
  if(path==='/api/register'){
   const name=clean(body.name,2,48),salt=token()
   const hash=await derive(body.password,salt,64)
   check(!get('SELECT id FROM users WHERE email=?',email),'Эта почта уже зарегистрирована',409)
   id=run('INSERT INTO users(name,email,password,created) VALUES(?,?,?,?)',name,email,salt+'.'+hash.toString('hex'),now()).lastInsertRowid
  }else{
   const account=get('SELECT id,password FROM users WHERE email=?',email)
   const [salt,hash]=(account?.password||token()+'.').split('.')
   const candidate=await derive(body.password,salt,64)
   check(account&&hash&&timingSafeEqual(candidate,Buffer.from(hash,'hex')),'Проверьте почту и пароль или войдите через Google',401)
   id=account.id
  }
  attempts.delete(email)
  return login(id)
 }
 if(!write&&path==='/api/me'){
  if(!user)return {user:null,favorites:[],notices:[],threads:[]}
  user.google=!!get('SELECT 1 FROM google_accounts WHERE user=?',uid)
  const favorites=all('SELECT listing FROM favorites WHERE user=?',uid).map(x=>x.listing)
  const notices=all('SELECT * FROM notices WHERE user=? ORDER BY id DESC LIMIT 100',uid)
  const threads=all(`WITH mine AS (SELECT *,CASE WHEN sender=? THEN recipient ELSE sender END AS other
    FROM messages WHERE sender=? OR recipient=?),
    recent AS (SELECT listing,other,max(id) latest,sum(CASE WHEN recipient=? AND seen=0 THEN 1 ELSE 0 END) unread
    FROM mine GROUP BY listing,other)
    SELECT m.id,m.listing,r.other,r.unread,m.body,m.created,u.name,l.title FROM recent r
    JOIN messages m ON m.id=r.latest JOIN users u ON r.other=u.id JOIN listings l ON m.listing=l.id
    ORDER BY m.id DESC`,uid,uid,uid,uid)
  return {user,favorites,notices,threads}
 }
 if(!write&&path==='/api/list'){
  const view=params.get('view')
  const rows=all(listingSQL+(view==='mine'?' WHERE l.owner=?':view==='saved'?
   ' WHERE l.id IN (SELECT listing FROM favorites WHERE user=?)':' WHERE l.active=1')+' ORDER BY l.created DESC,l.id DESC',
    ...(['mine','saved'].includes(view)?[uid||0]:[]))
  return rows.map(l=>({...l,photos:photos(l.id)}))
 }
 const id=Number(write?body.id:params.get('id'))
 const item=()=>{const l=get(listingSQL+' WHERE l.id=?',id);check(l,'Объявление удалено',404);return l}
 if(!write&&path==='/api/listing'){
  return listingDetails(item())
 }
 if(!write&&path==='/api/seller'){
  const seller=sellerStats(id)
  check(seller,'Продавец не найден',404)
  const listings=all(listingSQL+' WHERE l.owner=? AND l.active=1 ORDER BY l.created DESC',id)
  return {...seller,listings:listings.map(l=>({...l,photos:photos(l.id)})),
   reviews:all(reviewSQL+' WHERE l.owner=? ORDER BY r.updated DESC,r.id DESC',id)}
 }
 check(user,'Сначала войдите в профиль',401)
 if(write&&path==='/api/review'){
  const l=item()
  check(uid!==l.owner,'Нельзя оценивать своё объявление',403)
  const previous=get('SELECT id FROM reviews WHERE listing=? AND author=?',id,uid)
  if(body.remove===true){
   check(previous,'Отзыв не найден',404)
   run('DELETE FROM reviews WHERE id=?',previous.id)
  }else{
   const text=clean(body.text,3,1500),stars=body.stars
   check(Number.isInteger(stars)&&stars>=1&&stars<=5,'Выберите от 1 до 5 звёзд')
   const stamp=now()
   transact(()=>{
    run(`INSERT INTO reviews(listing,author,stars,body,created,updated) VALUES(?,?,?,?,?,?)
     ON CONFLICT(listing,author) DO UPDATE SET stars=excluded.stars,body=excluded.body,updated=excluded.updated`,
     id,uid,stars,text,stamp,stamp)
    notify(l.owner,id,(previous?'Отзыв изменён • ':'Новый отзыв • ')+l.title)
   })
  }
  return listingDetails(l)
 }
 if(write&&path==='/api/reply'){
  const l=item()
  check(l.owner===uid,'Ответ доступен только автору объявления',403)
  const r=get('SELECT id,author FROM reviews WHERE listing=? AND id=?',id,Number(body.review))
  check(r,'Отзыв не найден',404)
  const text=body.remove===true?null:clean(body.text,1,1500)
  transact(()=>{
   run('UPDATE reviews SET reply=?,replied=? WHERE id=?',text,text?now():null,r.id)
   if(text)notify(r.author,id,'Ответ на ваш отзыв • '+l.title)
  })
  return listingDetails(l)
 }
 if(write&&path==='/api/logout'){
  run('DELETE FROM sessions WHERE token=?',session);cookie('',0);return {}
 }
 if(write&&path==='/api/profile'){
  run('UPDATE users SET name=?,city=? WHERE id=?',clean(body.name,2,48),clean(body.city,0,60),uid)
  return {}
 }
 if(write&&path==='/api/readOne'){
  run('UPDATE notices SET seen=1 WHERE user=? AND id=?',uid,id);return {}
 }
 if(write&&path==='/api/read'){
  run('UPDATE notices SET seen=1 WHERE user=? AND id<=?',uid,id);return {}
 }
 if(write&&path==='/api/favorite'){
  const l=item()
  check(l.owner!==uid,'Это ваше объявление')
  run(body.save?'INSERT OR IGNORE INTO favorites VALUES(?,?)':'DELETE FROM favorites WHERE user=? AND listing=?',uid,id)
  return {}
 }
 if(path==='/api/dialog'){
  const l=item(),other=Number(write?body.other:params.get('other'))
  check(other!==uid&&(l.owner===uid||l.owner===other)&&get('SELECT 1 FROM users WHERE id=?',other),'Диалог недоступен',403)
  if(uid===l.owner)check(get('SELECT 1 FROM messages WHERE listing=? AND sender=? AND recipient=?',id,other,uid),'Покупатель ещё не написал',403)
  if(write&&body.read){
   run('UPDATE messages SET seen=1 WHERE listing=? AND sender=? AND recipient=? AND id<=?',id,other,uid,Number(body.read))
   run('UPDATE notices SET seen=1 WHERE user=? AND listing=? AND other=?',uid,id,other)
   return {}
  }
  if(write){
   check(l.active,'Объявление снято с публикации')
   const message=clean(body.text,1,2000)
   transact(()=>{
    run('INSERT INTO messages(listing,sender,recipient,body,created) VALUES(?,?,?,?,?)',id,uid,other,message,now())
    notify(other,id,`${user.name} • ${l.title}`,uid)
   })
  }
  const messages=all(`SELECT * FROM messages WHERE listing=? AND ((sender=? AND recipient=?) OR (sender=? AND recipient=?)) ORDER BY id`,id,uid,other,other,uid)
  return {name:get('SELECT name FROM users WHERE id=?',other).name,title:l.title,active:l.active,messages}
 }
 if(write&&['/api/status','/api/delete'].includes(path)){
  const l=item()
  check(uid===l.owner,'Недостаточно прав',403)
  if(path==='/api/delete')run('DELETE FROM listings WHERE id=?',id)
  else transact(()=>{
   run('UPDATE listings SET active=? WHERE id=?',+!!body.active,id)
   notify(uid,id,(body.active?'Снова в продаже • ':'Снято с публикации • ')+l.title)
  })
  return {}
 }
 if(write&&path==='/api/listing'){
  const {category,condition,price,photos:images}=body
  const title=clean(body.title,3,100),description=clean(body.description,5,3000),city=clean(body.city,2,60)
  check(categories.includes(category)&&conditions.includes(condition))
  check(Number.isSafeInteger(price)&&price>=0&&price<=99999999999,'Проверьте цену')
  check(Array.isArray(images)&&images.length>=1&&images.length<=6,'Добавьте от 1 до 6 фотографий')
  const old=id?item():null
  if(old) check(old.owner===uid,'Недостаточно прав',403)
  const attributes=body.attributes
  if(attributes!==undefined){
   check(Array.isArray(attributes)&&attributes.length<=12,'Не более 12 характеристик')
   for(const a of attributes){
    clean(a?.label,1,40);clean(a?.value,1,120)
   }
  }
  const keep=images.filter(Number.isSafeInteger)
  check(new Set(keep).size===keep.length&&keep.every(x=>old&&photos(id).includes(x)),'Проверьте фотографии')
  const fields=[title,description,category,condition,price,city]
  return transact(()=>{
   let listing=id
   if(old){
    run('UPDATE listings SET title=?,description=?,category=?,condition=?,price=?,city=? WHERE id=?',...fields,id)
    for(const pic of photos(id))if(!keep.includes(pic))run('DELETE FROM pictures WHERE id=?',pic)
    if(old.price>price&&old.active){
     for(const f of all('SELECT user FROM favorites WHERE listing=?',id))notify(f.user,id,'Цена снизилась • '+title)
    }
   }else{
    listing=run('INSERT INTO listings(title,description,category,condition,price,city,owner,created) VALUES(?,?,?,?,?,?,?,?)',...fields,uid,now()).lastInsertRowid
   }
   if(attributes!==undefined){
    run('DELETE FROM attributes WHERE listing=?',listing)
    attributes.forEach((a,i)=>run('INSERT INTO attributes VALUES(?,?,?,?)',listing,i,a.label.trim(),a.value.trim()))
   }
   images.forEach((pic,index)=>{
    if(typeof pic==='number')run('UPDATE pictures SET position=? WHERE id=?',index,pic)
    else run('INSERT INTO pictures(listing,position,photo) VALUES(?,?,?)',listing,index,photoData(pic))
   })
   notify(uid,listing,(old?'Изменения сохранены • ':'Опубликовано • ')+title)
   return {id:listing}
  })
 }
 check(false,'Страница не найдена',404)
}
const types={'.html':'text/html; charset=utf-8','.css':'text/css','.js':'text/javascript','.woff2':'font/woff2','.png':'image/png','.svg':'image/svg+xml'}
async function handle(req,res){
 res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self' https://accounts.google.com/gsi/client; frame-src https://accounts.google.com/gsi/; connect-src 'self' https://accounts.google.com/gsi/; img-src 'self' data: blob: https://*.googleusercontent.com; style-src 'self' 'unsafe-inline' https://accounts.google.com/gsi/style; frame-ancestors 'none'; base-uri 'none'; form-action 'self'")
 res.setHeader('Cross-Origin-Opener-Policy','same-origin-allow-popups')
 res.setHeader('Referrer-Policy','no-referrer-when-downgrade')
 res.setHeader('X-Content-Type-Options','nosniff')
 res.setHeader('Cache-Control','no-store')
 function send(data,status=200){
  res.writeHead(status,{'Content-Type':'application/json; charset=utf-8'});res.end(JSON.stringify(data))
 }
 try{
  if(req.socket.localAddress===host)check(allowed.has(req.headers.host),'Неверный адрес',403)
  else check(network&&req.headers.host===network.address+':'+port&&localClients.check(req.socket.remoteAddress,'ipv4'),'Доступ только из локальной сети',403)
  check(['GET','POST'].includes(req.method),'Метод не поддерживается',405)
  if(req.method==='POST')check(req.headers.origin==='http://'+req.headers.host,'Неверный источник',403)
  const {pathname:p,searchParams}=new URL(req.url,'http://'+host)
  if(p.startsWith('/api/'))return send(await api(req,res,p,searchParams))
  if(/^\/photo\/\d+$/.test(p)){
   const pic=get('SELECT photo FROM pictures WHERE id=?',Number(p.slice(7)))
   check(pic,'Фото удалено',404)
   res.setHeader('Content-Type','image/webp');res.end(pic.photo);return
  }
  const file=p==='/'?'/index.html':p
  check(/^\/[\w.-]+$/.test(file)&&types[extname(file)],'Страница не найдена',404)
  const abs=root+'public'+file
  check(statSync(abs,{throwIfNoEntry:false})?.isFile(),'Файл не найден',404)
  res.setHeader('Content-Type',types[extname(file)])
  if(file.endsWith('.woff2')||file.endsWith('.png'))res.setHeader('Cache-Control','public, max-age=86400')
  createReadStream(abs).on('error',()=>res.destroy()).pipe(res)
 }catch(e){
  if(!e.status)console.error(e)
  send({error:e.status?e.message:'Ошибка сервера'},e.status||500)
 }
}
function listen(address){
 const server=createServer(handle)
 server.on('error',e=>{
  console.error('Ошибка запуска на '+address+':'+port+' • '+e.code)
  if(address===host)process.exit(1)
 })
 server.listen(port,address,()=>console.log(`Kramochka • http://${address===host?'localhost':address}:${port}`))
}
listen(host)
if(network)listen(network.address)
