import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildIcsCalendarInvite,
  buildMeetingMarkdown,
  computeCurrentStreak,
  getLastNDaysKeys,
  toIsoDateKey,
  validateImportedKanban,
} from './productivityEngine';

test('computes consecutive habit streaks and 30-day calendar keys accurately', () => {
  const today = new Date(2026, 4, 15);
  const d1 = new Date(2026, 4, 14);
  const d2 = new Date(2026, 4, 13);
  const keys = getLastNDaysKeys(30, today);
  assert.equal(keys.length, 30);
  assert.equal(keys[29], toIsoDateKey(today));

  const streak = computeCurrentStreak(
    [toIsoDateKey(today), toIsoDateKey(d1), toIsoDateKey(d2)],
    today
  );
  assert.equal(streak, 3);

  // Streak continues if today isn't checked yet but yesterday + day before are
  const yesterdayStreak = computeCurrentStreak([toIsoDateKey(d1), toIsoDateKey(d2)], today);
  assert.equal(yesterdayStreak, 2);
});

test('builds shareable meeting markdown and RFC-5545 .ics calendar invites', () => {
  const slots = [{ date: '2026-06-10', startTime: '09:30', endTime: '10:15' }];
  const md = buildMeetingMarkdown('Design Sync', 'UTC+8', slots);
  assert.ok(md.includes('Design Sync'));
  assert.ok(md.includes('2026-06-10'));

  const ics = buildIcsCalendarInvite({ title: 'Design Sync', location: 'Local Call', slots });
  assert.ok(ics.includes('BEGIN:VCALENDAR'));
  assert.ok(ics.includes('DTSTART:20260610T093000'));
  assert.ok(ics.includes('DTEND:20260610T101500'));
  assert.ok(ics.includes('END:VCALENDAR'));
});

test('sanitizes and validates imported Kanban JSON safely', () => {
  const cards = validateImportedKanban([
    { title: 'Ship v2', column: 'in_progress', priority: 'high', checklist: [{ text: 'QA', done: true }] },
  ]);
  assert.equal(cards.length, 1);
  assert.equal(cards[0].column, 'in_progress');
  assert.equal(cards[0].priority, 'high');
  assert.equal(cards[0].checklist[0].done, true);
});
