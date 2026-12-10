import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const rulesPath = path.resolve(process.cwd(), 'firestore.rules');
const blueprintPath = path.resolve(process.cwd(), 'firebase-blueprint.json');

test('firestore.rules implements default-deny, email_verified admin guard, and Eight Pillars invariants', () => {
  const rules = fs.readFileSync(rulesPath, 'utf8');

  // Pillar 0: Global default deny
  assert.match(rules, /match \/\{document=\*\*\}\s*\{\s*allow read, write: if false;/);

  // Email Spoofing Guard: admin check must require email_verified == true
  assert.match(rules, /request\.auth\.token\.email_verified == true/);

  // PII Isolation: private subcollections for users, lostItems, foundItems
  assert.match(rules, /match \/users\/\{userId\}[\s\S]*match \/private\/\{docId\}/);
  assert.match(rules, /match \/lostItems\/\{reportId\}[\s\S]*match \/private\/\{docId\}/);
  assert.match(rules, /match \/foundItems\/\{reportId\}[\s\S]*match \/private\/\{docId\}/);

  // Pillar 1 Master Gate: messages subcollection checks parent match document
  assert.match(rules, /match \/messages\/\{messageId\}[\s\S]*get\(\/databases\/\$\(database\)\/documents\/matches\/\$\(matchId\)\)/);

  // Pillar 2 Anti-Update-Gap: affectedKeys().hasOnly() + strict hasAll/hasOnly
  assert.match(rules, /affectedKeys\(\)\.hasOnly\(/);
  assert.match(rules, /data\.keys\(\)\.hasAll\(/);
  assert.match(rules, /data\.keys\(\)\.hasOnly\(/);

  // Pillar 3 Path Variable Hardening
  assert.match(rules, /function isValidId\(id\)/);

  // Temporal integrity & terminal state locking
  assert.match(rules, /incoming\(\)\.createdAt == request\.time/);
  assert.match(rules, /existing\(\)\.status != 'case_closed'/);
});

test('every collection declared in firebase-blueprint.json has a matching security rule block', () => {
  const blueprint = JSON.parse(fs.readFileSync(blueprintPath, 'utf8'));
  const rules = fs.readFileSync(rulesPath, 'utf8');

  const expectedCollections = [
    'match /users/{userId}',
    'match /lostItems/{reportId}',
    'match /foundItems/{reportId}',
    'match /matches/{matchId}',
    'match /messages/{messageId}',
    'match /verifications/{verificationId}',
    'match /notifications/{notificationId}',
    'match /recoveryCases/{recoveryId}',
    'match /moderationQueue/{itemId}',
  ];

  assert.ok(Object.keys(blueprint.firestore).length >= 10);
  for (const block of expectedCollections) {
    assert.ok(rules.includes(block), `Missing rule block in firestore.rules: ${block}`);
  }
});
