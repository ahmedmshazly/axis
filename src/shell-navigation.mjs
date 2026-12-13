// Let the router/browser preserve modified clicks and new tabs.
/** @param {{button:number,defaultPrevented:boolean,metaKey:boolean,altKey:boolean,ctrlKey:boolean,shiftKey:boolean}} event */
export function isPlainNavigation(event) {
  return event.button === 0 && !event.defaultPrevented && !event.metaKey && !event.altKey && !event.ctrlKey && !event.shiftKey;
}

/** Shell capture uses project context only for a known active project.
 * @param {string} pathname @param {{id:string,status?:string}[]} projects */
export function shellCaptureContext(pathname, projects) {
  const match=pathname.match(/^\/projects\/([^/]+)\/?$/);
  const projectId=match && projects.some(p=>p.id===match[1]&&p.status!=='archived') ? match[1] : null;
  return {projectId,inbox:!projectId};
}
/** @param {{key:string,defaultPrevented?:boolean,isComposing?:boolean,repeat?:boolean,keyCode?:number,ctrlKey?:boolean,metaKey?:boolean,altKey?:boolean,shiftKey?:boolean}} e @param {boolean} editing */
export function shellShortcut(e,editing) {
  if(e.defaultPrevented||e.isComposing||e.keyCode===229||e.repeat)return null;
  const key=e.key.toLowerCase();
  if(key==='k'&&(e.ctrlKey||e.metaKey)&&!e.altKey&&!e.shiftKey)return 'search';
  if(key==='n'&&!editing&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&!e.shiftKey)return 'capture';
  return null;
}
/** @param {string} pathname @param {string} to */
export function sectionContains(pathname,to){return (to==='/projects'||to==='/goals')&&pathname.startsWith(to+'/');}

/** Restore a dismissed layer's trigger only if focus has not already moved.
 * @param {Element|null} target */
export function restoreShellFocus(target) {
  if (!(target instanceof HTMLElement) || !target.isConnected || target.closest('[inert]') || !target.getClientRects().length) return false;
  const active=document.activeElement;
  if (active !== document.body && active !== document.documentElement && active !== target && active?.isConnected) return false;
  target.focus({preventScroll:true});
  return document.activeElement===target;
}
