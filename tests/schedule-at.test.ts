import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';

import {scheduleAt} from '../src/shared/timers/schedule-at.js';

const DAY_MS = 24 * 60 * 60 * 1000;

describe('scheduleAt', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-11-11T12:00:00.000Z'));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('runs the callback at the requested time', () => {
    const callback = vi.fn();
    scheduleAt(new Date(Date.now() + 1000), callback);

    vi.advanceTimersByTime(999);
    expect(callback).not.toHaveBeenCalled();

    vi.advanceTimersByTime(1);
    expect(callback).toHaveBeenCalledOnce();
  });

  it('waits past the maximum setTimeout delay instead of firing early', () => {
    const callback = vi.fn();
    scheduleAt(new Date(Date.now() + 30 * DAY_MS), callback);

    vi.advanceTimersByTime(25 * DAY_MS);
    expect(callback).not.toHaveBeenCalled();

    vi.advanceTimersByTime(5 * DAY_MS);
    expect(callback).toHaveBeenCalledOnce();
  });

  it('runs right away when the time has already passed', () => {
    const callback = vi.fn();

    scheduleAt(new Date(Date.now() - 1000), callback);

    expect(callback).toHaveBeenCalledOnce();
  });

  it('cancels a pending callback, including chained timers', () => {
    const callback = vi.fn();
    const cancel = scheduleAt(new Date(Date.now() + 30 * DAY_MS), callback);

    vi.advanceTimersByTime(25 * DAY_MS);
    cancel();
    vi.advanceTimersByTime(10 * DAY_MS);

    expect(callback).not.toHaveBeenCalled();
  });
});
