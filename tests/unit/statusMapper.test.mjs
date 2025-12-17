/**
 * Unit tests for statusMapper module
 */

import { test } from 'node:test';
import { strict as assert } from 'assert';
import {
  mapRSSStatusToComponentStatus,
  calculateConfidence,
  isValidStatusTransition
} from '../../src/services/rss/statusMapper.mjs';

test('should detect operational status from resolved keywords', () => {
  const status = mapRSSStatusToComponentStatus(
    'Incident resolved',
    'The issue has been fully restored'
  );
  assert.equal(status, 'operational');
});

test('should detect major_outage from down keywords', () => {
  const status = mapRSSStatusToComponentStatus(
    'Service Down',
    'Complete outage affecting all users'
  );
  assert.equal(status, 'major_outage');
});

test('should detect partial_outage from investigating keywords', () => {
  const status = mapRSSStatusToComponentStatus(
    'Investigating Issue',
    'We are investigating elevated error rates'
  );
  assert.equal(status, 'partial_outage');
});

test('should detect degraded_performance', () => {
  const status = mapRSSStatusToComponentStatus(
    'Performance Issues',
    'Users may experience slow response times'
  );
  assert.equal(status, 'degraded_performance');
});

test('should detect maintenance status', () => {
  const status = mapRSSStatusToComponentStatus(
    'Scheduled Maintenance',
    'Planned maintenance window starting at 2am'
  );
  assert.equal(status, 'under_maintenance');
});

test('should default to operational if no patterns match', () => {
  const status = mapRSSStatusToComponentStatus(
    'System Update',
    'Regular system update completed'
  );
  assert.equal(status, 'operational');
});

test('should prioritize resolved over other keywords', () => {
  // Even if "investigating" appears, "resolved" should win
  const status = mapRSSStatusToComponentStatus(
    'Investigating Issue - Resolved',
    'Issue that we were investigating has been resolved'
  );
  assert.equal(status, 'operational');
});

test('calculateConfidence should return higher confidence for multiple keyword matches', () => {
  const text = 'major outage service unavailable system down';
  const confidence = calculateConfidence(text, 'major_outage');
  assert.ok(confidence >= 85);
});

test('calculateConfidence should return lower confidence for single match', () => {
  const text = 'investigating';
  const confidence = calculateConfidence(text, 'partial_outage');
  assert.ok(confidence >= 30 && confidence < 85);
});

test('isValidStatusTransition should allow operational to any status', () => {
  assert.ok(isValidStatusTransition('operational', 'major_outage'));
  assert.ok(isValidStatusTransition('operational', 'partial_outage'));
});

test('isValidStatusTransition should allow any status to operational', () => {
  assert.ok(isValidStatusTransition('major_outage', 'operational'));
  assert.ok(isValidStatusTransition('partial_outage', 'operational'));
});

test('isValidStatusTransition should allow escalation', () => {
  assert.ok(isValidStatusTransition('partial_outage', 'major_outage'));
});

test('isValidStatusTransition should allow de-escalation', () => {
  assert.ok(isValidStatusTransition('major_outage', 'partial_outage'));
});
