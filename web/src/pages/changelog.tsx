import { DocPage } from './doc.js';
import raw from '../content/changelog.md?raw';

export function ChangelogPage() {
  return <DocPage raw={raw} eyebrow="Changelog" />;
}
