// Fictional editorial examples; never live workspace data.
export const FEATURE_FIGURES = {
  "inbox": {
    "summary": "Title-only capture; triage later.",
    "title": "Capture, then decide",
    "rows": [
      [
        "Capture",
        "Check the greenhouse measurements"
      ],
      [
        "Inbox",
        "Title saved; context optional"
      ],
      [
        "Review",
        "Choose a workflow lane and optional priority, project or dates"
      ]
    ],
    "caption": "A fictional task moves from a thought to Inbox and then into the workflow."
  },
  "board": {
    "summary": "Five lanes, one task identity.",
    "title": "The five-lane workflow",
    "rows": [
      [
        "Backlog",
        "Sketch planting options"
      ],
      [
        "To do",
        "Review the irrigation layout"
      ],
      [
        "In progress",
        "Measure the garden"
      ],
      [
        "Waiting",
        "Confirm delivery slot"
      ],
      [
        "Done",
        "Choose the pots"
      ]
    ],
    "caption": "Five fictional tasks, one in each workflow lane. Inbox is a separate capture state."
  },
  "matrix-focus": {
    "summary": "Priority is independent of status.",
    "title": "Two readings of the same work",
    "rows": [
      [
        "Do now",
        "Important · urgent"
      ],
      [
        "Plan",
        "Important · not urgent"
      ],
      [
        "Simplify",
        "Urgent · not important"
      ],
      [
        "Reconsider",
        "Neither"
      ],
      [
        "Unclassified",
        "No priority decision yet"
      ],
      [
        "Suggested next",
        "Review the irrigation layout · deadline today"
      ],
      [
        "Date watch",
        "Confirm delivery slot · expected tomorrow"
      ]
    ],
    "caption": "Priority, an actionable recommendation and a separate date watch. Fictional examples."
  },
  "projects": {
    "summary": "Count progress from the tasks.",
    "title": "A project with sections",
    "rows": [
      [
        "Garden renovation",
        "Objective: prepare the garden"
      ],
      [
        "Planning · 1 of 2 done",
        "Choose the pots · done"
      ],
      [
        "Installation · 0 of 1 done",
        "Measure the garden · to do"
      ],
      [
        "Total",
        "1 of 3 tasks done"
      ]
    ],
    "caption": "An illustrative project with two sections and task-count progress."
  },
  "goals": {
    "summary": "Count evidence; declare achievement yourself.",
    "title": "Outcome, milestones, work",
    "rows": [
      [
        "Goal",
        "A garden ready for summer"
      ],
      [
        "Success criterion",
        "Planting area ready for use"
      ],
      [
        "Milestones",
        "1 of 2 achieved"
      ],
      [
        "Linked tasks",
        "2 of 4 done"
      ],
      [
        "Outcome",
        "Active · achievement not declared"
      ]
    ],
    "caption": "A goal with independent milestone and task counts; no estimated percentage."
  },
  "recurrence": {
    "summary": "An interval and optional end date.",
    "title": "One occurrence at a time",
    "rows": [
      [
        "Rule",
        "Every week"
      ],
      [
        "Current · complete",
        "Weekly garden review · 7 June"
      ],
      [
        "Next · To do",
        "Weekly garden review · 14 June"
      ],
      [
        "Optional end",
        "No new occurrence after the end date"
      ]
    ],
    "caption": "Example of a weekly recurrence completing on 7 June and creating a successor for 14 June."
  },
  "search": {
    "summary": "Search outside current board filters.",
    "title": "Search across work and context",
    "rows": [
      [
        "Query",
        "irrigation"
      ],
      [
        "Task",
        "Review the irrigation layout · To do"
      ],
      [
        "Project",
        "Garden renovation · objective: irrigation"
      ],
      [
        "Goal",
        "Water-ready garden · success criterion: irrigation"
      ],
      [
        "Action",
        "Open a result, or capture a draft if nothing matches"
      ]
    ],
    "caption": "Illustrative search results grouped by entity; not a live query."
  },
  "export": {
    "summary": "Backup is a deliberate action, not a service.",
    "title": "Two file formats, different purposes",
    "rows": [
      [
        "JSON · workspace snapshot",
        "Tasks, projects, goals and snapshot metadata"
      ],
      [
        "Markdown · reading copy",
        "Readable project and task report"
      ],
      [
        "Restore JSON",
        "Validate the file → confirm replacement"
      ]
    ],
    "caption": "Conceptual export flow. The two formats are not interchangeable restore files."
  },
  "local-mode": {
    "summary": "Browser storage is not a backup.",
    "title": "Choose where work is stored",
    "rows": [
      [
        "Local mode",
        "This browser · no sign-in"
      ],
      [
        "JSON backup",
        "Export before clearing browser data"
      ],
      [
        "Cloud mode",
        "Private account · service-dependent sync"
      ],
      [
        "Recovery",
        "Keep a copy until save acknowledgement"
      ]
    ],
    "caption": "Two storage modes and a deliberate backup path; not an automatic transfer."
  }
} as const;
export type FeatureSlug = keyof typeof FEATURE_FIGURES;
