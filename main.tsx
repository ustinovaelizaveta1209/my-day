import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { ArrowUp, Bell, BookOpen, CalendarDays, Check, ChevronLeft, ChevronRight, CircleCheck, Droplet,
  Flame, Footprints, House, ListTodo, Moon, NotebookPen, Plus, Search, Settings, Smile, Star, Sun, Sunrise,
  Sunset, Timer as TimerIcon, Wallet, X } from 'lucide-react'
import { blocksFor, color, dateKey, daysBetween, demo, draft, duration, empty, habitDone, minute, moveEvent,
  names, number, pretty, settle, shift, streak, time, word, type Data, type Day, type Item, type Kind } from './model'
import { deleteDraft, load, save, validate } from './storage'
import { Dial, range, Schedule } from './schedule'
import { Choice, DraftInput, ItemForm, Modal, SettingsForm } from './forms'
import './style.css'

type Dialog = 'new'|'search'|'settings'|'review'|'water'|'steps'|'reading'|'budget'|'upcoming'|'replace'|Item
const moods = ['Очень тяжело','Тяжело','Нормально','Хорошо','Отлично']
const moodIcons = ['▂','▂▃','▂▃▄','▂▃▄▅','▂▃▄▅▆']
const dayOptions = {weekday:'long',day:'numeric',month:'long'} as const
const scenes = [{id:'morning',label:'Утро',icon:Sunrise},{id:'day',label:'День',icon:Sun},{id:'evening',label:'Вечер',icon:Sunset},{id:'night',label:'Ночь',icon:Moon}]
const percent = (v:number,max:number)=>max>0?Math.max(0,Math.min(100,v/max*100)):0
const metricNumber = (n:number,step=1)=>Number.isFinite(n)&&n>=0&&Math.abs(n/step-Math.round(n/step))<.000001

function Progress({value,max}: {value:number;max:number}) {
  return <div className="progress" role="progressbar" aria-label="Прогресс" aria-valuenow={Math.round(percent(value,max))}><i style={{width:percent(value,max)+'%'}}/></div>
}
function Header({icon,title,sub,kind='violet',children}: {icon:ReactNode;title:string;sub?:ReactNode;kind?:string;children?:ReactNode}) {
  return <div className="panel-head"><span className={'tile-icon '+kind}>{icon}</span><div><h2>{title}</h2>{sub&&<p>{sub}</p>}</div>{children}</div>
}
function Metric({icon,title,value,units,sub,current,max,kind,action,quick,quickLabel}: {
  icon:ReactNode;title:string;value:string;units?:string;sub:string;current?:number;max?:number;kind:string;
  action:()=>void;quick?:()=>void;quickLabel?:string
}) {
  return <div className={'metric '+kind}><button className="metric-main" onClick={action}>
    <span className="metric-label"><span className="tile-icon">{icon}</span>{title}</span>
    <span className="metric-value">{value} <small>{units}</small></span><span className="metric-sub">{sub}</span>
    {current!==undefined&&max!==undefined&&<Progress value={current} max={max}/>}</button>
    {quick&&<button className="metric-quick icon" title={quickLabel} aria-label={quickLabel} onClick={quick}>{kind==='violet'?'+10':<Plus size={16}/>}</button>}
  </div>
}
function Landscape() {
  return <div className="landscape" aria-hidden="true"><div className="sun-disc"/><div className="cloud cloud-a"/><div className="cloud cloud-b"/>
    <div className="ridge ridge-a"/><div className="ridge ridge-b"/><div className="ridge ridge-c"/><div className="ridge ridge-d"/>
    <div className="island island-a"/><div className="island island-b"/><div className="tree tree-a"/><div className="tree tree-b"/><div className="tree tree-c"/><div className="grain"/></div>
}

function App() {
  const [personal,setPersonal]=useState<Data|null>(null)
  const [sample,setSample]=useState<Data|null>(null)
  const [readError,setReadError]=useState(false)
  const [loadKey,reload]=useState(0)
  const [now,setNow]=useState(new Date())
  const [selected,setSelected]=useState('')
  const [dialog,setDialog]=useState<Dialog|null>(null)
  const [notesOpen,setNotesOpen]=useState(false)
  const notesToggle=useRef<HTMLButtonElement>(null)
  const notesClose=useRef<HTMLButtonElement>(null)
  const [query,setQuery]=useState('')
  const [quick,setQuick]=useState('')
  const [notice,setNotice]=useState('')
  const [saving,setSaving]=useState(false)
  const [failed,setFailed]=useState(false)
  const [mode,setMode]=useState(25)
  const [timerTask,setTimerTask]=useState('')
  const [priority,setPriority]=useState<Item>()
  const [restore,setRestore]=useState<Data|null>(null)
  const [importError,setImportError]=useState('')
  const stateRef=useRef<Data>(empty())
  const demoRef=useRef(false)
  const pending=useRef(false)
  const retry=useRef<((d:Data)=>Data)|null>(null)
  const ready=useRef(false)
  const data=sample??personal??stateRef.current
  const isDemo=sample!==null
  const today=dateKey(now)
  const dayKey=selected||today
  const nextDay=shift(dayKey,1)
  const day=data.days[dayKey]??{}
  const settings=data.settings
  const activeNow=dayKey===today?minute(time(now)):null
  const tasks=data.items.filter(i=>i.kind==='task'&&i.date===dayKey)
  const starred=tasks.filter(i=>i.star)
  const done=tasks.filter(i=>i.done).length
  const blocks=blocksFor(data.items,dayKey)
  const current=activeNow===null?undefined:blocks.find(b=>b.start<=activeNow&&b.end>activeNow)
  const future=blocks.filter(b=>activeNow===null||b.start>activeNow)
  const upcoming=current?[current,...future.slice(0,2)]:future.slice(0,2)
  const notes=data.items.filter(i=>i.kind==='note'&&i.date===dayKey).sort((a,b)=>a.created-b.created)
  const expenses=data.items.filter(i=>i.kind==='expense'&&i.date===dayKey)
  const spent=expenses.reduce((sum,i)=>sum+Math.round((i.amount??0)*100),0)/100
  const balance=settings.budget-spent
  const reminders=data.items.filter(i=>i.kind==='reminder').sort((a,b)=>a.date.localeCompare(b.date))
  const attention=reminders.filter(i=>i.date<=shift(dayKey,2))
  const near=reminders.filter(i=>!i.done&&i.date>=dayKey)
  const habits=data.items.filter(i=>i.kind==='habit'&&i.date<=dayKey)
  const habitsDone=habits.filter(i=>habitDone(data,i,dayKey)).length
  const focus=data.sessions.filter(s=>s.date===dayKey)
  const focusMins=focus.reduce((sum,s)=>sum+s.minutes,0)
  const startWeek=shift(dayKey,-((new Date(dayKey+'T12:00').getDay()+6)%7))
  const week=Array.from({length:7},(_,i)=>shift(startWeek,i))
  const focusWeek=week.map(d=>data.sessions.filter(s=>s.date===d).reduce((sum,s)=>sum+s.minutes,0))
  const moodWeek=Array.from({length:7},(_,i)=>shift(dayKey,i-6))
  const weekSum=focusWeek.reduce((a,b)=>a+b,0)
  const t=data.timer
  const seconds=Math.max(0,Math.ceil((t?(t.ends===null?t.left:t.ends-now.getTime()):mode*60000)/1000))
  const hour=now.getHours()
  const autoScene=hour<5||hour>=22?'night':hour<11?'morning':hour<17?'day':'evening'
  const scene=settings.scene==='auto'?autoScene:settings.scene
  const greeting=({morning:'Доброе утро',day:'Добрый день',evening:'Добрый вечер',night:'Доброй ночи'})[autoScene]
  const closeNotes=()=>{
    setNotesOpen(false)
    notesToggle.current?.focus()
  }
  const close=()=>{setDialog(null);setRestore(null);setImportError('')}

  useEffect(()=>{
    let alive=true
    setReadError(false)
    load().then(d=>{if(alive){stateRef.current=d;ready.current=true;setPersonal(d)}}).catch(()=>{if(alive)setReadError(true)})
    return ()=>{alive=false}
  },[loadKey])
  useEffect(()=>{
    const tick=()=>setNow(new Date())
    const interval=setInterval(tick,500)
    document.addEventListener('visibilitychange',tick)
    return ()=>{clearInterval(interval);document.removeEventListener('visibilitychange',tick)}
  },[])
  useEffect(()=>{
    if(notesOpen)notesClose.current?.focus()
  },[notesOpen])
  useEffect(()=>{
    const root=document.documentElement
    root.dataset.theme=settings.theme
  },[settings.theme])
  useEffect(()=>{
    if(!notice)return
    const id=setTimeout(()=>setNotice(''),2700)
    return ()=>clearTimeout(id)
  },[notice])
  useEffect(()=>{
    if(t?.ends && t.ends<=now.getTime()&&!failed) void change(d=>settle(d),'Фокус-сессия завершена')
  },[t,now,failed])

  async function change(update:(d:Data)=>Data,message=''):Promise<boolean> {
    if(pending.current||!ready.current)return false
    if(demoRef.current){
      const next=update(stateRef.current)
      stateRef.current=next
      setSample(next)
      if(message)setNotice(message)
      return true
    }
    pending.current=true
    setSaving(true)
    try {
      const next=await save(update)
      stateRef.current=next
      setPersonal(next)
      retry.current=null
      setFailed(false)
      if(message)setNotice(message)
      return true
    } catch { retry.current=update;setFailed(true);return false }
    finally {pending.current=false;setSaving(false)}
  }
  function toggleDemo() {
    if(pending.current)return
    if(isDemo){demoRef.current=false;stateRef.current=personal!;setSample(null)}
    else {const preview=demo(today);demoRef.current=true;stateRef.current=preview;setSample(preview);setSelected('')}
    close()
  }
  const go=(date:string)=>setSelected(date===today?'':date)
  const put=(item:Item)=>change(d=>{
    const others=d.items.filter(i=>i.id!==item.id)
    const cap=item.kind==='task'&&item.star&&others.filter(i=>i.kind==='task'&&i.date===item.date&&i.star).length>=3
    return {...d,items:[...others,cap?{...item,star:false}:item].sort((a,b)=>a.created-b.created)}
  },'Изменения сохранены')
  const setDay=(patch:Day,message='')=>change(d=>({...d,days:{...d.days,[dayKey]:{...d.days[dayKey],...patch}}}),message)
  const open=(item:Item)=>setDialog(item)
  const add=(kind:Kind,date=dayKey)=>open(draft(kind,date))
  const mark=(item:Item)=>void put({...item,done:!item.done})
  const star=(item:Item)=>{
    if(!item.star&&starred.length>=3){setPriority(item);setDialog('replace')}
    else void put({...item,star:!item.star})
  }
  const adjustPage=(page:number,book=settings.book,totalPages=settings.totalPages)=>change(d=>{
    const delta=book===d.settings.book?page-d.settings.page:page
    return {...d,settings:{...d.settings,book,page,totalPages},days:{...d.days,[dayKey]:{...d.days[dayKey],pages:Math.max(0,(d.days[dayKey]?.pages??0)+delta)}}}
  },'Чтение обновлено')
  const progressMetrics=[{label:'Вода',value:day.water??0,goal:settings.water,kind:'blue'},
    {label:'Шаги',value:day.steps??0,goal:settings.steps,kind:'mint'},{label:'Фокус',value:focus.length,goal:settings.focus,kind:'violet'},
    {label:'Привычки',value:habitsDone,goal:habits.length,kind:'pink'}]
  function quickTask(e:React.FormEvent) {
    e.preventDefault()
    if(quick.trim())void put(draft('task',dayKey,quick.trim())).then(ok=>{if(ok)setQuick('')})
  }
  function timerAction() {
    void change(d=>{
      const active=d.timer
      const stamp=Date.now()
      if(!active)return {...d,timer:{id:crypto.randomUUID(),duration:mode,left:mode*60000,ends:stamp+mode*60000,task:timerTask}}
      if(active.ends&&active.ends<=stamp)return settle(d,stamp)
      return {...d,timer:active.ends?{...active,left:active.ends-stamp,ends:null}:{...active,ends:stamp+active.left}}
    })
  }
  function exportFile() {
    const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}))
    const a=document.createElement('a');a.href=url;a.download='мой-день-'+today+'.json';a.click()
    setTimeout(()=>URL.revokeObjectURL(url),2000)
  }
  if(!personal)return <main className="boot"><h1>Мой день</h1>{readError?<><p role="alert">Не удалось открыть хранилище планера.</p><button className="primary" onClick={()=>reload(v=>v+1)}>Повторить</button></>:<p>Открываю планер…</p>}</main>

  return <div className="layout">
    <nav className="rail" aria-label="Разделы планера">
      <button className="nav-add" aria-label="Создать запись" title="Создать запись" onClick={()=>setDialog('new')}><Plus size={24}/></button>
      <button className="icon nav-search" aria-label="Поиск" title="Поиск" onClick={()=>{setQuery('');setDialog('search')}}><Search size={20}/></button>
      <a href="#today" aria-label="Обзор дня" title="Обзор дня"><House size={20}/></a>
      <a href="#schedule" aria-label="Расписание" title="Расписание"><CalendarDays size={20}/></a>
      <a href="#tasks" aria-label="Задачи" title="Задачи"><ListTodo size={20}/></a>
      <a className="hide-phone" href="#habits" aria-label="Привычки" title="Привычки"><Flame size={20}/></a>
      <a className="hide-phone" href="#journal" aria-label="Дневник" title="Дневник"><Smile size={20}/></a>
      <button ref={notesToggle} className="icon mobile-notes" aria-label="Заметки" aria-expanded={notesOpen} aria-controls="day-notes" onClick={()=>notesOpen?closeNotes():setNotesOpen(true)}><NotebookPen size={20}/></button>
      <button className="icon rail-settings" aria-label="Настройки" title="Настройки" onClick={()=>setDialog('settings')}><Settings size={20}/></button>
    </nav>
    <main>
      <div className="topline" id="today"><div className="brand"><span><Sun size={18}/></span>Мой день</div>
        <div className="date-nav"><button className="icon" aria-label="Предыдущий день" onClick={()=>go(shift(dayKey,-1))}><ChevronLeft size={17}/></button>
          <input type="date" aria-label="Дата планера" value={dayKey} onChange={e=>{if(e.target.value)go(e.target.value)}}/>
          <button className="icon" aria-label="Следующий день" onClick={()=>go(nextDay)}><ChevronRight size={17}/></button>
          {selected&&<button className="chip" onClick={()=>go(today)}>Сегодня</button>}</div>
      </div>
      {isDemo&&<div className="demo-banner">Демонстрационный день <button className="chip" onClick={toggleDemo}>Вернуться к записям</button></div>}
      <section className={'hero scene-'+scene} aria-label="Обзор дня">
        <Landscape/>
        <div className="hero-copy"><div className="hero-date"><span/>{pretty(dayKey,dayOptions)}{dayKey===today&&' · '+time(now)}</div>
          <h1>{dayKey===today?greeting:'План дня'}{settings.name&&dayKey===today?<>,<br/><em>{settings.name}</em></>:null}</h1>
          <p>{starred.length?starred.filter(i=>i.done).length+' из '+starred.length+' главных задач выполнено':'Ваши задачи, события и привычки на день.'}</p>
          <div className="hero-stats"><div><small>Осталось задач</small><strong>{tasks.length-done} <span>/ {tasks.length}</span></strong></div>
            <div><small>Фокус</small><strong>{focus.length} <span>/ {settings.focus}</span></strong></div>
            <div><small>Привычки</small><strong>{habitsDone} <span>/ {habits.length}</span></strong></div></div>
          <div className="hero-actions"><button className="chip review" onClick={()=>setDialog('review')}><Moon size={15}/> Подвести итоги дня</button>
            <div className="scene-switch" aria-label="Время суток для пейзажа">{scenes.map(({id,label,icon:Icon})=><button key={id} className="icon" title={label} aria-label={label} aria-pressed={scene===id} onClick={()=>void change(d=>({...d,settings:{...d.settings,scene:d.settings.scene===id?'auto':id}}))}><Icon size={16}/></button>)}</div></div>
        </div>
        <Dial blocks={blocks} now={activeNow} current={current} next={future[0]} open={open}/>
      </section>
      <section className="metrics" aria-label="Дневные трекеры">
        <Metric icon={<Droplet size={18}/>} title="Вода" value={number(day.water??0)} units={'/ '+settings.water+' стак.'} sub={day.water&&day.water>=settings.water?'Цель достигнута':'До цели · '+Math.max(0,settings.water-(day.water??0))}
          current={day.water??0} max={settings.water} kind="blue" action={()=>setDialog('water')} quick={()=>void setDay({water:(day.water??0)+1},'Стакан добавлен')} quickLabel="Добавить стакан воды"/>
        <Metric icon={<Footprints size={18}/>} title="Шаги" value={number(day.steps??0)} units={'/ '+number(settings.steps)} sub={(day.steps??0)>=settings.steps?'Цель достигнута':'До цели · '+number(Math.max(0,settings.steps-(day.steps??0)))}
          current={day.steps??0} max={settings.steps} kind="mint" action={()=>setDialog('steps')}/>
        <Metric icon={<BookOpen size={18}/>} title="Чтение" value={Math.floor(percent(settings.page,settings.totalPages))+'%'} units={settings.totalPages?settings.page+' / '+settings.totalPages+' стр.':''} sub={settings.book||'Добавить книгу'}
          current={settings.page} max={settings.totalPages} kind="violet" action={()=>setDialog('reading')} quick={()=>settings.totalPages?void adjustPage(Math.min(settings.totalPages,settings.page+10)):setDialog('reading')} quickLabel="Добавить 10 страниц"/>
        <Metric icon={<Wallet size={18}/>} title="Бюджет дня" value={number(Math.abs(balance))+' '+settings.currency} units={settings.budget?'из '+number(settings.budget)+' '+settings.currency:''} sub={balance<0?'Перерасход':settings.budget?'Остаток на день':'Задать дневной лимит'}
          current={spent} max={settings.budget} kind="sand" action={()=>setDialog('budget')}/>
        <Metric icon={<CalendarDays size={18}/>} title="Скоро" value={near[0]?daysBetween(dayKey,near[0].date)===0?'Сегодня':String(daysBetween(dayKey,near[0].date)):'—'}
          units={near[0]&&daysBetween(dayKey,near[0].date)>0?word(daysBetween(dayKey,near[0].date),['день','дня','дней']):''} sub={near[0]?.title||'Добавить важную дату'}
          kind="pink wide" action={()=>setDialog('upcoming')}/>
      </section>
      <Schedule blocks={blocks} now={activeNow} settings={settings} open={open} move={(i,offset)=>void put(moveEvent(i,offset))} add={()=>add('event')}/>
      <div className="pair">
        <section className="panel" id="tasks">
          <Header icon={<ListTodo size={19}/>} title="Задачи дня" sub={done+' из '+tasks.length+' выполнено · '+duration(tasks.filter(i=>!i.done).reduce((sum,i)=>sum+(i.amount??0),0))+' осталось'}>
            <b className="push">{Math.round(percent(done,tasks.length))}%</b></Header>
          <Progress value={done} max={tasks.length}/>
          <form className="inline-form" onSubmit={quickTask}><input aria-label="Новая задача" placeholder="Добавить задачу…" value={quick} onChange={e=>setQuick(e.target.value)}/><button className="chip">Добавить</button></form>
          {!tasks.length&&<p className="empty">С чего начнём? Добавьте первую задачу.</p>}
          {[[ 'Три главных',starred ],['Остальные задачи',tasks.filter(i=>!i.star)]].map(([label,group])=><div key={String(label)}>
            {(group as Item[]).length>0&&<div className="mini-label section-label">{String(label)}</div>}
            {(group as Item[]).map(i=><div className="task-row" key={i.id}>
              <input aria-label={'Выполнено: '+i.title} type="checkbox" checked={!!i.done} onChange={()=>mark(i)}/>
              <button className={'text-button task-name'+(i.done?' completed':'')} onClick={()=>open(i)}><b>{i.title}</b><small style={{'--event':color(i)} as CSSProperties}>{[i.category,i.amount?duration(i.amount):null,i.checklist?.length?i.checklist.filter(c=>c.done).length+'/'+i.checklist.length:null].filter(Boolean).join(' · ')}</small></button>
              <button className={'icon star '+(i.star?'starred':'')} aria-label={(i.star?'Снять приоритет: ':'В приоритеты: ')+i.title} aria-pressed={!!i.star} onClick={()=>star(i)}><Star size={16}/></button>
            </div>)}</div>)}
        </section>
        <section className="panel focus-panel" id="focus">
          <Header icon={<TimerIcon size={19}/>} kind="mint" title="Фокус-таймер" sub={focus.length+' / '+settings.focus+' сессий · '+duration(focusMins)}/>
          <div className="segments">{[25,50].map(n=><button key={n} disabled={!!t} aria-pressed={(t?.duration??mode)===n} onClick={()=>setMode(n)}>{n} минут</button>)}</div>
          <div className="timer-disc" style={{'--timer-progress':percent((t?.duration??mode)*60-seconds,(t?.duration??mode)*60)+'%'} as CSSProperties}>
            <div><small>{t?(t.ends?'В РАБОТЕ':'НА ПАУЗЕ'):'ГОТОВ К СТАРТУ'}</small><strong>{String(Math.floor(seconds/60)).padStart(2,'0')}:{String(seconds%60).padStart(2,'0')}</strong></div></div>
          <label className="timer-task">Задача<select value={t?.task??timerTask} disabled={!!t} onChange={e=>setTimerTask(e.target.value)}>
            <option value="">Без привязки</option>{data.items.filter(i=>i.kind==='task'&&(!i.done||i.id===t?.task)).map(i=><option key={i.id} value={i.id}>{i.title}</option>)}</select></label>
          <div className="inline-form"><button className="primary focus-start" onClick={timerAction}>{t?(t.ends?'Пауза':'Продолжить'):'Начать сессию'}</button>
            {t&&<button className="chip" onClick={()=>void change(d=>({...d,timer:null}))}>Сбросить</button>}</div>
        </section>
      </div>
      <div className="pair">
        <section className="panel">
          <Header icon={<Bell size={19}/>} kind="pink" title="Требует внимания" sub={attention.filter(i=>!i.done).length+' открытых'}><button className="icon push" aria-label="Добавить напоминание" onClick={()=>add('reminder')}><Plus size={18}/></button></Header>
          {!attention.length&&<p className="empty">На ближайшие дни напоминаний нет.</p>}
          {attention.map(i=><div className="attention-row" key={i.id}><button className="text-button" onClick={()=>open(i)}><b className={i.done?'completed':''}>{i.title}</b><small>{i.date<dayKey&&!i.done?'Просрочено · ':''}{pretty(i.date,{day:'numeric',month:'short'})}</small></button>
            <button className="chip" onClick={()=>mark(i)}>{i.done?'Вернуть':'Выполнено'}</button></div>)}
        </section>
        <section className="panel" id="habits">
          <Header icon={<Flame size={19}/>} kind="pink" title="Привычки" sub={habitsDone+' из '+habits.length+' отмечено'}><button className="icon push" aria-label="Добавить привычку" onClick={()=>add('habit')}><Plus size={18}/></button></Header>
          {!habits.length&&<p className="empty">Добавьте привычку, которую хотите отслеживать.</p>}
          <div className="habit-grid">{habits.map(i=><div className="habit" key={i.id}>
            <button className="text-button habit-title" onClick={()=>open(i)}><b>{i.title}</b><small>{i.auto==='water'?'По цели воды':i.auto==='reading'?'По цели чтения':streak(data,i,dayKey)+' дн. подряд'}</small></button>
            {i.auto?<span className="habit-status" title="Автоматическая отметка">{habitDone(data,i,dayKey)?'✓':'○'}</span>:<input type="checkbox" aria-label={'Отметить привычку: '+i.title} checked={habitDone(data,i,dayKey)} onChange={()=>void put({...i,marks:habitDone(data,i,dayKey)?(i.marks??[]).filter(d=>d!==dayKey):[...(i.marks??[]),dayKey]})}/>}
            <div className="habit-days">{moodWeek.map(d=><span className={habitDone(data,i,d)?'marked':''} key={d} title={pretty(d,dayOptions)+(habitDone(data,i,d)?' · выполнено':'')}>{pretty(d,{weekday:'short'})}</span>)}</div>
          </div>)}</div>
        </section>
      </div>
      <div className="pair">
        <section className="panel" id="journal">
          <Header icon={<Smile size={19}/>} kind="pink" title="Как ты сегодня?"/>
          <div className="moods">{moods.map((m,i)=><button key={m} className="chip" aria-pressed={day.mood===i} onClick={()=>void setDay({mood:i},'Настроение сохранено')}><span>{moodIcons[i]}</span>{m}</button>)}</div>
          <Journal key={'journal:'+dayKey+':'+isDemo} initial={day.journal??''} draftKey={'journal:'+dayKey} demo={isDemo} submit={v=>setDay({journal:v},'Запись сохранена')}/>
          <div className="mini-label section-label">Последние 7 дней</div>
          <Bars dates={moodWeek} values={moodWeek.map(d=>data.days[d]?.mood===undefined?0:data.days[d].mood!+1)} max={5} label={v=>v?moods[v-1]:'Нет записи'}/>
        </section>
        <section className="panel">
          <Header icon={<CalendarDays size={19}/>} kind="blue" title="Эта неделя" sub={duration(weekSum)+(today>=startWeek?' · '+duration(Math.round(weekSum/Math.min(7,daysBetween(startWeek,today)+1)))+' в день':'')}/>
          <Bars dates={week} values={focusWeek} max={Math.max(60,...focusWeek)} label={duration}/>
        </section>
      </div>
      <footer><span role="status">{saving?'Сохранение…':failed?'Не удалось сохранить':isDemo?'Демонстрационный режим':'Сохранено в этом браузере'}</span>
        {failed&&<button className="chip" onClick={()=>{if(retry.current)void change(retry.current)}}>Повторить сохранение</button>}
        {!isDemo&&<button className="text-button" onClick={toggleDemo}>Посмотреть демо</button>}</footer>
    </main>
    <aside id="day-notes" className={'notes panel '+(notesOpen?'notes-open':'')} aria-label="Заметки дня" onKeyDown={e=>{if(notesOpen&&e.key==='Escape')closeNotes()}}>
      <Header icon={<NotebookPen size={19}/>} title="Заметки дня" sub={pretty(dayKey,{day:'numeric',month:'long'})}>
        <button className="icon push" aria-label="Добавить заметку" onClick={()=>add('note')}><Plus size={19}/></button>
        <button ref={notesClose} className="icon mobile-notes" aria-label="Закрыть заметки" onClick={closeNotes}><X size={20}/></button></Header>
      <h3>Ближайшее</h3>
      <div className="upcoming-list">{upcoming.map(b=><button key={b.item.id} className="upcoming-item" onClick={()=>open(b.item)} style={{'--event':color(b.item)} as CSSProperties}>
        <span><b>{b.item.title}</b><small>{range(b)}{b.item.place?' · '+b.item.place:''}</small></span>
        {activeNow!==null&&<em>{b===current?'Сейчас':'через '+duration(b.start-activeNow)}</em>}</button>)}
        {!upcoming.length&&<p className="empty">Ближайших событий нет.</p>}</div>
      <div className="mini-label section-label">Заметки</div>
      <div className="note-list">{notes.map(i=><button className="note-item" key={i.id} onClick={()=>open(i)}><small>{time(new Date(i.created))}</small><span>{i.title}</span></button>)}
        {!notes.length&&<p className="empty">Здесь можно сохранить мысль или напоминание.</p>}</div>
      <div className="mini-label section-label">Прогресс дня</div>
      <div className="mini-metrics">{progressMetrics.map(m=><div key={m.label} className={m.kind}><span className="mini-ring" style={{'--ring':percent(m.value,m.goal)+'%'} as CSSProperties}/>
        <b>{m.label==='Шаги'?number(m.value):m.value+'/'+m.goal}</b><small>{m.label}</small></div>)}</div>
      <Tomorrow key={dayKey+':'+isDemo} draftKey={'tomorrow:'+dayKey} demo={isDemo}
        submit={value=>put(draft('note',nextDay,value))}/>
    </aside>
    {notice&&<div className="toast" role="status"><CircleCheck size={18}/>{notice}</div>}
    {dialog&&<Modal key={typeof dialog==='object'?dialog.id:dialog} title={typeof dialog==='object'?names[dialog.kind]:({
      new:'Создать запись',search:'Поиск',settings:'Настройки',review:'Итоги дня',water:'Вода',steps:'Шаги',reading:'Чтение',budget:'Бюджет дня',
      upcoming:'Важные даты',replace:'Заменить приоритет'
    })[dialog]} close={close}>
      {typeof dialog==='object'&&<ItemForm item={dialog} existing={data.items.some(i=>i.id===dialog.id)} demo={isDemo}
        save={async i=>{const ok=await put(i);if(ok)close();return ok}}
        remove={async()=>{const ok=await change(d=>({...d,items:d.items.filter(i=>i.id!==dialog.id)}),'Запись удалена');if(ok)close();return ok}}/>}
      {dialog==='new'&&<Choice choose={k=>add(k)}/>}
      {dialog==='search'&&<><input aria-label="Поиск по записям" autoFocus placeholder="Задача, событие или заметка" value={query} onChange={e=>setQuery(e.target.value)}/>
        {query.trim()&&<div className="search-results">{data.items.filter(i=>['task','event','note'].includes(i.kind)&&(i.title+' '+(i.note??'')).toLocaleLowerCase('ru').includes(query.trim().toLocaleLowerCase('ru'))).map(i=><button className="text-button" key={i.id} onClick={()=>{go(i.date);open(i)}}><b>{i.title}</b><small>{names[i.kind]} · {pretty(i.date,{day:'numeric',month:'short',year:'numeric'})}</small></button>)}
        {!data.items.some(i=>['task','event','note'].includes(i.kind)&&(i.title+' '+(i.note??'')).toLocaleLowerCase('ru').includes(query.trim().toLocaleLowerCase('ru')))&&<p className="empty">Совпадений нет.</p>}</div>}</>}
      {dialog==='settings'&&<><SettingsForm initial={settings} save={s=>change(d=>({...d,settings:s}),'Настройки сохранены')}/>
        <div className="backup"><h3>Резервная копия</h3><p>Записи доступны в этом браузере по тому же адресу. Для перехода на другое устройство или домен экспортируйте их и восстановите из файла.</p>
          <div className="form-actions"><button className="chip" onClick={exportFile}>Экспорт JSON</button>
          <label className="file-label">Импорт JSON<input type="file" accept=".json,application/json" aria-label="Импорт резервной копии" onChange={async e=>{
            const file=e.target.files?.[0];e.target.value='';setImportError('');setRestore(null)
            if(file)try{setRestore(validate(JSON.parse(await file.text())))}catch{setImportError('Файл не соответствует формату резервной копии.')}
          }}/></label></div>
          {importError&&<p role="alert" className="error">{importError}</p>}
          {restore&&<div className="restore"><p>В копии {restore.items.length} записей, {Object.keys(restore.days).length} дневных сводок и {restore.sessions.length} фокус-сессий. Заменить текущие данные?</p>
            <button className="primary" onClick={async()=>{if(await change(()=>settle(restore),'Резервная копия восстановлена')){setRestore(null);setImportError('')}else setImportError('Не удалось восстановить копию. Текущие записи сохранены.')}}>Заменить данные</button>
            <button className="chip" onClick={()=>setRestore(null)}>Отмена</button></div>}
          <button className="text-button" onClick={toggleDemo}>{isDemo?'Вернуться к своим записям':'Открыть демонстрационный день'}</button>
        </div></>}
      {(dialog==='water'||dialog==='steps')&&<Numeric initial={day[dialog]??0} label={dialog==='water'?'Стаканов выпито':'Шагов пройдено'}
        submit={async value=>{const ok=await setDay({[dialog]:value},'Трекер обновлён');if(ok)close();return ok}}/>}
      {dialog==='reading'&&<Reading settings={settings} submit={async(page,book,total)=>{const ok=await adjustPage(page,book,total);if(ok)close();return ok}}/>}
      {dialog==='budget'&&<><Numeric initial={settings.budget} step={.01} label={'Дневной лимит, '+settings.currency} submit={value=>change(d=>({...d,settings:{...d.settings,budget:value}}),'Лимит сохранён')}/>
        <div className="section-label"><button className="chip" onClick={()=>add('expense')}><Plus size={16}/>Добавить расход</button></div>
        {expenses.map(i=><div className="attention-row" key={i.id}><button className="text-button" onClick={()=>open(i)}>{i.title}</button><b>{number(i.amount??0)} {settings.currency}</b></div>)}</>}
      {dialog==='upcoming'&&<><button className="chip" onClick={()=>add('reminder')}><Plus size={16}/>Добавить дату</button>
        {reminders.map(i=><div className="attention-row" key={i.id}><button className="text-button" onClick={()=>open(i)}><b>{i.title}</b><small>{pretty(i.date,dayOptions)}</small></button><button className="chip" onClick={()=>mark(i)}>{i.done?'Вернуть':'Выполнено'}</button></div>)}</>}
      {dialog==='replace'&&<><p>Выберите, какую из трёх главных задач заменить.</p>{starred.map(i=><button className="chip replace-option" key={i.id} onClick={async()=>{
        if(priority&&await change(d=>({...d,items:d.items.map(x=>x.id===i.id?{...x,star:false}:x.id===priority.id?{...x,star:true}:x)}),'Приоритет обновлён'))close()
      }}>{i.title}</button>)}</>}
      {dialog==='review'&&<Review key={dayKey} day={day} tasks={tasks} done={done} focus={focusMins} draftKey={'review:'+dayKey} demo={isDemo} submit={async(text,ids)=>{
        const ok=await change(d=>{let slots=d.items.filter(i=>i.kind==='task'&&i.date===nextDay&&i.star).length
          return {...d,days:{...d.days,[dayKey]:{...d.days[dayKey],review:text}},items:d.items.map(i=>ids.includes(i.id)&&i.date===dayKey&&!i.done?
            {...i,date:nextDay,star:!!i.star&&slots++<3}:i)}
        },'Итоги сохранены');if(ok)close();return ok
      }}/>}
    </Modal>}
  </div>
}

function Tomorrow({draftKey,demo,submit}: {draftKey:string;demo:boolean;submit:(v:string)=>Promise<boolean>}) {
  const [value,setValue]=useState('')
  const [error,setError]=useState(false)
  return <form className="tomorrow" onSubmit={async e=>{
    e.preventDefault()
    if(!value.trim())return
    const ok=await submit(value.trim())
    setError(!ok)
    if(ok){
      setValue('')
      if(!demo)void deleteDraft(draftKey).catch(()=>{})
    }
  }}><div className="mini-label section-label">На завтра</div><div className="inline-form">
    <DraftInput draftKey={draftKey} enabled={!demo} label="Заметка на завтра" placeholder="Записать мысль…" value={value} onChange={setValue}/>
    <button className="icon arrow" aria-label="Сохранить заметку на завтра" disabled={!value.trim()}><ArrowUp size={18}/></button>
  </div>{error&&<p className="error" role="alert">Не удалось сохранить заметку.</p>}</form>
}

function Bars({dates,values,max,label}: {dates:string[];values:number[];max:number;label:(v:number)=>string}) {
  return <div className="bars">{dates.map((d,i)=><div key={d}><div className="bar-well" title={label(values[i])} tabIndex={0} role="img" aria-label={pretty(d,dayOptions)+' · '+label(values[i])}>
    <span style={{height:percent(values[i],max)+'%'}}/></div><small>{pretty(d,{weekday:'short'})}</small></div>)}</div>
}
function Numeric({initial,label,step=1,submit}: {initial:number;label:string;step?:number;submit:(v:number)=>Promise<boolean>}) {
  const [value,setValue]=useState(String(initial))
  const [error,setError]=useState('')
  return <form className="edit-form" onSubmit={async e=>{
    e.preventDefault()
    if(!metricNumber(Number(value),step)||!value.trim()){setError('Введите допустимое число.');return}
    if(!await submit(Number(value)))setError('Не удалось сохранить. Повторите попытку.')
    else setError('')
  }}><label>{label}<input type="number" autoFocus required value={value} min={0} step={step} onChange={e=>setValue(e.target.value)}/></label>
    {error&&<p role="alert" className="error">{error}</p>}<button className="primary">Сохранить</button></form>
}
function Reading({settings,submit}: {settings:Data['settings'];submit:(page:number,book:string,total:number)=>Promise<boolean>}) {
  const [book,setBook]=useState(settings.book)
  const [page,setPage]=useState(settings.page)
  const [total,setTotal]=useState(settings.totalPages)
  const [error,setError]=useState('')
  return <form className="edit-form" onSubmit={async e=>{
    e.preventDefault()
    if(page>total||!book.trim()){setError('Укажите книгу. Прочитанных страниц не может быть больше, чем всего.');return}
    if(!await submit(page,book.trim(),total))setError('Не удалось сохранить. Повторите попытку.')
  }}><label>Книга<input required autoFocus value={book} onChange={e=>setBook(e.target.value)}/></label>
    <div className="fields"><label>Прочитано страниц<input required type="number" min="0" value={Number.isNaN(page)?'':page} onChange={e=>setPage(e.target.valueAsNumber)}/></label>
    <label>Всего страниц<input required type="number" min="1" value={Number.isNaN(total)?'':total} onChange={e=>setTotal(e.target.valueAsNumber)}/></label></div>
    {error&&<p role="alert" className="error">{error}</p>}<button className="primary">Сохранить</button></form>
}
function Journal({initial,draftKey,demo,submit}: {initial:string;draftKey:string;demo:boolean;submit:(v:string)=>Promise<boolean>}) {
  const [value,setValue]=useState(initial)
  const [error,setError]=useState(false)
  return <form className="edit-form journal-form" onSubmit={async e=>{
    e.preventDefault()
    const ok=await submit(value)
    setError(!ok)
    if(ok&&!demo)void deleteDraft(draftKey).catch(()=>{})
  }}><DraftInput draftKey={draftKey} value={value} onChange={setValue} enabled={!demo} placeholder="Пара строк о сегодняшнем дне…" label="Запись в дневнике"/>
    <button className="chip">Сохранить запись</button>{error&&<p className="error" role="alert">Не удалось сохранить запись.</p>}</form>
}
function Review({day,tasks,done,focus,submit,draftKey,demo}: {day:Day;tasks:Item[];done:number;focus:number;draftKey:string;demo:boolean;submit:(text:string,ids:string[])=>Promise<boolean>}) {
  const [value,setValue]=useState(day.review??'')
  const [selected,setSelected]=useState<string[]>([])
  const [error,setError]=useState(false)
  return <form className="edit-form" onSubmit={async e=>{e.preventDefault();const ok=await submit(value,selected);setError(!ok);if(ok&&!demo)void deleteDraft(draftKey).catch(()=>{})}}>
    <p>{done} из {tasks.length} задач выполнено · {duration(focus)} фокуса</p>
    <label>Что запомнилось?<DraftInput draftKey={draftKey} enabled={!demo} value={value} onChange={setValue} label="Итоги дня"/></label>
    {tasks.some(i=>!i.done)&&<fieldset><legend>Перенести на завтра</legend>{tasks.filter(i=>!i.done).map(i=><label key={i.id} className="check-row">
      <input type="checkbox" checked={selected.includes(i.id)} onChange={e=>setSelected(e.target.checked?[...selected,i.id]:selected.filter(id=>id!==i.id))}/>{i.title}</label>)}</fieldset>}
    {error&&<p role="alert" className="error">Не удалось сохранить итоги.</p>}<button className="primary">Сохранить итоги</button></form>
}

createRoot(document.getElementById('root')!).render(<App/>)
