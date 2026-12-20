// Calendar dates use UTC midnight so daylight-saving changes don't shift weekdays.
const Week = (() => {
 const labels = ['Mon','Tue','Wed','Thu','Fri','Sat','Sun']
 const full = ['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday']
 const day = 86400000
 function parseDays(value){
  const text=value.trim().toLowerCase()
  if(text==='daily'||text==='every day')return labels.map((_,i)=>i)
  if(text==='weekdays')return [0,1,2,3,4]
  if(text==='weekends')return [5,6]
  const days=new Set()
  const index=s=>full.findIndex((v,i)=>[v,labels[i]].some(w=>w.toLowerCase()===s))
  for(const part of text.split(/\s*(?:,|&|\band\b)\s*/)){
   const range=part.split(/\s*(?:-|–|\bto\b)\s*/).map(index)
   if(range.includes(-1)||range.length>2)return null
   let i=range[0]
   days.add(i)
   while(i!==range[range.length-1]){
    i=(i+1)%7
    days.add(i)
   }
  }
  return [...days]
 }
 function flight([carrier,time,pattern,aircraft,season='']){
  let begin=-Infinity,end=Infinity,known=true
  if(season){
   const match=season.trim().match(/^(From|Until) ([A-Za-z]+ \d{1,2}, \d{4})$/i)
   const date=match?Date.parse(match[2]+' UTC'):NaN
   if(!Number.isFinite(date))known=false
   else if(match[1].toLowerCase()==='from')begin=date
   else end=date
  }
  return {carrier,time,pattern,aircraft,season,days:parseDays(pattern),begin,end,known}
 }
 function today(){
  const now=new Date()
  return Date.UTC(now.getFullYear(),now.getMonth(),now.getDate())
 }
 function dated(row,start=today()){
  const dates=new Set(row.dates.map(d=>Date.parse(d+'T00:00:00Z')).filter(d=>d>=start).sort((a,b)=>a-b))
  if(!dates.size)return null
  const days=[...new Set([...dates].map(d=>(new Date(d).getUTCDay()+6)%7))].sort()
  const carrier=[row.airline,row.number].filter(Boolean).join(' · ')
  const time=row.departure+' → '+row.arrival
  const pattern=days.map(i=>labels[i]).join(', ')
  return {carrier,time,pattern,aircraft:row.duration,known:true,dates,days,begin:Math.min(...dates),end:Math.max(...dates)}
 }
 function operates(f,date){
  return f.known&&f.begin<=date&&date<=f.end&&(!f.dates||f.dates.has(date))&&f.days?.includes((new Date(date).getUTCDay()+6)%7)
 }
 function compare(routes,weekday,start=today()){
  // Include exact service dates as well as the start of each recurring schedule.
  const groups=routes.map(route=>route.flights.filter(f=>f.days?.includes(weekday)&&f.known&&f.end>=start))
  const candidates=new Set([start])
  for(const group of groups)for(const f of group){
   if(f.dates){
    for(const date of f.dates)if(date>=start&&(new Date(date).getUTCDay()+6)%7===weekday)candidates.add(date)
   }else if(f.begin>start)candidates.add(f.begin)
  }
  const incomplete=routes.some(r=>!r.flights.length||r.loading||r.flights.some(f=>!f.days||!f.known))
  let first=null,count=0
  for(const from of [...candidates].sort((a,b)=>a-b)){
   const date=from+((weekday+8-new Date(from).getUTCDay())%7)*day
   count=Math.max(count,groups.filter(group=>group.some(f=>operates(f,date))).length)
   if(count===groups.length){first=date;break}
  }
  return {first,count,incomplete}
 }
 return {labels,full,flight,dated,operates,compare}
})()
