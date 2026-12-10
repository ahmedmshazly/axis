import { DocPage } from './doc.js';
import raw from '../content/faq.md?raw';

export function FaqPage() {
  return <DocPage raw={raw} eyebrow="Questions" />;
}
