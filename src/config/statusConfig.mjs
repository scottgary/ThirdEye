/**
 * Single source of truth for service status configuration
 * Eliminates duplication across util.mjs, actions.mjs, and db.mjs
 */

export const STATUS_CONFIG = {
  operational: {
    label: 'Operational',
    emoji: '✅',
    slackEmoji: ':large_green_circle:',
    score: 0,
    color: 'green',
    gif: 'https://media.giphy.com/media/111ebonMs90YLu/giphy.gif'
  },
  degraded_performance: {
    label: 'Degraded Performance',
    emoji: '🟡',
    slackEmoji: ':large_yellow_circle:',
    score: 1,
    color: 'yellow',
    gif: 'https://media.giphy.com/media/xUPGcz2H1TXdCz4suY/giphy.gif'
  },
  partial_outage: {
    label: 'Partial Outage',
    emoji: '🟠',
    slackEmoji: ':large_orange_circle:',
    score: 2,
    color: 'orange',
    gif: 'https://media.giphy.com/media/55itGuoAJiZEEen9gg/giphy.gif'
  },
  major_outage: {
    label: 'Major Outage',
    emoji: '🔴',
    slackEmoji: ':red_circle:',
    score: 4,
    color: 'red',
    gif: 'https://media.giphy.com/media/1FMaabePDEfgk/giphy.gif'
  },
  under_maintenance: {
    label: 'Under Maintenance',
    emoji: '🔵',
    slackEmoji: ':large_blue_circle:',
    score: 1,
    color: 'blue',
    gif: 'https://media.giphy.com/media/v1.Y2lkPWVjZjA1ZTQ3NjB4dG9uMjd1bGNvY3NqZ3BhMGdhMGtqMW82dzBtMWxla2ltYmNmbiZlcD12MV9naWZzX3NlYXJjaCZjdD1n/xT5LMIkQEeslnVLLAk/giphy.gif'
  }
};

// Valid status keys
export const VALID_STATUSES = Object.keys(STATUS_CONFIG);

// Helper functions to eliminate switch statements
export const getStatusEmoji = (status) => {
  return STATUS_CONFIG[status]?.emoji || '❓';
};

export const getStatusSlackEmoji = (status) => {
  return STATUS_CONFIG[status]?.slackEmoji || ':grey_question:';
};

export const getStatusScore = (status) => {
  return STATUS_CONFIG[status]?.score ?? 0;
};

export const getStatusColor = (status) => {
  return STATUS_CONFIG[status]?.color || 'gray';
};

export const getStatusLabel = (status) => {
  return STATUS_CONFIG[status]?.label || 'Unknown';
};

export const getStatusGif = (status) => {
  return STATUS_CONFIG[status]?.gif || 'https://media.giphy.com/media/l2JJKs3I69qfaQleE/giphy.gif';
};

// Validate status string
export const isValidStatus = (status) => {
  return VALID_STATUSES.includes(status);
};

// Get all statuses sorted by severity (worst to best)
export const getStatusesBySeverity = () => {
  return VALID_STATUSES.sort((a, b) => {
    return getStatusScore(b) - getStatusScore(a);
  });
};
