import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Plus, X } from 'lucide-react'
import { categories, names, type Data, type Item } from './model'
import { deleteDraft, getDraft, putDraft } from './storage'

export function Modal({title,children,close}: {title:string;children:ReactNode;close:()=>void}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(()=>{const dialog=ref.current!;dialog.showModal();return ()=>dialog.close()},[])
  return <dialog ref={ref} aria-labelledby="modal-title" onCancel={e=>{e.preventDefault();close()}} onClick={e=>{if(e.target===e.currentTarget)close()}}>
    <div className="modal-body"><div className="panel-head"><h2 id="modal-title">{title}</h2><button className="icon push" aria-label="Закрыть" onClick={close}><X size={20}/></button></div>{children}</div>
  </dialog>
}
export function DraftInput({draftKey,value,onChange,enabled,placeholder,label}: {draftKey:string;value:string;onChange:(v:string)=>void;enabled:boolean;placeholder?:string;label:string}) {
  const [error,setError] = useState(false)
  const [ready,setReady] = useState(false)
  const typed = useRef(false)
  const [retry,setRetry] = useState(0)
  useEffect(()=>{
    let active=true
    if(!enabled){setReady(true);return}
    getDraft(draftKey).then(saved=>{if(active&&!typed.current&&typeof saved==='string')onChange(saved)}).catch(()=>{if(active)setError(true)}).finally(()=>{if(active)setReady(true)})
    return ()=>{active=false}
  },[draftKey,enabled])
  useEffect(()=>{
    if(!enabled||!ready||!typed.current)return
    const id=window.setTimeout(()=>{putDraft(draftKey,value).then(()=>setError(false)).catch(()=>setError(true))},350)
    return ()=>window.clearTimeout(id)
  },[draftKey,value,enabled,ready,retry])
  return <><textarea aria-label={label} value={value} placeholder={placeholder} onChange={e=>{typed.current=true;onChange(e.target.value)}}/>
    {error&&<button type="button" className="error" onClick={()=>setRetry(r=>r+1)}>Не удалось сохранить черновик. Повторить</button>}</>
}
export function ItemForm({item,existing,demo,save,remove}: {item:Item;existing:boolean;demo:boolean;save:(i:Item)=>Promise<boolean>;remove:()=>Promise<boolean>}) {
  const [value,set] = useState(item)
  const [error,setError] = useState('')
  const [busy,setBusy] = useState(false)
  const key = item.kind+':'+(existing?item.id:item.date)
  const update = (patch:Partial<Item>)=>set(v=>({...v,...patch}))
  async function submit(e:FormEvent) {
    e.preventDefault()
    if(busy)return
    if(!value.title.trim()){setError('Введите название или текст заметки.');return}
    if(value.kind==='event' && value.endDate!+value.end!<=value.date+value.start!){setError('Окончание должно быть позже начала.');return}
    setBusy(true)
    const saved=await save({...value,title:value.title.trim()})
    if(saved&&!demo)void deleteDraft(key).catch(()=>{})
    if(!saved){setError('Не удалось сохранить изменения. Повторите попытку.');setBusy(false)}
  }
  const checkable = value.kind==='event'||value.kind==='task'
  return <form className="edit-form" onSubmit={submit}>
    {value.kind==='note' ? <label>Текст<DraftInput draftKey={key} enabled={!demo} label="Текст заметки" value={value.title} onChange={title=>update({title})}/></label> :
      <label>Название<input required autoFocus value={value.title} onChange={e=>update({title:e.target.value})}/></label>}
    <label>{value.kind==='habit'?'Начало отслеживания':'Дата'}<input type="date" required value={value.date} onChange={e=>update({date:e.target.value,endDate:value.endDate===value.date?e.target.value:value.endDate})}/></label>
    {value.kind==='event'&&<div className="fields"><label>Начало<input type="time" required value={value.start} onChange={e=>update({start:e.target.value})}/></label>
      <label>Дата окончания<input type="date" required value={value.endDate} onChange={e=>update({endDate:e.target.value})}/></label>
      <label>Окончание<input type="time" required value={value.end} onChange={e=>update({end:e.target.value})}/></label>
      <label>Место<input value={value.place??''} onChange={e=>update({place:e.target.value})}/></label></div>}
    {checkable&&<label>Категория<select value={value.category??''} onChange={e=>update({category:e.target.value})}><option value="">Без категории</option>{Object.keys(categories).map(c=><option key={c}>{c}</option>)}</select></label>}
    {(value.kind==='task'||value.kind==='expense')&&<label>{value.kind==='task'?'Оценка, мин':'Сумма'}<input type="number" min={value.kind==='expense'?0.01:0} step={value.kind==='expense'?.01:1} required={value.kind==='expense'} value={value.amount??''} onChange={e=>update({amount:e.target.value===''?undefined:e.target.valueAsNumber})}/></label>}
    {value.kind==='habit'&&<label>Как отмечать<select value={value.auto??''} onChange={e=>update({auto:e.target.value as Item['auto']})}><option value="">Вручную</option><option value="water">По цели воды</option><option value="reading">По цели чтения</option></select></label>}
    {value.kind!=='note'&&<label>Комментарий<DraftInput draftKey={key} enabled={!demo} label="Комментарий" value={value.note??''} onChange={note=>update({note})}/></label>}
    {checkable&&<fieldset><legend>{value.kind==='task'?'Подзадачи':'Чек-лист'}</legend>
      {(value.checklist??[]).map((c,i)=><div className="check-row" key={i}><input type="checkbox" aria-label="Выполнено" checked={c.done} onChange={e=>update({checklist:value.checklist!.map((x,j)=>i===j?{...x,done:e.target.checked}:x)})}/>
        <input aria-label={'Пункт '+(i+1)} required value={c.text} onChange={e=>update({checklist:value.checklist!.map((x,j)=>i===j?{...x,text:e.target.value}:x)})}/>
        <button type="button" className="icon" aria-label="Удалить пункт" onClick={()=>update({checklist:value.checklist!.filter((_,j)=>i!==j)})}><X size={15}/></button></div>)}
      <button type="button" className="chip" onClick={()=>update({checklist:[...(value.checklist??[]),{text:'',done:false}]})}><Plus size={14}/> Добавить пункт</button></fieldset>}
    {(checkable||value.kind==='reminder')&&<label className="check-row"><input type="checkbox" checked={!!value.done} onChange={e=>update({done:e.target.checked})}/> Выполнено</label>}
    {error&&<p role="alert" className="error">{error}</p>}
    <div className="form-actions"><button className="primary" disabled={busy}>Сохранить</button>
      {existing&&<button type="button" className="chip danger" disabled={busy} onClick={async()=>{if(confirm('Удалить запись?')){setBusy(true);if(!await remove()){setBusy(false);setError('Не удалось удалить запись.')}}}}>Удалить</button>}</div>
  </form>
}
export function SettingsForm({initial,save}: {initial:Data['settings'];save:(s:Data['settings'])=>Promise<boolean>}) {
  const [s,set]=useState(initial)
  const [error,setError]=useState('')
  const [busy,setBusy]=useState(false)
  const numbers = {water:'Стаканов воды в день',steps:'Шагов в день',reading:'Страниц в день',focus:'Фокус-сессий в день',budget:'Дневной бюджет'}
  return <form className="edit-form" onSubmit={async e=>{
    e.preventDefault()
    if(s.dayStart>=s.dayEnd){setError('Конец дня должен быть позже начала.');return}
    setBusy(true)
    if(!await save(s))setError('Не удалось сохранить настройки.')
    setBusy(false)
  }}>
    <div className="fields">
      <label>Имя<input value={s.name} onChange={e=>set({...s,name:e.target.value})}/></label>
      <label>Тема<select value={s.theme} onChange={e=>set({...s,theme:e.target.value})}><option value="light">Светлая</option><option value="dark">Тёмная</option></select></label>
      {Object.entries(numbers).map(([k,label])=><label key={k}>{label}<input required type="number" min={k==='budget'?0:1} step={k==='budget'?.01:1} value={s[k as keyof typeof numbers]} onChange={e=>set({...s,[k]:e.target.valueAsNumber})}/></label>)}
      <label>Валюта<input maxLength={8} required value={s.currency} onChange={e=>set({...s,currency:e.target.value})}/></label>
      <label>Начало дня<input type="time" required value={s.dayStart} onChange={e=>set({...s,dayStart:e.target.value})}/></label>
      <label>Конец дня<input type="time" required value={s.dayEnd} onChange={e=>set({...s,dayEnd:e.target.value})}/></label>
    </div>{error&&<p className="error" role="alert">{error}</p>}
    <button className="primary" disabled={busy}>Сохранить настройки</button>
  </form>
}
export function Choice({choose}: {choose:(kind:Item['kind'])=>void}) {
  return <div className="choices">{Object.entries(names).map(([k,name])=><button className="chip" key={k} onClick={()=>choose(k as Item['kind'])}><Plus size={16}/>{name}</button>)}</div>
}
