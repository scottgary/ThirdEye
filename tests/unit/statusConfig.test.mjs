/**
 * Unit tests for statusConfig module
 */

import { test } from 'node:test';
import { strict as assert } from 'assert';
import {
  STATUS_CONFIG,
  getStatusEmoji,
  getStatusScore,
  isValidStatus,
  getStatusesBySeverity
} from '../../src/config/statusConfig.mjs';

test('STATUS_CONFIG should have all required status keys', () => {
  const requiredStatuses = [
    'operational',
    'degraded_performance',
    'partial_outage',
    'major_outage',
    'under_maintenance'
  ];

  requiredStatuses.forEach(status => {
    assert.ok(STATUS_CONFIG[status], `Missing status: ${status}`);
  });
});

test('STATUS_CONFIG should have all required properties for each status', () => {
  const requiredProps = ['label', 'emoji', 'slackEmoji', 'score', 'color', 'gif'];

  Object.keys(STATUS_CONFIG).forEach(status => {
    requiredProps.forEach(prop => {
      assert.ok(
        STATUS_CONFIG[status][prop] !== undefined,
        `Missing property ${prop} for status ${status}`
      );
    });
  });
});

test('getStatusEmoji should return correct emoji for operational', () => {
  assert.equal(getStatusEmoji('operational'), '✅');
});

test('getStatusEmoji should return correct emoji for major_outage', () => {
  assert.equal(getStatusEmoji('major_outage'), '🔴');
});

test('getStatusEmoji should return fallback emoji for unknown status', () => {
  assert.equal(getStatusEmoji('invalid_status'), '❓');
});

test('getStatusScore should return 0 for operational', () => {
  assert.equal(getStatusScore('operational'), 0);
});

test('getStatusScore should return 4 for major_outage', () => {
  assert.equal(getStatusScore('major_outage'), 4);
});

test('getStatusScore should return scores in ascending severity order', () => {
  assert.ok(getStatusScore('operational') < getStatusScore('degraded_performance'));
  assert.ok(getStatusScore('degraded_performance') < getStatusScore('partial_outage'));
  assert.ok(getStatusScore('partial_outage') < getStatusScore('major_outage'));
});

test('isValidStatus should return true for valid statuses', () => {
  assert.ok(isValidStatus('operational'));
  assert.ok(isValidStatus('major_outage'));
});

test('isValidStatus should return false for invalid statuses', () => {
  assert.ok(!isValidStatus('invalid'));
  assert.ok(!isValidStatus(''));
  assert.ok(!isValidStatus(null));
});

test('getStatusesBySeverity should return statuses sorted by severity (worst first)', () => {
  const sorted = getStatusesBySeverity();
  assert.equal(sorted[0], 'major_outage');
  assert.equal(sorted[sorted.length - 1], 'operational');
});
