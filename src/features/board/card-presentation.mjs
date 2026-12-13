// Pure presentation facts; no new scheduling semantics or writes.
import { effectivePlanDate, isOverdue, isLateAgainstPlan, today } from '../../domain.mjs';
export function cardDay(now = new Date()) { return today('Africa/Cairo', now); }
const dateFormats = [new Intl.DateTimeFormat('en', {day:'numeric',month:'short',timeZone:'UTC'}),new Intl.DateTimeFormat('en', {day:'numeric',month:'short',year:'numeric',timeZone:'UTC'})];
const segmenter = typeof Intl.Segmenter==='function' ? new Intl.Segmenter(undefined,{granularity:'grapheme'}) : null;
export function cardDateLabel(date, day) {
  if (!date) return '';
  if (date === day) return 'Today';
  return dateFormats[date.slice(0,4)!==day.slice(0,4)?1:0].format(new Date(`${date}T12:00:00Z`));
}
export function cardDates(task, day, children = []) {
  const plan = effectivePlanDate(task, children);
  return { expected:plan.date ? {label:cardDateLabel(plan.date,day), late:isLateAgainstPlan({...task,expectedDate:plan.date},day), from:plan.from, count:plan.count??0}:null,
    deadline:task.deadline ? {label:cardDateLabel(task.deadline,day), overdue:isOverdue(task,day)}:null };
}
export function waitingPreview(reason, limit = 40) {
  const full = String(reason??'').trim() || 'reason not recorded';
  const chars = segmenter ? [...segmenter.segment(full)].map(x=>x.segment) : Array.from(full);
  return {full,preview:chars.length>limit?chars.slice(0,limit-1).join('')+'…':full};
}
