import { useState, type CSSProperties, type PointerEvent } from 'react'
import { CalendarDays, Check, List } from 'lucide-react'
import { clock, color, duration, minute, occupied, type Block, type Data, type Item } from './model'

const xy = (m: number,r: number) => [150+Math.sin(m*Math.PI/720)*r,150-Math.cos(m*Math.PI/720)*r]
const arc = (start: number,end: number,r: number) => {
  const [x,y] = xy(start,r)
  const [xx,yy] = xy(Math.min(end,start+1439.99),r)
  return `M ${x} ${y} A ${r} ${r} 0 ${end-start>720 ? 1:0} 1 ${xx} ${yy}`
}
export const range = (b: Block) => clock(b.start)+'–'+(b.end===1440?'24:00':clock(b.end))
export function Dial({blocks,now,current,next,open}: {blocks:Block[];now:number|null;current?:Block;next?:Block;open:(i:Item)=>void}) {
  const [point,setPoint] = useState<Block>()
  const block = point ?? current ?? next
  const [x,y] = xy(now ?? 0,118)
  const spacing = Math.min(13,52/Math.max(1,...blocks.map(b=>b.lane)))
  return <div className="dial">
    <svg viewBox="0 0 300 300" aria-label="Круговое расписание на 24 часа">
      <circle cx="150" cy="150" r="127" className="dial-glass"/>
      {Array.from({length:48},(_,i)=>{
        const [x1,y1]=xy(i*30, i%12===0?123:126),[x2,y2]=xy(i*30,131)
        return <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} stroke="white" opacity={i%12===0?.85:.32}/>
      })}
      <circle cx="150" cy="150" r="118" fill="none" stroke="#fff4" strokeWidth="10"/>
      {[0,360,720,1080].map(m=>{const [tx,ty]=xy(m,142);return <text key={m} x={tx} y={ty+4} className="dial-tick">{clock(m).slice(0,2)}</text>})}
      {blocks.map(b=><path key={b.item.id} d={arc(b.start,b.end,118-b.lane*spacing)} tabIndex={0} role="button"
        aria-label={b.item.title+' '+range(b)} stroke={color(b.item)} fill="none" strokeLinecap="round" strokeWidth={Math.min(11,spacing)}
        onMouseEnter={()=>setPoint(b)} onMouseLeave={()=>setPoint(undefined)} onFocus={()=>setPoint(b)} onBlur={()=>setPoint(undefined)}
        onClick={()=>open(b.item)} onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();open(b.item)}}}>
        <title>{b.item.title} · {range(b)}</title></path>)}
      {now!==null&&<circle cx={x} cy={y} r="5" fill="#fff" stroke="#fa799b" strokeWidth="3" pointerEvents="none"/>}
    </svg>
    <div className="dial-face"><small>{point ? 'В РАСПИСАНИИ' : current ? 'СЕЙЧАС' : next ? 'ДАЛЕЕ' : 'РАСПИСАНИЕ'}</small>
      {block ? <><b>{block.item.title}</b><strong>{!point && now!==null ? duration(Math.max(0,(current?block.end:block.start)-now)) : range(block)}</strong>
        {!point&&now!==null&&<span>{current?'до окончания':'до начала'}</span>}</> : <b>{blocks.length?'День свободен':'Нет событий'}</b>}
    </div>
  </div>
}
export function Schedule({blocks,now,settings,open,move,add}: {blocks:Block[];now:number|null;settings:Data['settings'];open:(i:Item)=>void;move:(i:Item,offset:number)=>void;add:()=>void}) {
  const [list,setList] = useState(false)
  const [drag,setDrag] = useState<{id:string;x:number;offset:number}|null>(null)
  const min = minute(settings.dayStart), max = minute(settings.dayEnd)
  const from = Math.floor(Math.min(min,...blocks.map(b=>b.start),now??1440)/60)*60
  const to = Math.ceil(Math.max(max,...blocks.map(b=>b.end),(now??0)+1)/60)*60
  const unit = .95
  const hours = Array.from({length:(to-from)/60},(_,i)=>from+i*60)
  const trackHeight = (Math.max(0,...blocks.map(b=>b.lane))+1)*53+37
  const begin = (e:PointerEvent<HTMLButtonElement>, b:Block) => {
    if (e.button!==0 || e.pointerType==='touch') return
    e.currentTarget.setPointerCapture(e.pointerId)
    setDrag({id:b.item.id,x:e.clientX,offset:0})
  }
  return <section className="panel" id="schedule">
    <div className="panel-head"><span className="tile-icon violet"><CalendarDays size={19}/></span><div><h2>Расписание</h2><p>{blocks.length} · {duration(occupied(blocks))} в плане</p></div>
      <button className="chip push" aria-pressed={list} onClick={()=>setList(!list)}><List size={15}/>{list?'Шкала':'Список'}</button>
      <button className="chip" onClick={add}>Добавить</button>
    </div>
    {!blocks.length && <p className="empty">Добавьте событие, чтобы собрать план дня.</p>}
    {list ? <div className="event-list">{blocks.map(b=><button key={b.item.id} onClick={()=>open(b.item)} style={{'--event':color(b.item)} as CSSProperties}><span>{range(b)}</span><b>{b.item.title}</b>{b.item.done&&<Check size={16}/>}</button>)}</div> :
      <div className="timeline-scroll" tabIndex={0} aria-label="Прокручиваемая шкала времени">
        <div className="timeline" style={{width:(to-from)*unit,height:trackHeight}}>
          {hours.map(h=><div key={h} className="hour" style={{left:(h-from)*unit}}>{clock(h)}</div>)}
          {blocks.map(b=><button key={b.item.id} className={'time-block'+(b.item.done?' finished':'')} aria-label={b.item.title+' '+range(b)} style={{
            left:(b.start-from+(drag?.id===b.item.id?drag.offset:0))*unit,top:32+b.lane*53,width:Math.max(18,(b.end-b.start)*unit-3),background:color(b.item)
          }} title={b.item.title+' · '+range(b)} onPointerDown={e=>begin(e,b)}
            onPointerMove={e=>{if(drag?.id===b.item.id) setDrag({...drag,offset:Math.round((e.clientX-drag.x)/unit/15)*15})}}
            onPointerCancel={()=>setDrag(null)}
            onPointerUp={e=>{if(drag?.id!==b.item.id)return; const offset=Math.round((e.clientX-drag.x)/unit/15)*15;setDrag(null);if(offset)move(b.item,offset);else open(b.item)}}
            onClick={e=>{if(e.detail===0 || (e.nativeEvent instanceof PointerEvent && e.nativeEvent.pointerType==='touch'))open(b.item)}}>
            <b>{b.item.title}</b><span>{range(b)}</span></button>)}
          {now!==null&&<div className="now-line" style={{left:(now-from)*unit}}><span>{clock(now)}</span></div>}
        </div>
      </div>}
    <div className="load-chart"><div className="mini-label">Загрузка по часам</div><div className="load-bars">
      {Array.from({length:24},(_,h)=>{const count=occupied(blocks,h*60,h*60+60);return <div className="hour-bar" key={h} tabIndex={count?0:undefined} title={clock(h*60)+' · '+duration(count)} aria-label={clock(h*60)+' · '+duration(count)}>
        <i style={{height:count/60*100+'%'}}/>{h%3===0&&<small>{h}</small>}</div>})}
    </div></div>
    <div className="summary-grid">{[
      ['В плане',duration(occupied(blocks))],['Свободно',duration(max-min-occupied(blocks,min,max))],
      ['Завершено',duration(occupied(blocks.filter(b=>b.item.done)))],['Осталось',String(blocks.filter(b=>!b.item.done).length)]
    ].map(([label,value],i)=><div className={['violet','mint','blue','pink'][i]} key={label}><small>{label}</small><strong>{value}</strong></div>)}</div>
  </section>
}
