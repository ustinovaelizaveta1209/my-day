import { empty, names, type Data, type Item, type Kind } from './model'

let connection: Promise<IDBDatabase> | undefined
function database() {
  return connection ??= new Promise<IDBDatabase>((resolve,reject) => {
    const request = indexedDB.open('my-day-planner',1)
    request.onupgradeneeded = () => request.result.createObjectStore('planner')
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  }).catch(error => { connection = undefined; throw error })
}
async function request<T>(mode: IDBTransactionMode, operation: (store: IDBObjectStore) => IDBRequest<T>) {
  const db = await database()
  return new Promise<T>((resolve,reject) => {
    const tx = db.transaction('planner',mode)
    const result = operation(tx.objectStore('planner'))
    tx.oncomplete = () => resolve(result.result)
    tx.onabort = tx.onerror = () => reject(tx.error ?? result.error)
  })
}
export async function load() {
  const saved = await request('readonly',store=>store.get('data'))
  return saved === undefined ? empty() : validate(saved)
}
export async function save(update: (previous: Data) => Data) {
  const db = await database()
  return new Promise<Data>((resolve,reject) => {
    const tx = db.transaction('planner','readwrite')
    const store = tx.objectStore('planner')
    const read = store.get('data')
    let next: Data
    let failure: unknown
    read.onsuccess = () => {
      try {
        next = update(read.result === undefined ? empty() : validate(read.result))
        store.put(next,'data')
      } catch (error) {
        failure = error
        tx.abort()
      }
    }
    tx.oncomplete = () => resolve(next)
    tx.onabort = tx.onerror = () => reject(failure ?? tx.error)
  })
}
export const getDraft = (key: string) => request('readonly',store=>store.get('draft:'+key))
export const putDraft = (key: string, value: string) => request('readwrite',store=>store.put(value,'draft:'+key))
export const deleteDraft = (key: string) => request('readwrite',store=>store.delete('draft:'+key))

const obj = (v: unknown): v is Record<string,unknown> => !!v && typeof v === 'object' && !Array.isArray(v)
const integer = (v: unknown, min=0) => typeof v === 'number' && Number.isSafeInteger(v) && v >= min
const positive = (v: unknown) => typeof v === 'number' && Number.isFinite(v) && v >= 0
const str = (v: unknown) => typeof v === 'string'
const date = (v: unknown) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && Number.isFinite(Date.parse(v)) && new Date(v).toISOString().slice(0,10) === v
const time = (v: unknown) => typeof v === 'string' && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(v)
function isItem(v: unknown): v is Item {
  return obj(v) && typeof v.kind === 'string' && Object.hasOwn(names,v.kind as Kind) &&
    typeof v.id === 'string' && !!v.id && typeof v.title === 'string' && !!v.title.trim() && date(v.date) && integer(v.created) &&
    ['category','note','place'].every(k=>v[k] === undefined || str(v[k])) &&
    ['done','star'].every(k=>v[k] === undefined || typeof v[k] === 'boolean') &&
    (v.amount === undefined || positive(v.amount)) &&
    (v.checklist === undefined || Array.isArray(v.checklist) && v.checklist.every(c=>obj(c)&&str(c.text)&&typeof c.done==='boolean')) &&
    (v.marks === undefined || Array.isArray(v.marks) && v.marks.every(date)) &&
    (v.auto === undefined || ['', 'water', 'reading'].includes(String(v.auto))) &&
    (v.kind !== 'event' || time(v.start) && time(v.end) && date(v.endDate) &&
      String(v.endDate)+String(v.end) > String(v.date)+String(v.start))
}
export function validate(value: unknown): Data {
  const err = () => { throw new Error('Файл не соответствует формату резервной копии планера.') }
  if (!obj(value) || value.version !== 1 || !Array.isArray(value.items) || !value.items.every(isItem) ||
      new Set(value.items.map(i=>i.id)).size !== value.items.length || !obj(value.days) ||
      !Array.isArray(value.sessions) || !obj(value.settings)) return err()
  for (const [key,day] of Object.entries(value.days)) {
    if (!date(key) || !obj(day) ||
      ['water','steps','pages','mood'].some(k=>day[k]!==undefined && !integer(day[k])) ||
      Number(day.mood)>4 || ['journal','review'].some(k=>day[k]!==undefined && !str(day[k]))) return err()
  }
  if (!value.sessions.every(s=>obj(s)&&str(s.id)&&date(s.date)&&integer(s.minutes,1)&&str(s.task)) ||
      new Set(value.sessions.map(s=>s.id)).size !== value.sessions.length) return err()
  const t = value.timer
  if (t !== null && (!obj(t)||!str(t.id)||!str(t.task)||![25,50].includes(Number(t.duration))||
      !integer(t.left)||Number(t.left)>Number(t.duration)*60000||
      t.ends!==null && !integer(t.ends,1))) return err()
  const groups = new Map<string,number>()
  for (const i of value.items) if (i.kind === 'task' && i.star) {
    const count = (groups.get(i.date) ?? 0) + 1
    if (count > 3) return err()
    groups.set(i.date,count)
  }
  const settings = { ...empty().settings, ...value.settings }
  if (!['light','dark'].includes(String(settings.theme)) || !['auto','morning','day','evening','night'].includes(String(settings.scene)) ||
      ['name','book','currency'].some(k=>!str(settings[k as keyof typeof settings])) ||
      ['water','steps','reading','focus'].some(k=>!integer(settings[k as keyof typeof settings],1)) ||
      !positive(settings.budget)||!integer(settings.page)||!integer(settings.totalPages)|| Number(settings.page)>Number(settings.totalPages)||
      !time(settings.dayStart)||!time(settings.dayEnd)||String(settings.dayStart)>=String(settings.dayEnd)) return err()
  return {...value,settings} as Data
}
