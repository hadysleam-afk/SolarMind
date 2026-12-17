/**
 * The work order state machine and priority banding, in one place on the server.
 *
 * The screens only render what these functions decide. Nothing in the browser is
 * allowed to invent a status, a next step or a priority.
 */

export const WORK_ORDER_STATUSES = [
  'OPEN',
  'ASSIGNED',
  'IN_PROGRESS',
  'DONE',
  'VERIFIED',
  'CANCELED',
] as const;

export type WorkOrderStatus = (typeof WORK_ORDER_STATUSES)[number];

/** Roles that may assign, cancel and verify: the company's owners and admins. */
export const MANAGER_ROLES = ['OWNER', 'ADMIN'];

export const isManager = (role: string | null | undefined): boolean =>
  MANAGER_ROLES.includes(String(role || ''));

/** Who may move an order along a given edge. */
export type Actor = 'MANAGER' | 'ASSIGNEE_OR_MANAGER' | 'ASSIGNEE';

export interface Transition {
  from: WorkOrderStatus;
  to: WorkOrderStatus;
  actor: Actor;
  /** ASSIGNED needs someone to do the work, so the order must carry an assignee. */
  requiresAssignee?: boolean;
  /** Human wording shown on the button for this move. */
  label: string;
}

export const TRANSITIONS: Transition[] = [
  { from: 'OPEN', to: 'ASSIGNED', actor: 'MANAGER', requiresAssignee: true, label: 'Assign the job to a team member' },
  { from: 'OPEN', to: 'CANCELED', actor: 'MANAGER', label: 'Cancel the job' },
  { from: 'ASSIGNED', to: 'IN_PROGRESS', actor: 'ASSIGNEE_OR_MANAGER', label: 'Start work' },
  { from: 'ASSIGNED', to: 'OPEN', actor: 'MANAGER', label: 'Remove the assignee' },
  { from: 'ASSIGNED', to: 'CANCELED', actor: 'MANAGER', label: 'Cancel the job' },
  { from: 'IN_PROGRESS', to: 'DONE', actor: 'ASSIGNEE_OR_MANAGER', label: 'Mark the work done' },
  { from: 'IN_PROGRESS', to: 'ASSIGNED', actor: 'MANAGER', label: 'Send it back to the assignee' },
  { from: 'IN_PROGRESS', to: 'CANCELED', actor: 'MANAGER', label: 'Cancel the job' },
  { from: 'DONE', to: 'VERIFIED', actor: 'MANAGER', label: 'Verify the work' },
  { from: 'DONE', to: 'IN_PROGRESS', actor: 'MANAGER', label: 'Reopen: the work is not finished' },
  { from: 'DONE', to: 'CANCELED', actor: 'MANAGER', label: 'Cancel the job' },
];

/** VERIFIED and CANCELED are final: nothing leaves them. */
export const TERMINAL_STATUSES: WorkOrderStatus[] = ['VERIFIED', 'CANCELED'];

export interface TransitionCheck {
  allowed: boolean;
  reason?: string;
  transition?: Transition;
}

const human = (status: string) => status.toLowerCase().replace('_', ' ');

export const checkTransition = (input: {
  from: WorkOrderStatus;
  to: WorkOrderStatus;
  role: string | null | undefined;
  isAssignee: boolean;
  hasAssignee: boolean;
}): TransitionCheck => {
  const { from, to, role, isAssignee, hasAssignee } = input;

  if (from === to) {
    return { allowed: false, reason: `The job is already ${human(to)}` };
  }

  if (TERMINAL_STATUSES.includes(from)) {
    return { allowed: false, reason: `A ${human(from)} job cannot change status` };
  }

  const transition = TRANSITIONS.find(t => t.from === from && t.to === to);
  if (!transition) {
    return { allowed: false, reason: `A ${human(from)} job cannot go straight to ${human(to)}` };
  }

  const manager = isManager(role);
  const allowedByRole =
    transition.actor === 'MANAGER'
      ? manager
      : transition.actor === 'ASSIGNEE_OR_MANAGER'
        ? manager || isAssignee
        : isAssignee;

  if (!allowedByRole) {
    return {
      allowed: false,
      reason:
        transition.actor === 'MANAGER'
          ? 'Only an owner or admin can do this'
          : 'Only the person assigned to this job can do this',
    };
  }

  if (transition.requiresAssignee && !hasAssignee) {
    return { allowed: false, reason: 'Pick who is doing the job first' };
  }

  return { allowed: true, transition };
};

/** The moves this caller may make right now, for the buttons on the card. */
export const availableTransitions = (input: {
  from: WorkOrderStatus;
  role: string | null | undefined;
  isAssignee: boolean;
  hasAssignee: boolean;
}): Transition[] =>
  TRANSITIONS.filter(t => t.from === input.from && checkTransition({ ...input, to: t.to }).allowed);

/**
 * Priority band from the defect's severity, using the same documented severity
 * defaults the money calculation uses. The bands are defaults too: an owner or
 * admin can override the band on a job, and the change is recorded in its history.
 */
export const PRIORITY_BANDS = { URGENT: 0.5, HIGH: 0.2, MEDIUM: 0.05 } as const;

export const priorityBandFor = (severity: number | null | undefined): string => {
  const value = Number(severity ?? 0);
  if (value >= PRIORITY_BANDS.URGENT) return 'URGENT';
  if (value >= PRIORITY_BANDS.HIGH) return 'HIGH';
  if (value >= PRIORITY_BANDS.MEDIUM) return 'MEDIUM';
  return 'LOW';
};

/** A job is overdue when it has a due date in the past and is not finished. */
export const isOverdue = (
  dueDate: Date | null | undefined,
  status: string,
  now: Date = new Date()
): boolean => {
  if (!dueDate) return false;
  if (status === 'DONE' || status === 'VERIFIED' || status === 'CANCELED') return false;
  return dueDate.getTime() < now.getTime();
};
