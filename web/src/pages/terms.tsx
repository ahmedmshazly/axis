import { DocPage } from './doc.js';
import raw from '../content/terms.md?raw';

export function TermsPage() {
  return <DocPage raw={raw} eyebrow="Terms" />;
}
