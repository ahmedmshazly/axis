// Controlled text or form-draft mode; Gregorian, user-local today, quick presets, UTC formatting.
import {useEffect,useId,useMemo,useRef,useState} from 'react';
import {activeDate,buildMonthGrid,calendarKey,parseStrictDate,shiftMonth} from './date-utils.mjs';
import {localToday,shiftIsoDate} from '../../horizon.mjs';
import {Popover} from './Popover.js';
import {Icon} from '../icons.js';
import {describedBy} from './control-utils.mjs';
export interface DatePickerProps {
 value:string;onChange:(value:string)=>void;'aria-label'?:string;ariaLabel?:string;'aria-describedby'?:string;'aria-invalid'?:boolean;disabled?:boolean;
 /** Parent owns raw text and validation, including invalid drafts. */
 draftMode?:boolean;
}
export function DatePicker({value,onChange,disabled,draftMode=false,...rest}:DatePickerProps){
 const label=rest['aria-label']??rest.ariaLabel??'Date';
 const [text,setText]=useState(value),[error,setError]=useState(''),[open,setOpen]=useState(false);
 const today=localToday(null),initial=parseStrictDate(value)||parseStrictDate(today)!;
 const nextMonday=useMemo(()=>{const dt=new Date(`${today}T12:00:00Z`);const dayOfWeek=dt.getUTCDay();const add=dayOfWeek===0?1:8-dayOfWeek;return shiftIsoDate(today,add);},[today]);
 const [view,setView]=useState(()=>({year:initial.year,month:initial.month})),[focused,setFocused]=useState<string|null>(null);
 const gridRef=useRef<HTMLTableElement>(null),focusRequested=useRef(false),errorId=useId(),monthId=useId();
 const raw=draftMode?value:text;
 const invalid=!!raw&&!parseStrictDate(raw);
 useEffect(()=>{setText(value);setError('')},[value]);
 useEffect(()=>{if(disabled)setOpen(false)},[disabled]);
 const locale=typeof document!=='undefined'?document.documentElement.lang||'en':'en';
 const rtl=typeof document!=='undefined'&&document.documentElement.dir==='rtl';
 const formatter=useMemo(()=>new Intl.DateTimeFormat(locale,{calendar:'gregory',timeZone:'UTC',numberingSystem:'latn',weekday:'long',year:'numeric',month:'long',day:'numeric'}),[locale]);
 const dateObject=(iso:string)=>{const p=parseStrictDate(iso)!;return new Date(Date.UTC(p.year,p.month-1,p.day))};
 const monthName=new Intl.DateTimeFormat(locale,{calendar:'gregory',timeZone:'UTC',numberingSystem:'latn',month:'long',year:'numeric'}).format(new Date(Date.UTC(view.year,view.month-1,1)));
 const weekdays=useMemo(()=>Array.from({length:7},(_,i)=>{const d=new Date(Date.UTC(2026,11,6+i));return {short:new Intl.DateTimeFormat(locale,{weekday:'short',timeZone:'UTC'}).format(d),full:new Intl.DateTimeFormat(locale,{weekday:'long',timeZone:'UTC'}).format(d)}}),[locale]);
 const weeks=buildMonthGrid(view.year,view.month),active=activeDate(view.year,view.month,focused,value,today);
 const commitText=(next:string)=>{if(next&&!parseStrictDate(next)){setError(`Invalid date "${next}". Use YYYY-MM-DD with a real calendar date.`);return;}setError('');if(next!==value)onChange(next)};
 const openCalendar=()=>{if(disabled)return;const chosen=parseStrictDate(raw)?raw:parseStrictDate(value)?value:localToday(null),p=parseStrictDate(chosen)!;setView({year:p.year,month:p.month});setFocused(chosen);focusRequested.current=true;setOpen(true)};
 useEffect(()=>{if(!open||!focusRequested.current)return;const raf=requestAnimationFrame(()=>{gridRef.current?.querySelector<HTMLElement>('[data-active-day="true"]')?.focus();focusRequested.current=false});return()=>cancelAnimationFrame(raf)},[open,active,view.year,view.month]);
 const go=(next:string|null,focus:boolean)=>{if(!next)return;const p=parseStrictDate(next)!;focusRequested.current=focus;setView({year:p.year,month:p.month});setFocused(next)};
 const choose=(next:string)=>{if(disabled)return;setError('');setText(next);if(next!==value)onChange(next);setOpen(false)};
 const displayedError=error||(draftMode&&invalid&&!rest['aria-invalid']?'Invalid date. Use YYYY-MM-DD with a real calendar date.':'');
 return <div className="ui-datepicker date-picker-final"><div className="ui-datepicker-row">
 <input type="text" dir="ltr" value={raw} placeholder="YYYY-MM-DD" autoComplete="off" spellCheck={false} aria-label={label} aria-invalid={!!displayedError||rest['aria-invalid']||(draftMode&&invalid)} aria-describedby={describedBy(rest['aria-describedby'],displayedError?errorId:undefined)} disabled={disabled} onChange={e=>{setText(e.target.value);setError('');if(draftMode)onChange(e.target.value)}} onBlur={()=>{if(!draftMode&&text!==value)commitText(text)}} onKeyDown={e=>{if(e.nativeEvent.isComposing||e.keyCode===229)return;if(e.key==='Enter'){e.preventDefault();e.stopPropagation();if(!draftMode)commitText(text)}else if(e.key==='ArrowDown'&&!open){e.preventDefault();openCalendar()}}}/>
 <Popover open={open&&!disabled} onOpenChange={o=>o?openCalendar():setOpen(false)} mode="trigger" contentClassName="ui-popover-content date-calendar-popover" collisionPadding={2} anchor={<button type="button" className="icon-button" disabled={disabled} aria-label={`Choose ${label.toLowerCase()}`}><Icon name="calendar"/></button>}>
 <div className="ui-calendar date-calendar-final"><div className="ui-calendar-head"><button type="button" className="icon-button" aria-label="Previous month" disabled={!shiftMonth(active,-1)} onClick={()=>go(shiftMonth(active,-1),false)}><Icon name="back"/></button><strong id={monthId} aria-live="polite">{monthName}</strong><button type="button" className="icon-button" aria-label="Next month" disabled={!shiftMonth(active,1)} onClick={()=>go(shiftMonth(active,1),false)}><Icon name="arrow"/></button></div>
 <table className="ui-calendar-grid" role="grid" aria-labelledby={monthId} ref={gridRef}><thead><tr role="row">{weekdays.map(w=><th key={w.full} scope="col" aria-label={w.full}>{w.short}</th>)}</tr></thead><tbody>{weeks.map((week,wi)=><tr key={wi} role="row">{week.map((cell,ci)=>cell?<td key={ci} role="gridcell" aria-selected={cell.date===value}><button type="button" data-day={cell.date} data-active-day={cell.date===active?'true':undefined} tabIndex={cell.date===active?0:-1} aria-label={formatter.format(dateObject(cell.date))} aria-current={cell.date===today?'date':undefined} className={`ui-calendar-day${cell.date===value?' selected':''}${cell.date===today?' today':''}`} onClick={()=>choose(cell.date)} onFocus={()=>setFocused(cell.date)} onKeyDown={e=>{if(e.nativeEvent.isComposing||e.keyCode===229)return;const next=calendarKey(cell.date,e.key,rtl,e.shiftKey);if(next){e.preventDefault();e.stopPropagation();go(next,true)}else if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home','End','PageUp','PageDown'].includes(e.key)){e.preventDefault();e.stopPropagation()}}}>{cell.day}</button></td>:<td key={ci} role="gridcell"/>)}</tr>)}</tbody></table>
 <div className="date-calendar-presets" role="group" aria-label="Quick date presets"><button type="button" className="date-preset-chip" onClick={()=>choose(today)}>Today</button><button type="button" className="date-preset-chip" onClick={()=>choose(shiftIsoDate(today,1))}>Tomorrow</button><button type="button" className="date-preset-chip" onClick={()=>choose(nextMonday)}>Next Mon</button><button type="button" className="date-preset-chip" onClick={()=>choose(shiftIsoDate(today,7))}>+1 wk</button></div>
 <div className="date-calendar-footer"><button type="button" className="button small" onClick={()=>choose(today)}>Today</button><button type="button" className="button small" onClick={()=>choose('')}>Clear date</button></div><p className="date-calendar-zone">Format · YYYY-MM-DD</p></div></Popover></div>
 {displayedError?<span className="error-text" role="alert" id={errorId}>{displayedError}</span>:null}</div>
}
