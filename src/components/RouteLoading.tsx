// The moment between a click and the page (item 4 of the depth pass).
//
// Inbox, Archive, Account and Admin are loaded on demand so their code stays
// out of the board's first paint. While that code is in flight the route used
// to render nothing, which left the main column blank: on a slow line the app
// looks broken rather than busy. This placeholder fills the same space with
// the shape of a page (a heading block and a panel) and says what is
// happening in plain words.
//
// No animation: static blocks only, same rule the first-paint skeleton in
// index.html follows. Heights are reserved so the footer under the page does
// not jump when the real content arrives.
export function RouteLoading({ label }: { label: string }) {
  if(label==='Inbox') return <div className="page inbox-final inbox-loading" role="status" aria-live="polite">
    <div className="page-title"><div><h1>What needs a decision?</h1><p className="subtitle">Inbox · Loading captured work…</p></div></div>
    <div className="inbox-loading-list" aria-hidden="true">{[0,1,2].map(i=><div key={i}><span/><span/><span/></div>)}</div>
  </div>;
  return (
    <div className="page route-loading" role="status" aria-live="polite">
      <div className="route-loading-head" aria-hidden="true">
        <span className="route-loading-bar route-loading-title" />
        <span className="route-loading-bar route-loading-sub" />
      </div>
      <p className="route-loading-text">{`Opening ${label}…`}</p>
      <div className="route-loading-panel" aria-hidden="true" />
    </div>
  );
}
