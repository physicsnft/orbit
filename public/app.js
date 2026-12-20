let liveEnabled=false
async function configure(){
 if(location.protocol==='file:'||!['127.0.0.1','localhost'].includes(location.hostname))return
 try{
  const config=await (await fetch('/api/config',{signal:AbortSignal.timeout(2500)})).json()
  liveEnabled=config.live
  if(config.saved){
   const script=document.createElement('script')
   script.src='details.js'
   document.head.append(script)
  }
  return config.timetables
 }catch{} // Static hosting also works without the Python service.
}
const localTimetables=configure()
function liveLookup(article,pair){
 const button=add(article,'button','Check current flights')
 button.className='live'
 const status=add(article,'div','')
 status.setAttribute('aria-live','polite')
 button.onclick=async()=>{
  button.disabled=true
  status.textContent='Checking Aviationstack…'
  try{
   const response=await fetch('/api/flights/'+pair,{method:'POST',headers:{'X-Orbit':'lookup'}})
   if(!response.ok)throw Error()
   const rows=await response.json()
   status.replaceChildren()
   if(!rows.length)add(status,'small','No current flights returned for this route.')
   const time=value=>value?value.slice(0,16).replace('T',' '):'Unknown time'
   for(const row of rows){
    add(status,'strong',[row.airline,row.number,row.status].filter(Boolean).join(' · '))
    add(status,'small','Scheduled locally · '+time(row.departure)+' → '+time(row.arrival))
   }
  }catch{status.textContent='Current flight lookup failed. Check your API key, quota and connection.'}
  finally{button.disabled=false}
 }
}
const $=s=>document.querySelector(s), paths={
plane:'M2 20h20M3 9l4 2 4-2-5-6 3-1 7 5 4-2q4-1 2 3L6 15z',
info:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 11v5M12 7.5v.3',
search:'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0M15 15l6 6',
close:'M6 6l12 12M6 18L18 6',sort:'M3 5h11M3 10h8M3 15h5M18 5v15m-4-4 4 4 4-4',
plus:'M4 12h16M12 4v16',minus:'M4 12h16',target:'M20 12a8 8 0 1 1-16 0 8 8 0 1 1 16 0M12 1v5m0 12v5M1 12h5m12 0h5M12 12h.01',
expand:'M9 4H4v5m11-5h5v5M4 15v5h5m6 0h5v-5'}
const icon=k=>'<svg width="'+(k==='plane'?23:19)+'" height="'+(k==='plane'?23:19)+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="'+paths[k]+'"/></svg>'
document.querySelectorAll('[data-icon]').forEach(e=>e.insertAdjacentHTML('afterbegin',icon(e.dataset.icon)))
$('#info').onclick=()=>$('dialog').showModal()
$('dialog button').onclick=()=>$('dialog').close()
const norm=s=>s.toLowerCase().normalize('NFD').replace(/\p{M}/gu,'').trim()
const q=$('#query'),menu=$('#options'),list=$('#list'),filter=$('#filter')
let A,all,land,borders,orig=['JFK','VIE'],results=[],focusCode,hover,reverse=false,index=0
const names=new Intl.DisplayNames('en',{type:'region'})
const cities={GRZ:'Graz',BRU:'Brussels',ATH:'Athens',CDG:'Paris',ORY:'Paris',IAD:'Washington, D.C.',MXP:'Milan',VCE:'Venice',NCE:'Nice',NAP:'Naples',FRA:'Frankfurt',TPE:'Taipei',EDI:'Edinburgh',MAN:'Manchester',HEL:'Helsinki',OSL:'Oslo',PVG:'Shanghai',OLB:'Olbia',FCO:'Rome',NRT:'Tokyo'}
Promise.all(['data','world'].map(x=>d3.json(x+'.json'))).then(([data,w])=>{
 A=data.airports
 all=Object.keys(A)
 for(let k of all){
 let a=A[k]
 a.country=names.of(a.cc)
 a.search=norm([k,a.icao,a.name,a.city,a.country,cities[k]||''].join(' '))
 a.city=cities[k]||a.city
 }
 $('#date').textContent='Route snapshot · '+new Date(data.date+'T00:00:00').toLocaleDateString('en-GB',{dateStyle:'long'})+'. This is not a live timetable.'
 land=topojson.feature(w,w.objects.land)
 borders=topojson.mesh(w,w.objects.countries,(a,b)=>a!==b)
 refresh();new ResizeObserver(resize).observe(canvas)
}).catch(e=>{list.textContent='Unable to load flight data. Please reload.';console.error(e)})
function row(k,departure=false){
 let a=A[k],e=document.createElement(departure?'div':'button')
 e.className='row';e.title=a.name+' ('+k+')'
 e.innerHTML='<img alt="" src="flags/'+a.cc.toLowerCase()+'.svg"><span><strong></strong><small></small></span><em>'+k+'</em>'
 e.querySelector('strong').textContent=a.city
 e.querySelector('small').textContent=departure?a.name:a.country
 if(departure){
 let b=document.createElement('button');b.title='Remove '+k;b.innerHTML=icon('close')
 b.onclick=()=>{orig=orig.filter(x=>x!==k);refresh()};e.append(b)
 }
 return e
}
function refresh(){
 clearPreview();focusCode=null;q.value=filter.value='';menu.hidden=true
 $('#origins').replaceChildren(...orig.map(k=>row(k,true)))
 $('#clear').disabled=!orig.length
 $('#heading').textContent=orig.length>1?'Shared destinations':'Destinations'
 show();reset()
}
function show(){
 results=orig.length?Object.keys(A[orig[0]].to).filter(k=>orig.every(x=>Object.hasOwn(A[x].to,k))&&A[k].search.includes(norm(filter.value))):[]
 results.sort((x,y)=>A[x].city.localeCompare(A[y].city,'en')||x.localeCompare(y))
 if(reverse)results.reverse()
 $('#count').textContent=results.length
 list.replaceChildren(...results.map(k=>{
 let e=row(k);e.dataset.code=k;e.classList.toggle('active',k===focusCode)
 e.onclick=()=>select(k)
 e.removeAttribute('title')
 e.setAttribute('aria-label',A[k].city+' · '+A[k].name+' ('+k+')')
 e.onpointermove=ev=>{if(ev.pointerType!=='touch')identify(k,ev.clientX,ev.clientY)}
 e.onpointerleave=e.onblur=clearPreview
 e.onfocus=()=>{if(e.matches(':focus-visible')){const r=e.getBoundingClientRect();identify(k,r.left+10,r.top)}}
 return e
 }))
 list.scrollTop=0
 if(!results.length)list.innerHTML='<p>'+(!orig.length?'Add a departure airport to explore nonstop flights.':filter.value?'No matching destinations.':'No shared nonstop destinations. Try removing a departure.')+'</p>'
 draw()
}
$('#clear').onclick=()=>{orig=[];refresh();q.focus()}
$('#sort').onclick=()=>{reverse=!reverse;$('#sort').style.transform=reverse?'scaleY(-1)':'';show()}
$('#find').onclick=()=>{filter.hidden=!filter.hidden;if(filter.hidden){filter.value='';filter.oninput()}else filter.focus()}
filter.oninput=()=>{clearPreview();focusCode=null;show()}
function suggest(){
 if(!all)return
 let s=norm(q.value),score=k=>norm(k)===s?0:norm(A[k].city)===s?1:k.toLowerCase().startsWith(s)?2:norm(A[k].city).startsWith(s)?3:4
 let choices=all.filter(k=>!orig.includes(k)&&A[k].search.includes(s)&&Object.keys(A[k].to).length)
 if(s)choices.sort((a,b)=>score(a)-score(b))
 index=0;menu.hidden=false
 menu.replaceChildren(...choices.slice(0,60).map(k=>{
 let e=row(k);e.querySelector('small').textContent=A[k].name
 e.onclick=()=>{orig.push(k);q.blur();refresh()};return e
 }))
 if(!choices.length)menu.innerHTML='<p>No airports found</p>'
 else menu.firstChild.classList.add('active')
 menu.scrollTop=0
}
q.oninput=q.onfocus=suggest
q.onkeydown=e=>{
 if(e.key==='Escape'){menu.hidden=true;q.blur();return}
 if(menu.hidden||!menu.querySelector("button"))return
 if(e.key==='Enter')return menu.children[index]?.click()
 if(['ArrowDown','ArrowUp'].includes(e.key)){
 e.preventDefault();menu.children[index].classList.remove('active')
 index=(index+(e.key==='ArrowDown'?1:-1)+menu.children.length)%menu.children.length
 menu.children[index].classList.add('active');menu.children[index].scrollIntoView({block:'nearest'})
 }}
document.addEventListener('pointerdown',e=>{if(!e.target.closest('.search'))menu.hidden=true})
$('.search').onfocusout=e=>{if(!$('.search').contains(e.relatedTarget))menu.hidden=true}
const preview=$('#preview'),details=$('#details'),cache=new Map()
function clearPreview(){
 preview.hidden=true
 if(hover){hover=null;draw()}
}
function identify(k,x,y){
 if(!k||details.open)return clearPreview()
 if(hover!==k){
  hover=k;draw()
  preview.innerHTML='<strong></strong><small></small>'
  preview.firstChild.textContent=A[k].city+' · '+k
  preview.lastChild.textContent=A[k].name
  preview.hidden=false
 }
 const w=preview.offsetWidth,h=preview.offsetHeight
 preview.style.left=clamp(x+16,8,innerWidth-w-8)+'px'
 preview.style.top=clamp(y>h+24?y-h-12:y+18,8,innerHeight-h-8)+'px'
}
window.addEventListener('scroll',clearPreview,true)
function add(parent,type,text){
 const node=document.createElement(type)
 node.textContent=text;parent.append(node);return node
}
function link(parent,label,url){
 const a=add(parent,'a',label)
 a.href=url;a.target='_blank';a.rel='noopener noreferrer'
}
async function page(url){
 const cached=cache.get(url)
 if(cached&&Date.now()-cached.at<900000)return cached.doc
 let html,overview=false
 const path=new URL(url).pathname
 const pair=path.slice(6).replace('/to/','-').toUpperCase()
 if(await localTimetables){
  try{
   const res=await fetch('/api/timetable/'+pair,{headers:{'X-Orbit':'schedule'},signal:AbortSignal.timeout(11000)})
   if(res.ok)({html,overview}=await res.json())
  }catch{} // A browser request may still work if Python cannot reach the provider.
 }
 if(!html){
  const response=await fetch(url,{credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(9000)})
  if(!response.ok)throw Error('Unavailable')
  html=await response.text()
  overview=!new URL(response.url).pathname.includes('/to/')
 }
 const template=document.createElement('template')
 template.innerHTML=html
 const doc=template.content
 if(cache.size>=12)cache.delete(cache.keys().next().value)
 if(overview)cache.set(url.split('/to/')[0],{doc,at:Date.now()})
 cache.set(url,{doc,at:Date.now()})
 return doc
}
const read=(el,selector)=>el.querySelector(selector)?.textContent.trim()||''
async function alternative(o,k){
 const pair=o+'-'+k
 const key='calendar:'+pair
 const cached=cache.get(key)
 let rows
 if(cached&&Date.now()-cached.at<900000)rows=cached.rows
 else{
  const path='https://zbordirect.com/en/tools/schedule/'+o+'/'+k
  const local=await localTimetables
  const response=await fetch(local?'/api/calendar/'+pair:path,{
   headers:local?{'X-Orbit':'schedule'}:{},credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(11000)
  })
  if(!response.ok)throw Error('Schedule unavailable')
  if(local)rows=await response.json()
  else{
   const template=document.createElement('template')
   template.innerHTML=await response.text()
   const lines=JSON.parse(template.content.querySelector('#schedule-calendar-lines').textContent)
   rows=lines.map(line=>({
    airline:line.airline,number:line.number,departure:line.dep,arrival:line.arr,duration:line.dur,
    dates:Object.entries(line.mask).flatMap(([month,mask])=>Array.from(mask,(bit,i)=>bit==='1'?month+'-'+String(i+1).padStart(2,'0'):null).filter(Boolean))
   }))
  }
  if(cache.size>=12)cache.delete(cache.keys().next().value)
  cache.set(key,{rows,at:Date.now()})
 }
 return rows.map(row=>Week.dated(row)).filter(Boolean)
}
async function loadRoute(route,update){
 const {o,k,url}=route
 try{
  const doc=await page(url)
  const rows=[...doc.querySelectorAll('.flight')].map(f=>['.who a','.times','.dy','small','.tag2'].map(sel=>read(f,sel))).filter(f=>f[0]&&f[1])
  if(!rows.length){
   route.missing=!!doc.querySelector('a.cell,.updated')
   throw Error('No schedule')
  }
  route.flights=rows.map(Week.flight)
  route.stamp=['WhatFliesWhere',read(doc,'.updated')].filter(Boolean).join(' · ')
  if(route.flights.some(f=>!f.days||!f.known)||route.flights.every(f=>f.end<Date.now()-86400000))throw Error('Incomplete schedule')
 }catch{
  route.checkingAlternative=true
  update()
  try{
   const flights=await alternative(o,k)
   if(flights.length){
    route.flights=flights
    route.stamp='ZborDirect · Listed dates only'
    route.dated=true
    return
   }
  }catch{} // Keep any partial primary schedule or saved rows.
  if(!route.flights.length&&!route.info){
   try{
    const doc=await page('https://whatflieswhere.com/from/'+o.toLowerCase())
    const cell=[...doc.querySelectorAll('a.cell')].find(x=>read(x,'.code')===k&&!/stops in|Last flew/.test(x.textContent))
    if(cell)route.info=[[...cell.querySelectorAll('.logo[title]')].map(x=>x.title),read(cell,'.mt').split(' · ')[1],cell.querySelector('.when')?.title,read(cell,'.tag2')]
   }catch{} // Keep the route links when the provider is unavailable.
  }
 }finally{
  route.loading=false
  update()
 }
}
function drawColumn(route,day,overlap){
 const {flights,body,count,info,stamp,loading}=route
 if(route.samples)route.samples.hidden=day!==-1||!!route.dated
 const shown=flights.filter(f=>day===-1||f.days?.includes(day))
 body.replaceChildren()
 const unknown=flights.filter(f=>!f.days).length
 count.textContent=flights.length?shown.length+' listed · '+(day<0?'All days':Week.full[day]):loading?'Loading…':'Days unknown'
 if(!flights.length){
  if(info){
   const [carriers,...extra]=info
   add(body,'strong',carriers.join(' · '))
   add(body,'small',extra.filter(Boolean).join(' · '))
  }
  add(body,'p',loading?(route.checkingAlternative?'Checking ZborDirect…':'Checking schedules…'):route.missing?'No weekday schedule found with either provider. Try the timetable links below.':'Could not load the schedule. Check your connection or try the alternative timetable below.')
  return
 }
 if(!shown.length)add(body,'p','No listed departures on '+Week.full[day]+'.')
 if(day>=0&&unknown)add(body,'small',unknown+' entries have unspecified days. See All.')
 for(const f of shown){
  const card=add(body,'div','')
  card.className='flight'
  add(card,'strong',f.time.replace(/\s*→\s*/,' → ').replace(/\s*\+1/,' +1'))
  add(card,'span',f.carrier)
  add(card,'small',f.aircraft)
  if(f.days){
   const strip=add(card,'div','')
   strip.className='strip'
   strip.setAttribute('aria-label',f.pattern)
   strip.setAttribute('role','img')
   Week.labels.forEach((name,i)=>{
    const chip=add(strip,'span',name)
    if(f.days.includes(i))chip.className=day===i?'runs picked':'runs'
   })
  }else add(card,'small',f.pattern||'Operating days unknown')
  if(f.season)add(card,'small',f.season).className='season'
  if(f.dates){
   const dates=[...f.dates].filter(d=>day<0||(new Date(d).getUTCDay()+6)%7===day)
   const format=d=>new Date(d).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'})
   const list=add(card,'details','')
   list.className='dates'
   add(list,'summary',dates.length+' departure'+(dates.length===1?'':'s')+' · Next '+format(dates[0]))
   add(list,'small',dates.map(format).join(' · '))
  }
  if(overlap!=null&&!Week.operates(f,overlap)){
   add(card,'small',f.known?'Outside the first shared date':'Dates unconfirmed').className='season'
  }
 }
 add(body,'small',[stamp,loading?'Refreshing…':''].filter(Boolean).join(' · '))
}
function select(k){
 clearPreview()
 focusCode=k
 for(let e of list.children)e.classList.toggle('active',e.dataset.code===k)
 center([k,...orig],k);draw()
 details.innerHTML='<div class="hero"><button title="Close flight details">'+icon('close')+'</button><h2 id="destName"></h2><small></small></div>'
 $('#destName').textContent=A[k].city+' · '+k
 $('#details .hero small').textContent=A[k].name+' · '+A[k].country
 $('#details button').onclick=()=>details.close()
 details.style.setProperty('--cols',orig.length)
 const controls=add(details,'div','')
 controls.className='comparison'
 const summary=add(controls,'div','')
 summary.setAttribute('aria-live','polite')
 const days=add(controls,'div','')
 days.className='days'
 const grid=add(details,'div','')
 grid.className='columns'
 grid.tabIndex=0
 let selected=-1
 const routes=orig.map(o=>{
  const pair=o+'-'+k
  const article=add(grid,'article','')
  const head=add(article,'div','')
  head.className='columnHead'
  const title=add(head,'h3',A[o].city+' ')
  add(title,'em',o)
  title.title=A[o].name
  const sub=add(head,'small',A[o].to[k].toLocaleString('en')+' km · ')
  const count=add(sub,'span','')
  const body=add(article,'div','')
  const saved=typeof savedFlights!=='undefined'&&savedFlights[pair]
  const info=typeof summaries!=='undefined'&&summaries[o]?.[k]
  let samples
  if(typeof flightNumbers!=='undefined'&&flightNumbers[pair])samples=add(article,'p','Sample numbers · '+flightNumbers[pair].join(', '))
  const url='https://whatflieswhere.com/from/'+o.toLowerCase()+'/to/'+k.toLowerCase()
  if(liveEnabled)liveLookup(article,pair)
  const nav=add(article,'nav','')
  link(nav,'Flight numbers','https://www.directflights.com/'+pair)
  link(nav,'Alternative timetable','https://www.flightconnections.com/flights-from-'+o.toLowerCase()+'-to-'+k.toLowerCase())
  link(nav,'WhatFliesWhere',url)
  link(nav,'ZborDirect','https://zbordirect.com/en/tools/schedule/'+o+'/'+k)
  return {o,k,url,count,body,info,samples,loading:true,flights:saved?saved.map(Week.flight):[],stamp:saved?'Saved December 2026':''}
 })
 const buttons=['All',...Week.labels].map((name,i)=>{
  const button=add(days,'button',name)
  add(button,'span','')
  button.onclick=()=>{
   selected=i-1
   grid.scrollTop=0
   update()
  }
  return button
 })
 function update(){
  if(!grid.isConnected)return
  const week=Week.labels.map((_,i)=>Week.compare(routes,i))
  const common=Week.labels.filter((_,i)=>week[i].first!==null)
  const loading=routes.some(r=>r.loading)
  const match=week[selected]
  const prefix=routes.length>1?'Shared departures':'Departure days'
  if(loading)summary.textContent='Checking schedules · '+routes.filter(r=>!r.loading).length+' of '+routes.length+' airports'
  else if(match){
   const day=Week.full[selected]
   const date=match.first===null?'':new Date(match.first).toLocaleDateString('en-GB',{timeZone:'UTC',day:'numeric',month:'short',year:'numeric'})
   summary.textContent=day+' · '+(date?(routes.length>1?'All airports · First overlap ':'Next scheduled date ')+date:match.incomplete?'Incomplete weekday data':routes.length>1?'No shared departure listed':'No departure listed')
  }else summary.textContent=prefix+' · '+(common.length===7?'Every day':common.join(', ')||(week[0].incomplete?'Incomplete weekday data':'None listed'))
  buttons.forEach((button,i)=>{
   const m=week[i-1]
   button.classList.toggle('shared',!!m&&m.first!==null)
   button.setAttribute('aria-pressed',String(i===selected+1))
   button.lastChild.textContent=!m?'Days':loading?'…':m.incomplete&&m.first===null?'?':m.count+'/'+routes.length
   button.title=!m?'All departures':Week.full[i-1]+' · '+(loading?'Checking schedules':m.incomplete&&!m.first?'Incomplete schedules':m.count+' of '+routes.length+' airports on the same day')
  })
  routes.forEach(route=>drawColumn(route,selected,loading?null:match?.first))
 }
 add(details,'footer','Counts show airports with overlapping departures. Times are local. +1 means next day. Confirm dates with the airline.')
 update()
 details.showModal()
 routes.forEach(route=>loadRoute(route,update))
}
details.onclick=e=>{const r=details.getBoundingClientRect();if(e.target===details&&(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom))details.close()}
const canvas=$('canvas'),c=canvas.getContext('2d'),proj=d3.geoOrthographic().precision(.45),path=d3.geoPath(proj,c),grid=d3.geoGraticule().step([15,15])()
let W,H,X,Y,R,zoom=1,lon=-22,lat=27,points=[],drag,frame
const clamp=(v,l,h)=>Math.max(l,Math.min(v,h))
function resize(){
 let d=Math.min(devicePixelRatio,2)
 W=canvas.clientWidth;H=canvas.clientHeight;X=W/2;Y=H*.475
 canvas.width=W*d;canvas.height=H*d;c.setTransform(d,0,0,d,0,0);draw()
}
function center(keys,target){
 let ps=keys.map(k=>A[k].p)
 ;[lon,lat]=d3.geoCentroid({type:'MultiPoint',coordinates:ps})
 if(!isFinite(lon)||!isFinite(lat)){lon=-22;lat=27}
 if(target){[lon,lat]=d3.geoInterpolate([lon,lat],A[target].p)(.48)}
 else lat=clamp(lat*.65,-55,55)
}
function reset(){
 zoom=1;center(orig)
 if(orig.join()==='JFK,VIE'){lon=-23;lat=27}
 draw()
}
function draw(){cancelAnimationFrame(frame);frame=requestAnimationFrame(paint)}
function dot(x,y,r,color){c.beginPath();c.arc(x,y,r,0,2*Math.PI);c.fillStyle=color;c.fill()}
function paint(){
 if(!W||!land)return
 c.clearRect(0,0,W,H)
 for(let i=1;i<650;i++)dot((i*137.27%997)/997*W,(i*i*31.29%991)/991*H,.35+i%7*.09,'rgba(165,204,255,'+(.12+i%9*.05)+')')
 R=Math.min(W*.455,H*.415)*zoom
 proj.translate([X,Y]).scale(R).rotate([-lon,-lat])
 let glow=c.createRadialGradient(X,Y,R*.97,X,Y,R*1.28)
 ;['#549fffaa','#1f73ff29','#2568ef00'].forEach((v,i)=>glow.addColorStop([0,.27,1][i],v))
 dot(X,Y,R*1.28,glow)
 let sea=c.createRadialGradient(X-R*.32,Y-R*.5,0,X,Y,R)
 sea.addColorStop(0,'#183b6b');sea.addColorStop(.8,'#0a1d3d');sea.addColorStop(1,'#153665')
 dot(X,Y,R,sea)
 c.save();c.clip()
 c.beginPath();path(land)
 let fill=c.createLinearGradient(X-R,Y-R,X+R*.3,Y+R)
 fill.addColorStop(0,'#648bb7');fill.addColorStop(.5,'#345987');fill.addColorStop(1,'#162b4c')
 c.fillStyle=fill;c.fill();c.lineWidth=.75;c.strokeStyle='#81b0e580';c.stroke()
 c.save();c.clip();c.fillStyle='#b9daff30'
 for(let y=0;y<H;y+=4)for(let x=0;x<W;x+=4)c.fillRect(x,y,1.15,1.15)
 c.restore()
 c.beginPath();path(borders);c.strokeStyle='#0c2046b0';c.stroke()
 c.beginPath();path(grid);c.strokeStyle='#a1ccff24';c.stroke()
 let rim=c.createRadialGradient(X,Y,R*.77,X,Y,R)
 rim.addColorStop(0,'#2266ff00');rim.addColorStop(.88,'#308bff38');rim.addColorStop(1,'#8bdcffc9')
 dot(X,Y,R,rim);c.restore();c.lineWidth=1.3;c.strokeStyle='#a2d9ff';c.stroke()
 let visible=k=>d3.geoDistance(A[k].p,[lon,lat])<Math.PI/2, active=hover||focusCode
 function connect(k,highlight){
 for(let o of orig){
 let a=A[o].p,b=A[k].p
 if(!visible(o)&&!visible(k))continue
 c.beginPath()
 if(visible(o)&&visible(k)){
 let [x,y]=proj(a),[u,v]=proj(b),lift=Math.min(R*.52,Math.hypot(u-x,v-y)*.34)
 c.moveTo(x,y);c.quadraticCurveTo((x+u)/2+lift*((x+u)/2-X)/R,(y+v)/2-lift,u,v)
 }else path({type:'LineString',coordinates:[a,b]})
 c.strokeStyle=highlight?'#bcfff6':active?'#51ead427':'#59eddf78'
 c.lineWidth=highlight?2:1;c.stroke()
 }}
 results.forEach(k=>connect(k,false));if(active)connect(active,true)
 points=[]
 for(let k of results)if(visible(k)){
 let [x,y]=proj(A[k].p);points.push({x,y,k})
 c.globalAlpha=active&&active!==k?.42:1
 dot(x,y,6,'#39fbe12b');dot(x,y,3.8,'#103b51');dot(x,y,2.9,'#66ffe3')
 c.globalAlpha=1
 }
 let labels=[]
 function pin(k,orange){
 if(!visible(k))return
 let [x,y]=proj(A[k].p),col=orange?'#ffb25d':'#7bffed'
 dot(x,y,13,col+'40');dot(x,y,7,'white');dot(x,y,5.5,col)
 let tx=clamp(x,26,W-26),ty=y<52?y+31:y-32
 if(x<0||x>W||y<0||y>H)return
 for(let j=0;j<20&&labels.some(([u,v])=>Math.abs(tx-u)<52&&Math.abs(ty-v)<29);j++)ty=y+(j%2?-1:1)*(32+30*Math.floor((j+1)/2))
 labels.push([tx,ty])
 c.beginPath();c.roundRect(tx-24,ty-13,48,26,7);c.fillStyle=col;c.fill()
 c.fillStyle='#09162b';c.font='bold 14px Inter,sans-serif';c.textAlign='center';c.fillText(k,tx,ty+5)
 }
 orig.forEach(k=>pin(k,true));if(active)pin(active,false)
}
function scale(v){clearPreview();zoom=clamp(zoom*v,.65,9);draw()}
canvas.onwheel=e=>{e.preventDefault();scale(Math.exp(-e.deltaY*.0015))}
canvas.onpointerdown=e=>{clearPreview();canvas.setPointerCapture(e.pointerId);drag=[e.clientX,e.clientY,lon,lat];canvas.style.cursor='grabbing'}
function hit(e){let best,dist=e.pointerType==='touch'?15:8
 for(const p of points){let d=Math.hypot(p.x-e.offsetX,p.y-e.offsetY);if(d<dist){best=p.k;dist=d}}
 return best}
canvas.onpointermove=e=>{
 if(drag){lon=drag[2]-(e.clientX-drag[0])*65/R;lat=clamp(drag[3]+(e.clientY-drag[1])*65/R,-89,89);draw()}
 else if(e.pointerType==='mouse'){let k=hit(e);canvas.style.cursor=k?'pointer':'grab';identify(k,e.clientX,e.clientY)}
}
canvas.onpointerleave=clearPreview
canvas.onpointerup=e=>{
 if(drag&&Math.hypot(e.clientX-drag[0],e.clientY-drag[1])<5&&hit(e))select(hit(e))
 drag=null;canvas.style.cursor='grab'
}
canvas.onpointercancel=()=>drag=null
canvas.onkeydown=e=>{
 let n=['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].indexOf(e.key)
 if(n<0)return
 e.preventDefault();lon+=[-10,10,0,0][n];lat=clamp(lat+[0,0,10,-10][n],-89,89);draw()
}
$('[data-icon=plus]').onclick=()=>scale(1.3)
$('[data-icon=minus]').onclick=()=>scale(1/1.3)
$('[data-icon=target]').onclick=()=>{focusCode=null;list.querySelector('.active')?.classList.remove('active');reset()}
$('[data-icon=expand]').onclick=()=>document.body.classList.toggle('full')
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!document.querySelector('dialog[open]'))document.body.classList.remove('full')})
