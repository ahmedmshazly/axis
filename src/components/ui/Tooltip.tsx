// Supplementary description, never the only name or instruction for a control.
// Inline placement is intended for unclipped regions; use visible help in
// dense or overflow-clipped contexts. No new dependency or motion.
import { cloneElement, useEffect, useId, useState } from 'react';
import type { ReactElement } from 'react';
import { describedBy } from './control-utils.mjs';

export function Tooltip({ text, children }: { text: string; children: ReactElement }) {
  const id = useId();
  const [hover, setHover] = useState(false);
  const [focus, setFocus] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const visible = (hover || focus) && !dismissed;
  useEffect(() => {
    if (!visible) return;
    const dismiss = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); setDismissed(true); }
    };
    window.addEventListener('keydown', dismiss, true);
    return () => window.removeEventListener('keydown', dismiss, true);
  }, [visible]);
  return (
    <span className="ui-tooltip-anchor"
      onPointerEnter={(e) => { if (e.pointerType !== 'touch') { setHover(true); if (!focus) setDismissed(false); } }}
      onPointerLeave={() => { setHover(false); if (!focus) setDismissed(false); }}
      onFocus={() => { setFocus(true); if (!hover) setDismissed(false); }}
      onBlur={() => { setFocus(false); if (!hover) setDismissed(false); }}
      >
      {cloneElement(children, { 'aria-describedby': describedBy(children.props['aria-describedby'], id) })}
      <span id={id} role="tooltip" className="ui-tooltip" hidden={!visible}>{text}</span>
    </span>
  );
}
