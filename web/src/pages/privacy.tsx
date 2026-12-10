import { DocPage } from './doc.js';
import raw from '../content/privacy.md?raw';

export function PrivacyPage() {
  return <DocPage raw={raw} eyebrow="Privacy" />;
}
