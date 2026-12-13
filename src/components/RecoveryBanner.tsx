import {Button} from './ui/Button.js';
import type {SaveFailure} from '../state/axis.js';

// One action that fits the failure; export always available before leaving.
// Discarding a recovered snapshot is distinct from hiding a notification.
export function RecoveryBanner({failure,saving,error,onAction,onExport,onDismiss}:{failure:SaveFailure;saving:boolean;error:string|null;onAction:()=>void;onExport:()=>void;onDismiss:()=>void}) {
 return <div className="error-banner recovery-banner" role="alert" data-failure={failure.kind}>
   <div className="error-banner-text">
     <strong>{failure.title}</strong><p>{failure.body}</p>
     {error && failure.kind === 'draft' ? <p>{error}</p> : null}
   </div>
   <div className="error-banner-actions">
     <Button className="button primary" disabled={saving} onClick={onAction}>{failure.actionLabel}</Button>
     {failure.action !== 'export' ? <Button onClick={onExport}>{failure.kind === 'draft' ? 'Export current' : 'Export'}</Button> : null}
     <Button onClick={onDismiss} disabled={saving}>{failure.kind === 'draft' ? 'Discard copy' : 'Dismiss'}</Button>
   </div>
 </div>;
}
