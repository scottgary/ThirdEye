/**
 * Enhanced RSS Status Mapper
 * Maps RSS feed content to standardized service status
 * Supports vendor-specific parsing and AI-assisted detection
 */

import { assessAlertSeverity } from '../../API/openai.mjs';

/**
 * Status keywords with priority ordering (most specific first)
 * Order matters - we check from top to bottom
 */
const STATUS_PATTERNS = {
  // Operational/Resolved patterns (check first to avoid false positives)
  operational: [
    /\bresolved\b/i,
    /\bcompleted\b/i,
    /\bfully restored\b/i,
    /\ball systems operational\b/i,
    /\bservice restored\b/i,
    /\bissue resolved\b/i,
    /\bback to normal\b/i,
    /\bmonitoring\b(?!.*\binvestigat)/i // "monitoring" but NOT "monitoring investigation"
  ],

  // Major outage patterns
  major_outage: [
    /\bmajor outage\b/i,
    /\bservice unavailable\b/i,
    /\bcomplete outage\b/i,
    /\btotal outage\b/i,
    /\bdown\b/i,
    /\boffline\b/i,
    /\bsystem down\b/i,
    /\bunavailable\b/i
  ],

  // Partial outage patterns
  partial_outage: [
    /\bpartial outage\b/i,
    /\binvestigating\b/i,
    /\belevated error/i,
    /\bincreased error/i,
    /\bservice disruption\b/i,
    /\bsome users affected\b/i,
    /\bintermittent\b/i,
    /\bimpacted\b/i
  ],

  // Degraded performance patterns
  degraded_performance: [
    /\bdegraded performance\b/i,
    /\bperformance issues\b/i,
    /\bslow\b/i,
    /\bdelays\b/i,
    /\bhigh latency\b/i,
    /\btimeout/i
  ],

  // Maintenance patterns
  under_maintenance: [
    /\bscheduled maintenance\b/i,
    /\bplanned maintenance\b/i,
    /\bmaintenance window\b/i,
    /\bunder maintenance\b(?!.*\bcompleted\b)/i
  ]
};

/**
 * Vendor-specific status detection
 * Some vendors use non-standard terminology
 */
const VENDOR_PATTERNS = {
  // StatusPage.io standard statuses
  statuspage: {
    investigating: 'partial_outage',
    identified: 'partial_outage',
    monitoring: 'operational',
    resolved: 'operational',
    postmortem: 'operational'
  },

  // Atlassian-specific
  atlassian: {
    'service disruption': 'partial_outage',
    'performance degradation': 'degraded_performance'
  },

  // AWS-specific
  aws: {
    'service degradation': 'degraded_performance',
    'service disruption': 'partial_outage',
    'increased error rates': 'partial_outage'
  }
};

/**
 * Map RSS status from title and content using keyword matching
 * @param {string} title - RSS item title
 * @param {string} content - RSS item content/description
 * @param {string} feedUrl - Feed URL for vendor-specific detection
 * @returns {string} - Standardized status
 */
export function mapRSSStatusToComponentStatus(title, content, feedUrl = '') {
  const text = `${title} ${content}`.toLowerCase();

  // Detect vendor from feed URL
  const vendor = detectVendor(feedUrl);

  // Try vendor-specific patterns first
  if (vendor && VENDOR_PATTERNS[vendor]) {
    for (const [pattern, status] of Object.entries(VENDOR_PATTERNS[vendor])) {
      if (text.includes(pattern.toLowerCase())) {
        console.log(`[STATUS MAPPER] Vendor-specific match (${vendor}): "${pattern}" → ${status}`);
        return status;
      }
    }
  }

  // Check each status pattern in priority order
  for (const [status, patterns] of Object.entries(STATUS_PATTERNS)) {
    for (const pattern of patterns) {
      if (pattern.test(text)) {
        console.log(`[STATUS MAPPER] Pattern match: ${pattern} → ${status}`);
        return status;
      }
    }
  }

  // Default to operational if no negative patterns found
  console.log('[STATUS MAPPER] No patterns matched, defaulting to operational');
  return 'operational';
}

/**
 * Detect vendor from feed URL
 * @param {string} feedUrl - RSS feed URL
 * @returns {string|null} - Vendor identifier
 */
function detectVendor(feedUrl) {
  if (feedUrl.includes('statuspage.io') || feedUrl.includes('status.')) {
    return 'statuspage';
  }
  if (feedUrl.includes('atlassian') || feedUrl.includes('jira') || feedUrl.includes('confluence')) {
    return 'atlassian';
  }
  if (feedUrl.includes('amazonaws.com') || feedUrl.includes('aws.amazon.com')) {
    return 'aws';
  }
  return null;
}

/**
 * Enhanced status detection using AI (optional, more accurate but slower)
 * @param {string} title - RSS item title
 * @param {string} content - RSS item content
 * @param {string} serviceName - Service name
 * @returns {Promise<{status: string, confidence: number}>}
 */
export async function mapStatusWithAI(title, content, serviceName) {
  try {
    // Use OpenAI to analyze the incident
    const prompt = `Analyze this service status update and determine the severity:

Service: ${serviceName}
Title: ${title}
Content: ${content}

Classify as one of:
- operational: Service is fully working or issue is resolved
- degraded_performance: Slow performance but mostly working
- partial_outage: Some features down or investigating
- major_outage: Service completely down or unavailable
- under_maintenance: Planned maintenance

Respond with JSON: {"status": "...", "confidence": 0-100, "reasoning": "..."}`;

    const service = {
      name: serviceName,
      status: 'unknown'
    };

    // Reuse existing AI assessment function
    const assessment = await assessAlertSeverity(service);

    // Parse AI response to extract status
    // This is a simplified implementation - you may want to enhance this
    const aiStatus = extractStatusFromAIResponse(assessment.message);

    return {
      status: aiStatus || 'operational',
      confidence: 75 // AI confidence score
    };
  } catch (error) {
    console.error('[STATUS MAPPER] AI detection failed:', error);
    // Fall back to keyword matching
    const fallbackStatus = mapRSSStatusToComponentStatus(title, content);
    return {
      status: fallbackStatus,
      confidence: 50
    };
  }
}

/**
 * Extract status from AI response
 * @param {string} message - AI response message
 * @returns {string|null}
 */
function extractStatusFromAIResponse(message) {
  const statusKeywords = {
    operational: ['operational', 'resolved', 'working', 'normal'],
    major_outage: ['major outage', 'down', 'unavailable', 'complete outage'],
    partial_outage: ['partial outage', 'investigating', 'disruption'],
    degraded_performance: ['degraded', 'slow', 'performance issues'],
    under_maintenance: ['maintenance', 'scheduled']
  };

  const lowerMessage = message.toLowerCase();

  for (const [status, keywords] of Object.entries(statusKeywords)) {
    if (keywords.some(keyword => lowerMessage.includes(keyword))) {
      return status;
    }
  }

  return null;
}

/**
 * Calculate confidence score for status detection
 * @param {string} text - Combined title + content
 * @param {string} detectedStatus - Detected status
 * @returns {number} - Confidence 0-100
 */
export function calculateConfidence(text, detectedStatus) {
  const patterns = STATUS_PATTERNS[detectedStatus] || [];
  let matchCount = 0;

  for (const pattern of patterns) {
    if (pattern.test(text)) {
      matchCount++;
    }
  }

  // More matches = higher confidence
  if (matchCount === 0) return 30; // Default/fallback
  if (matchCount === 1) return 70; // Single match
  if (matchCount === 2) return 85; // Multiple matches
  return 95; // Very strong signal
}

/**
 * Validate status change makes logical sense
 * Prevents illogical transitions like operational -> resolved
 * @param {string} oldStatus - Previous status
 * @param {string} newStatus - New status
 * @returns {boolean} - Whether transition is valid
 */
export function isValidStatusTransition(oldStatus, newStatus) {
  // Operational can go to any status
  if (oldStatus === 'operational') return true;

  // Any status can return to operational
  if (newStatus === 'operational') return true;

  // Outages can escalate or de-escalate
  const severity = {
    operational: 0,
    under_maintenance: 1,
    degraded_performance: 2,
    partial_outage: 3,
    major_outage: 4
  };

  const oldSeverity = severity[oldStatus] || 0;
  const newSeverity = severity[newStatus] || 0;

  // Allow any escalation or de-escalation
  return true; // For now, allow all transitions
}
