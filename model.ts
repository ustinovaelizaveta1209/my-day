export type Kind = 'task' | 'event' | 'note' | 'reminder' | 'expense' | 'habit'
export type Item = {
  id: string; kind: Kind; title: string; date: string; created: number
  category?: string; note?: string; place?: string; start?: string; end?: string; endDate?: string
  amount?: number; done?: boolean; star?: boolean; checklist?: { text: string; done: boolean }[]
  marks?: string[]; auto?: 'water' | 'reading' | ''
}
export type Day = { water?: number; steps?: number; pages?: number; mood?: number; journal?: string; review?: string }
export type Timer = { id: string; duration: number; left: number; ends: number | null; task: string }
export type Session = { id: string; date: string; minutes: number; task: string }
export type Data = {
  version: 1; items: Item[]; days: Record<string, Day>; sessions: Session[]; timer: Timer | null;
  settings: { name: string; theme: string; scene: string; water: number; steps: number; focus: number; reading: number;
    budget: number; currency: string; book: string; totalPages: number; page: number; dayStart: string; dayEnd: string }
}
export const names: Record<Kind, string> = { task:'Задача', event:'Событие', note:'Заметка', reminder:'Напоминание', expense:'Расход', habit:'Привычка' }
export const categories: Record<string,string> = { Работа:'#7060dc', Личное:'#d4547e', Здоровье:'#07886b', Дом:'#ad6a08', Учёба:'#2082b7' }
export const empty = (): Data => ({ version:1, items:[], days:{}, sessions:[], timer:null,
  settings:{ name:'', theme:'light', scene:'auto', water:8, steps:8000, focus:6, reading:20, budget:0, currency:'₽',
    book:'', totalPages:0, page:0, dayStart:'06:00', dayEnd:'22:00' } })
const pad = (n: number) => String(n).padStart(2,'0')
export function dateKey(date = new Date()) { return [date.getFullYear(),pad(date.getMonth()+1),pad(date.getDate())].join('-') }
export function shift(key: string, days: number) {
  const d = new Date(key+'T12:00:00')
  d.setDate(d.getDate()+days)
  return dateKey(d)
}
export const pretty = (key: string, options: Intl.DateTimeFormatOptions) => new Date(key+'T12:00:00').toLocaleDateString('ru-RU',options)
export const number = (value: number) => value.toLocaleString('ru-RU',{maximumFractionDigits:2})
export const word = (n: number, forms: [string,string,string]) => forms[n%100 >= 11 && n%100 <= 14 ? 2 : n%10 === 1 ? 0 : n%10 >= 2 && n%10 <= 4 ? 1 : 2]
export const time = (date: Date) => date.toLocaleTimeString('ru-RU',{hour:'2-digit',minute:'2-digit'})
export const minute = (value: string) => Number(value.slice(0,2))*60 + Number(value.slice(3))
export const clock = (mins: number) => pad(Math.floor(mins/60)%24)+':'+pad(mins%60)
export const duration = (mins: number) => (mins >= 60 ? Math.floor(mins/60)+' ч ' : '') + (mins%60 || mins < 60 ? mins%60+' мин' : '')
export const daysBetween = (a: string,b: string) => (Date.parse(b)-Date.parse(a))/86400000
export const draft = (kind: Kind, date: string, title = ''): Item => ({id:crypto.randomUUID(), kind, date, title, created:Date.now(),
  ...(kind === 'event' ? {start:'09:00', end:'10:00', endDate:date, category:'Работа'} : {}) })
export const color = (item: Item) => categories[item.category ?? ''] || '#7060dc'
export function blocksFor(items: Item[], date: string) {
  const lanes: number[] = []
  return items.filter(item => item.kind === 'event' && item.date <= date && (item.endDate ?? item.date) >= date)
    .map(item => ({item, start:item.date < date ? 0 : minute(item.start!), end:(item.endDate ?? item.date)>date ? 1440 : minute(item.end!)}))
    .filter(b => b.end > b.start)
    .sort((a,b) => a.start-b.start || a.end-b.end)
    .map(block => {
      const open = lanes.findIndex(end => end <= block.start)
      const lane = open < 0 ? lanes.length : open
      lanes[lane] = block.end
      return {...block,lane}
    })
}
export type Block = ReturnType<typeof blocksFor>[number]
export function occupied(blocks: Block[], from = 0, to = 1440) {
  let total = 0
  let cursor = from
  for (const block of blocks) {
    const start = Math.max(cursor, block.start)
    const end = Math.min(to, block.end)
    if (end > start) { total += end-start; cursor = end }
  }
  return total
}
export function moveEvent(item: Item, offset: number): Item {
  const start = minute(item.start!) + offset
  const end = minute(item.end!) + offset
  return {...item, date:shift(item.date,Math.floor(start/1440)), endDate:shift(item.endDate ?? item.date,Math.floor(end/1440)),
    start:clock((start+1440)%1440),end:clock((end+1440)%1440)}
}
export function habitDone(data: Data, item: Item, date: string) {
  const day = data.days[date] ?? {}
  if (date < item.date) return false
  if (item.auto === 'water') return (day.water ?? 0) >= data.settings.water
  if (item.auto === 'reading') return (day.pages ?? 0) >= data.settings.reading
  return item.marks?.includes(date) ?? false
}
export function streak(data: Data,item: Item,date: string) {
  let cursor = habitDone(data,item,date) ? date : shift(date,-1)
  let count = 0
  while (habitDone(data,item,cursor)) { count++; cursor = shift(cursor,-1) }
  return count
}
export function settle(data: Data, now = Date.now()): Data {
  const t = data.timer
  if (!t?.ends || t.ends > now) return data
  return {...data, timer:null, sessions:data.sessions.some(s=>s.id===t.id) ? data.sessions :
    [...data.sessions,{id:t.id,date:dateKey(new Date(t.ends)),minutes:t.duration,task:t.task}]}
}
export function demo(today: string): Data {
  const d = empty()
  d.settings = {...d.settings,name:'Саша',book:'Лето на севере',totalPages:280,page:96,budget:2000,scene:'day'}
  d.days[today] = {water:3,steps:4280,pages:12,mood:3,journal:'Утром успела прогуляться до парка.'}
  d.items = [
    {...draft('event',today,'Работа над проектом'),start:'09:00',end:'11:00',checklist:[{text:'Набросать структуру',done:true},{text:'Собрать материалы',done:false}]},
    {...draft('event',today,'Встреча с командой'),start:'11:30',end:'12:15',category:'Учёба',place:'Онлайн'},
    {...draft('event',today,'Обед и прогулка'),start:'13:00',end:'14:00',category:'Здоровье'},
    {...draft('event',today,'Разобрать почту'),start:'15:00',end:'16:00',category:'Дом'},
    {...draft('event',today,'Собрать план на завтра'),start:'16:30',end:'17:15',category:'Работа'},
    {...draft('event',today,'Ужин с друзьями'),start:'18:30',end:'20:00',category:'Личное'},
    {...draft('task',today,'Закончить план проекта'),category:'Работа',star:true,amount:90},
    {...draft('task',today,'Записаться к стоматологу'),category:'Здоровье',star:true,amount:15},
    {...draft('task',today,'Оплатить интернет'),category:'Дом',star:true,done:true,amount:10},
    {...draft('task',today,'Ответить на приглашение'),category:'Личное',amount:5},
    {...draft('note',today,'В презентации начать с примера из практики.'),created:new Date(today+'T08:12').getTime()},
    {...draft('note',today,'Выбрать маршрут на воскресенье.'),created:new Date(today+'T09:05').getTime()},
    draft('reminder',shift(today,-1),'Полить растения'),
    draft('reminder',shift(today,2),'Оплатить телефон'),
    draft('reminder',shift(today,12),'Поездка за город'),
    {...draft('expense',today,'Обед'),amount:510},
    ...['Вода','Чтение','Прогулка','Дневник'].map((name,i)=>({...draft('habit',shift(today,-7),name),marks:i===2?[today,shift(today,-1)]:[shift(today,-1),shift(today,-2)]}))
  ]
  d.sessions = [0,0,1,2,2,3,4,5].map((days,i)=>({id:'demo-'+i,date:shift(today,-days),minutes:i%2?25:50,task:''}))
  return d
}
