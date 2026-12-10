import test from 'node:test';
import assert from 'node:assert/strict';
import {
  advanceRecoveryCase,
  canAccessMatch,
  canModifyReport,
  canTransitionStatus,
  generateCaseCode,
  getNextRecoveryStatus,
  RECOVERY_STAGES,
} from './workflow';
import { createDemoDataset } from './demoSeed';

test('RECOVERY_STAGES defines all 9 workflow statuses in order', () => {
  assert.equal(RECOVERY_STAGES.length, 9);
  assert.equal(RECOVERY_STAGES[0].status, 'report_submitted');
  assert.equal(RECOVERY_STAGES[8].status, 'case_closed');
  assert.equal(getNextRecoveryStatus('report_submitted'), 'ai_analysis_in_progress');
  assert.equal(getNextRecoveryStatus('case_closed'), null);
});

test('terminal state locking blocks non-admin updates after case_closed while allowing admin override', () => {
  assert.equal(canTransitionStatus('ownership_verified', 'recovery_arranged', 'user'), true);
  assert.equal(canTransitionStatus('case_closed', 'item_recovered', 'user'), false);
  assert.equal(canTransitionStatus('case_closed', 'item_recovered', 'admin'), true);
});

test('advanceRecoveryCase appends audit timeline event and updates case status', () => {
  const demo = createDemoDataset();
  const baseCase = demo.recoveryCases[0];
  const initialLen = baseCase.timeline.length;

  const updated = advanceRecoveryCase(
    baseCase,
    'recovery_arranged',
    'Maya Lin',
    'Scheduled pickup at Central Library Desk for 2:30 PM',
    'user'
  );

  assert.equal(updated.status, 'recovery_arranged');
  assert.equal(updated.timeline.length, initialLen + 1);
  assert.equal(updated.timeline[updated.timeline.length - 1].actor, 'Maya Lin');
});

test('generateCaseCode creates deterministic formatted recovery codes', () => {
  const code = generateCaseCode('match_demo_99ab');
  assert.match(code, /^FND-\d{4}-[A-Z0-9]{4}$/);
});

test('RBAC helpers prevent unauthorized users from modifying others reports or accessing private matches', () => {
  const demo = createDemoDataset();
  const maya = demo.users[0];
  const devon = demo.users[1];
  const priya = demo.users[2];
  const verifiedAdmin = {
    userId: 'uid_verified_admin_test',
    name: 'Verified Admin',
    email: 'admin@example.com',
    role: 'admin' as const,
    contactPreference: 'in_app' as const,
    createdAt: '2026-12-01T00:00:00.000Z',
    isDemo: false,
  };

  assert.ok(
    demo.users.every((u) => u.role === 'user' && u.email.endsWith('@demo.findit.ai')),
    'All demo personas must be isolated @demo.findit.ai standard users'
  );

  const mayaReport = demo.lostItems[0];
  assert.equal(canModifyReport(maya, mayaReport), true);
  assert.equal(canModifyReport(devon, mayaReport), false);
  assert.equal(canModifyReport(verifiedAdmin, mayaReport), true);

  assert.equal(canAccessMatch(maya, 'demo_user_maya', 'demo_user_devon'), true);
  assert.equal(canAccessMatch(devon, 'demo_user_maya', 'demo_user_devon'), true);
  assert.equal(canAccessMatch(priya, 'demo_user_maya', 'demo_user_devon'), false);
  assert.equal(canAccessMatch(verifiedAdmin, 'demo_user_maya', 'demo_user_devon'), true);
});
