import { DocPage } from './doc.js';
import raw from '../content/security.md?raw';

export function SecurityPage() {
  return <DocPage raw={raw} eyebrow="Security" />;
}
