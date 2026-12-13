import { DocPage } from './doc.js';
import raw from '../content/contact.md?raw';

export function ContactPage() {
  return <DocPage raw={raw} eyebrow="Contact" contact />;
}
