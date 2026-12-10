// Solutions: the index and the three audiences, rendered from the copy
// lane's files so a revision is a file swap.
import { DocPage } from './doc.js';
import index from '../content/solutions.md?raw';
import solo from '../content/solo.md?raw';
import freelancers from '../content/freelancers.md?raw';
import students from '../content/students.md?raw';

export function SolutionsPage() {
  return <DocPage raw={index} eyebrow="Solutions" />;
}

export function SoloPage() {
  return <DocPage raw={solo} eyebrow="Solutions" />;
}

export function FreelancersPage() {
  return <DocPage raw={freelancers} eyebrow="Solutions" />;
}

export function StudentsPage() {
  return <DocPage raw={students} eyebrow="Solutions" />;
}
