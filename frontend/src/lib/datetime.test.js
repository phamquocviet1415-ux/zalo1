import { describe, test, expect } from 'vitest';
import { toLocalParts, fromLocalParts, dayKey, dayLabel, timeLabel, groupByDay, reminderLabel } from './datetime';

// Tests run with TZ=Asia/Ho_Chi_Minh (see vite.config.js)
describe('local date/time conversion', () => {
  test('fromLocalParts treats inputs as local time and returns ISO UTC', () => {
    expect(fromLocalParts('2026-12-01', '09:30')).toBe('2026-12-01T02:30:00.000Z');
  });

  test('fromLocalParts returns null for incomplete or invalid input', () => {
    expect(fromLocalParts('', '09:30')).toBeNull();
    expect(fromLocalParts('2026-12-01', '')).toBeNull();
    expect(fromLocalParts('2026-13-45', '25:99')).toBeNull();
  });

  test('toLocalParts is the inverse of fromLocalParts', () => {
    expect(toLocalParts('2026-12-01T02:30:00.000Z')).toEqual({ date: '2026-12-01', time: '09:30' });
  });
});

describe('labels', () => {
  const now = new Date('2026-11-28T03:00:00Z'); // Sat 28/11 10:00 local

  test('dayLabel says Hôm nay / Ngày mai / weekday + date', () => {
    expect(dayLabel('2026-11-28T15:00:00Z', now)).toBe('Hôm nay');
    expect(dayLabel('2026-11-28T18:00:00Z', now)).toBe('Ngày mai'); // 01:00 on 29/11 local
    expect(dayLabel('2026-12-01T02:00:00Z', now)).toBe('Thứ Ba, 01/12');
    expect(dayLabel('2026-11-27T02:00:00Z', now)).toBe('Hôm qua');
  });

  test('timeLabel is 24h HH:mm local', () => {
    expect(timeLabel('2026-11-28T07:05:00Z')).toBe('14:05');
  });

  test('dayKey uses the local calendar day', () => {
    expect(dayKey('2026-11-28T17:30:00Z')).toBe('2026-11-29');
  });

  test('reminderLabel describes the lead time', () => {
    expect(reminderLabel(0)).toBe('Nhắc đúng giờ');
    expect(reminderLabel(30)).toBe('Nhắc trước 30 phút');
    expect(reminderLabel(60)).toBe('Nhắc trước 1 giờ');
    expect(reminderLabel(90)).toBe('Nhắc trước 90 phút');
    expect(reminderLabel(1440)).toBe('Nhắc trước 1 ngày');
  });
});

test('groupByDay keeps order and groups by local day', () => {
  const items = [
    { id: 1, startsAt: '2026-11-28T02:00:00Z' },
    { id: 2, startsAt: '2026-11-28T10:00:00Z' },
    { id: 3, startsAt: '2026-11-28T18:00:00Z' },
  ];
  expect(groupByDay(items).map((g) => [g.key, g.items.map((i) => i.id)])).toEqual([
    ['2026-11-28', [1, 2]],
    ['2026-11-29', [3]],
  ]);
});
