import {
  PRIORITY_BANDS,
  availableTransitions,
  checkTransition,
  isManager,
  isOverdue,
  priorityBandFor,
} from './workOrders';

/**
 * The work order lifecycle rules, checked one edge at a time. These are the rules
 * the API enforces, so the expectations here are the product rules themselves.
 */

const manager = (from: any, to: any, extra: Partial<{ hasAssignee: boolean }> = {}) =>
  checkTransition({ from, to, role: 'OWNER', isAssignee: false, hasAssignee: extra.hasAssignee ?? true });

describe('who may move a job', () => {
  it('lets an owner assign an open job that has somebody to do it', () => {
    expect(manager('OPEN', 'ASSIGNED').allowed).toBe(true);
  });

  it('refuses to assign an open job with nobody on it', () => {
    const check = manager('OPEN', 'ASSIGNED', { hasAssignee: false });
    expect(check.allowed).toBe(false);
    expect(check.reason).toContain('Pick who is doing the job');
  });

  it('refuses a plain engineer assigning work to someone else', () => {
    const check = checkTransition({ from: 'OPEN', to: 'ASSIGNED', role: 'ENGINEER', isAssignee: false, hasAssignee: true });
    expect(check.allowed).toBe(false);
    expect(check.reason).toContain('owner or admin');
  });

  it('lets the assignee start their own job, and refuses a different engineer', () => {
    const mine = checkTransition({ from: 'ASSIGNED', to: 'IN_PROGRESS', role: 'ENGINEER', isAssignee: true, hasAssignee: true });
    expect(mine.allowed).toBe(true);
    const theirs = checkTransition({ from: 'ASSIGNED', to: 'IN_PROGRESS', role: 'ENGINEER', isAssignee: false, hasAssignee: true });
    expect(theirs.allowed).toBe(false);
    expect(theirs.reason).toContain('Only the person assigned');
  });

  it('lets the assignee finish the work but not verify it', () => {
    expect(checkTransition({ from: 'IN_PROGRESS', to: 'DONE', role: 'TECHNICIAN', isAssignee: true, hasAssignee: true }).allowed).toBe(true);
    const verify = checkTransition({ from: 'DONE', to: 'VERIFIED', role: 'ENGINEER', isAssignee: true, hasAssignee: true });
    expect(verify.allowed).toBe(false);
    expect(verify.reason).toContain('owner or admin');
    expect(manager('DONE', 'VERIFIED').allowed).toBe(true);
  });
});

describe('states a job may not jump to', () => {
  it('refuses skipping the assignment and the work itself', () => {
    const skip = manager('OPEN', 'IN_PROGRESS');
    expect(skip.allowed).toBe(false);
    expect(skip.reason).toContain('cannot go straight to');
    expect(manager('OPEN', 'DONE').allowed).toBe(false);
    expect(manager('ASSIGNED', 'DONE').allowed).toBe(false);
  });

  it('refuses a move to the state it is already in', () => {
    const same = manager('IN_PROGRESS', 'IN_PROGRESS');
    expect(same.allowed).toBe(false);
    expect(same.reason).toContain('already in progress');
  });

  it('refuses anything out of verified or canceled', () => {
    for (const to of ['OPEN', 'ASSIGNED', 'IN_PROGRESS', 'DONE', 'VERIFIED', 'CANCELED'] as const) {
      expect(manager('VERIFIED', to).allowed).toBe(false);
      expect(manager('CANCELED', to).allowed).toBe(false);
    }
  });

  it('lets an owner cancel a job that is still open, and reopen work that came back wrong', () => {
    expect(manager('OPEN', 'CANCELED').allowed).toBe(true);
    expect(manager('IN_PROGRESS', 'CANCELED').allowed).toBe(true);
    expect(manager('DONE', 'IN_PROGRESS').allowed).toBe(true);
  });
});

describe('the buttons a caller gets', () => {
  it('gives an assigned technician exactly one move: start work', () => {
    const moves = availableTransitions({ from: 'ASSIGNED', role: 'TECHNICIAN', isAssignee: true, hasAssignee: true });
    expect(moves.map(m => m.to)).toEqual(['IN_PROGRESS']);
  });

  it('gives an owner the moves the rules allow and no others', () => {
    const moves = availableTransitions({ from: 'DONE', role: 'OWNER', isAssignee: false, hasAssignee: true });
    expect(moves.map(m => m.to).sort()).toEqual(['CANCELED', 'IN_PROGRESS', 'VERIFIED']);
  });

  it('gives nobody a move out of a verified job', () => {
    expect(availableTransitions({ from: 'VERIFIED', role: 'OWNER', isAssignee: true, hasAssignee: true })).toHaveLength(0);
  });
});

describe('priority band and lateness', () => {
  it('bands a defect by the same severity defaults the money uses', () => {
    expect(priorityBandFor(0.6)).toBe('URGENT');
    expect(priorityBandFor(PRIORITY_BANDS.URGENT)).toBe('URGENT');
    expect(priorityBandFor(0.35)).toBe('HIGH');
    expect(priorityBandFor(0.07)).toBe('MEDIUM');
    expect(priorityBandFor(0.05)).toBe('MEDIUM');
    expect(priorityBandFor(0)).toBe('LOW');
    expect(priorityBandFor(null)).toBe('LOW');
  });

  it('counts a job late only while it is still open', () => {
    const yesterday = new Date(Date.now() - 86400000);
    const tomorrow = new Date(Date.now() + 86400000);
    expect(isOverdue(yesterday, 'OPEN')).toBe(true);
    expect(isOverdue(yesterday, 'IN_PROGRESS')).toBe(true);
    expect(isOverdue(yesterday, 'DONE')).toBe(false);
    expect(isOverdue(yesterday, 'CANCELED')).toBe(false);
    expect(isOverdue(tomorrow, 'OPEN')).toBe(false);
    expect(isOverdue(null, 'OPEN')).toBe(false);
  });

  it('treats owner and admin as managers, and nobody else', () => {
    expect(isManager('OWNER')).toBe(true);
    expect(isManager('ADMIN')).toBe(true);
    expect(isManager('ENGINEER')).toBe(false);
    expect(isManager('TECHNICIAN')).toBe(false);
    expect(isManager(null)).toBe(false);
  });
});
