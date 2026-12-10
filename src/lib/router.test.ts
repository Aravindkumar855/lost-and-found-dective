import test from 'node:test';
import assert from 'node:assert/strict';
import { buildPathForView, normalizePathname, parseRouteFromPath } from './router';

test('parseRouteFromPath maps all known main views and dynamic item routes cleanly', () => {
  assert.deepEqual(parseRouteFromPath('/'), { view: 'landing', reportId: null });
  assert.deepEqual(parseRouteFromPath('/catalog'), { view: 'discover', reportId: null });
  assert.deepEqual(parseRouteFromPath('/catalog/'), { view: 'discover', reportId: null });
  assert.deepEqual(parseRouteFromPath('/dashboard'), { view: 'dashboard', reportId: null });
  assert.deepEqual(parseRouteFromPath('/map'), { view: 'map', reportId: null });
  assert.deepEqual(parseRouteFromPath('/tags'), { view: 'tags', reportId: null });
  assert.deepEqual(parseRouteFromPath('/report/lost'), { view: 'report-lost', reportId: null });
  assert.deepEqual(parseRouteFromPath('/report/found'), { view: 'report-found', reportId: null });
  assert.deepEqual(parseRouteFromPath('/settings'), { view: 'settings', reportId: null });
  assert.deepEqual(parseRouteFromPath('/admin'), { view: 'admin', reportId: null });
  assert.deepEqual(parseRouteFromPath('/items/lost_demo_1'), {
    view: 'item-detail',
    reportId: 'lost_demo_1',
  });
});

test('parseRouteFromPath returns not-found for unknown paths instead of landing page', () => {
  assert.deepEqual(parseRouteFromPath('/nonexistent'), { view: 'not-found', reportId: null });
  assert.deepEqual(parseRouteFromPath('/report/unknown'), { view: 'not-found', reportId: null });
  assert.deepEqual(parseRouteFromPath('/foo/bar/baz'), { view: 'not-found', reportId: null });
});

test('buildPathForView round-trips views back to canonical URLs', () => {
  assert.equal(buildPathForView('landing'), '/');
  assert.equal(buildPathForView('discover'), '/catalog');
  assert.equal(buildPathForView('dashboard'), '/dashboard');
  assert.equal(buildPathForView('map'), '/map');
  assert.equal(buildPathForView('tags'), '/tags');
  assert.equal(buildPathForView('report-lost'), '/report/lost');
  assert.equal(buildPathForView('report-found'), '/report/found');
  assert.equal(buildPathForView('settings'), '/settings');
  assert.equal(buildPathForView('admin'), '/admin');
  assert.equal(buildPathForView('item-detail', 'found_demo_2'), '/items/found_demo_2');
  assert.equal(buildPathForView('not-found'), null);
});

test('normalizePathname strips trailing slashes and query/hash fragments', () => {
  assert.equal(normalizePathname('/catalog/?sort=recent#top'), '/catalog');
  assert.equal(normalizePathname('///'), '/');
});
