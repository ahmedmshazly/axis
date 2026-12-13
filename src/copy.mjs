// Canonical English UI vocabulary. Pure, so domain-adjacent presentation and tests can share it.
export const COPY = {
  "action": {
    "addTask": "Add task",
    "addProject": "Add project",
    "addGoal": "Add goal",
    "openTask": "Open task",
    "openBoard": "Open board",
    "openFocus": "Open Focus",
    "openProjects": "Open projects",
    "clearFilters": "Clear filters",
    "clearPriority": "Clear priority filter",
    "showAllStates": "Show all states",
    "addLink": "Add link",
    "addNote": "Add note",
    "deleteTask": "Delete task",
    "archiveTask": "Archive task",
    "restoreTask": "Restore task",
    "restoreProject": "Restore project",
    "deleteProject": "Delete project",
    "tryAgain": "Try again",
    "reload": "Reload",
    "cancel": "Cancel",
    "exportJSON": "Export workspace as JSON",
    "exportMarkdown": "Export workspace as Markdown"
  },
  "filter": {
    "anyProject": "Any project",
    "anyGoal": "Any goal",
    "anyPriority": "Any priority",
    "nextMove": "Next move",
    "ownedBy": "Owned by",
    "noPriority": "Unclassified",
    "notSet": "Not set"
  },
  "notice": {
    "savedCloud": "Workspace changes saved to your cloud.",
    "undoReplaced": "Too late to undo: another change replaced it.",
    "exportMarkdown": "Workspace exported as Markdown.",
    "deletedLocal": "Local workspace deleted from this browser. This cannot be undone.",
    "incompleteBackup": "This backup is incomplete. Nothing was imported.",
    "newerBackup": "This backup was made by a newer version of Axis. Nothing was imported. Update Axis, then try again.",
    "invalidBackup": "Could not read this backup. Nothing was imported. Choose a valid Axis JSON backup and try again.",
    "donePolicy": "Finished-task visibility updated."
  },
  "empty": {
    "boardTitle": "No tasks yet",
    "boardBody": "Add a task to your Inbox or Board. A title is enough.",
    "inboxTitle": "Inbox is empty",
    "inboxBody": "Capture a task here before deciding where it belongs.",
    "projectsTitle": "No projects yet",
    "projectsBody": "Add a project or start from a template. Archived projects remain in Archive.",
    "decisionsTitle": "No decisions waiting on you",
    "decisionsBody": "Approvals, unverified completions, blocked work and unanswered questions appear here.",
    "focusTitle": "No actionable tasks",
    "focusBody": "Waiting, backlog, inbox and inactive project work are not recommended here. Review the board or the dates below.",
    "activityTitle": "No current agent activity",
    "activityBody": "Assign work to an agent on the Board. Activity here comes from task records, not live telemetry.",
    "archiveTitle": "Nothing archived yet",
    "archiveBody": "Archiving a task or project moves it here. It keeps its record and can be restored.",
    "linksTitle": "No links yet",
    "linksBody": "Keep useful links close to your work.",
    "clearBody": "Clear the applied filters to review the full queue."
  },
  "error": {
    "screenTitle": "This screen could not be drawn.",
    "screenBody": "This error does not itself delete saved work. Recent unsaved changes may need recovery.",
    "screenNext": "Try drawing the screen again first. Reload if that does not help. Avoid clearing browser data.",
    "tooMany": "Too many attempts. Wait a few minutes, then try again.",
    "disabledAccount": "This account is disabled. Contact support if you need access."
  },
  "entity": {
    "agentActivity": "Agent activity",
    "links": "Links",
    "nextMove": "Next move",
    "ownedBy": "Owned by",
    "whoDoesThis": "Who does this",
    "unclassified": "Unclassified",
    "notSet": "Not set",
    "expected": "Expected",
    "deadline": "Deadline",
    "waiting": "Waiting",
    "toCheck": "To check"
  }
};

export function priorityName(q) {
  const names = {q1:"Do now · Q1",q2:"Plan · Q2",q3:"Simplify · Q3",q4:"Reconsider · Q4",none:COPY.filter.noPriority};
  return Object.hasOwn(names,q) ? names[q] : "Priority not recorded";
}
export function visibilityLabel(lane, shown) { return `${lane}: ${shown ? "shown" : "hidden"}`; }
