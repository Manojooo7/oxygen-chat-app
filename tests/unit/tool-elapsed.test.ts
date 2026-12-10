import { expect, test } from '@playwright/test';
import {
  formatElapsed,
  trackToolTime,
} from '../../client/src/lib/tool-elapsed';

// ISS-09: timing rules for the elapsed time on tool cards.
const LOADED = 0;
const LATER = 60_000; // well past the resume grace window

test.describe('trackToolTime', () => {
  test('ticks while running, freezes when it stops', () => {
    expect(trackToolTime('a', true, LATER, LOADED)).toBe(0);
    expect(trackToolTime('a', true, LATER + 5_000, LOADED)).toBe(5_000);
    expect(trackToolTime('a', false, LATER + 7_000, LOADED)).toBe(7_000);
    // Frozen: later renders keep the final time.
    expect(trackToolTime('a', false, LATER + 99_000, LOADED)).toBe(7_000);
  });

  test('tool already running at page load (resumed stream): no timer', () => {
    expect(trackToolTime('b', true, LOADED + 1_000, LOADED)).toBeNull();
    // Still unknown later: never starts counting from the reload.
    expect(trackToolTime('b', true, LATER, LOADED)).toBeNull();
    expect(trackToolTime('b', false, LATER + 5_000, LOADED)).toBeNull();
  });

  test('never seen running (history): no timer', () => {
    expect(trackToolTime('c', false, LATER, LOADED)).toBeNull();
  });

  test('finished in under a second: hidden', () => {
    trackToolTime('d', true, LATER, LOADED);
    expect(trackToolTime('d', false, LATER + 400, LOADED)).toBeNull();
  });
});

test('formatElapsed', () => {
  expect(formatElapsed(0)).toBe('0:00');
  expect(formatElapsed(9_999)).toBe('0:09');
  expect(formatElapsed(72_000)).toBe('1:12');
  expect(formatElapsed(3_725_000)).toBe('62:05');
});
