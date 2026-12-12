// The features index and its eight detail pages, rendered from the copy
// lane's files. One capability per page, each stating what it does and what
// it does not, with the claims checked against the app before they ship.
import { DocPage } from './doc.js';
import index from '../content/features.md?raw';
import board from '../content/board.md?raw';
import inbox from '../content/inbox.md?raw';
import matrixFocus from '../content/matrix-focus.md?raw';
import projects from '../content/projects.md?raw';
import recurrence from '../content/recurrence.md?raw';
import search from '../content/search.md?raw';
import exportMd from '../content/export.md?raw';
import goals from '../content/goals.md?raw';
import localMode from '../content/local-mode.md?raw';

export function FeaturesPage() {
  return <DocPage raw={index} eyebrow="Features" />;
}

export function BoardPage() {
  return <DocPage raw={board} eyebrow="Features" />;
}

export function InboxPage() {
  return <DocPage raw={inbox} eyebrow="Features" />;
}

export function MatrixFocusPage() {
  return <DocPage raw={matrixFocus} eyebrow="Features" />;
}

export function ProjectsPage() {
  return <DocPage raw={projects} eyebrow="Features" />;
}

export function RecurrencePage() {
  return <DocPage raw={recurrence} eyebrow="Features" />;
}

export function SearchPage() {
  return <DocPage raw={search} eyebrow="Features" />;
}

export function ExportPage() {
  return <DocPage raw={exportMd} eyebrow="Features" />;
}

export function GoalsPage() {
  return <DocPage raw={goals} eyebrow="Features" />;
}

export function LocalModePage() {
  return <DocPage raw={localMode} eyebrow="Features" />;
}
