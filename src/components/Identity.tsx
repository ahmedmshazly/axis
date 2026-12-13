import { useMemo } from 'react';
import type { CSSProperties } from 'react';
import { glyphSvg } from '../identity/glyphs.mjs';
import type { Identity } from '../identity/glyphs.mjs';
import { buildIdentityRegistry } from '../identity/registry.mjs';
import type { Project, Goal } from '../schema.js';
export type { Identity };

export function useIdentityRegistry(projects: Project[], goals?: Goal[]) {
  return useMemo(() => buildIdentityRegistry(projects, goals), [projects, goals]);
}
export function IdentityGlyph({ identity, size = 16 }: {identity: Identity; size?: number}) {
  // Only trusted, fixed geometry from the generator enters this SVG. Names
  // are never interpolated into markup and remain React-escaped text.
  return <span className="identity-glyph" data-kind={identity.goal ? 'goal' : 'project'} aria-hidden="true" style={{'--identity-ink': `var(--identity-${identity.hue}-${identity.tone})`} as CSSProperties} dangerouslySetInnerHTML={{__html:glyphSvg(identity,size)}} />;
}
export function IdentityLabel({ identity, fullName, size = 16, prefix = '', suffix = '' }: {identity: Identity; fullName?: string; size?: number; prefix?: string; suffix?: string}) {
  return <span className="identity-label" title={fullName || identity.short}><IdentityGlyph identity={identity} size={size}/><span className="identity-name" dir="auto">{prefix}{identity.short}{suffix}</span></span>;
}
