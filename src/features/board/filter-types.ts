export interface FilterState {
  project: string;
  goal: string;
  priority: string;
  q: string;
  status: string[];
  turn: string[];
  owner: string[];
  oversight: string[];
  gate: string[];
  verification: string[];
  date: string[];
  flag: string[];
  view: 'board' | 'matrix';
  lens: 'workflow' | 'turn';
  show: { backlog: boolean; done: boolean };
  slice: null | 'today';
  ignored?: Array<{ key: string; value: string }>;
}
