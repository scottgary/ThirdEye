/**
 * ============================================================================
 * RSS POLLER - DATABASE-DRIVEN RSS FEED POLLING
 * ============================================================================
 *
 * PURPOSE:
 * Centralized RSS feed polling that reads configuration from the database
 * and uses regex patterns to match RSS feed items to specific child components.
 *
 * WORKFLOW:
 * 1. Query database for unique RSS feed URLs
 * 2. For each RSS feed:
 *    a. Fetch and parse the feed
 *    b. For each recent item, determine status from content
 *    c. Match item to specific child components using regex patterns
 *    d. Update database directly for matched components
 *    e. Parent group status is derived from worst child status
 *
 * ============================================================================
 */

import Parser from 'rss-parser';
import NodeCache from 'node-cache';
import fetch from 'node-fetch';
import * as db from '../db.mjs';
import { mapRSSStatusToComponentStatus as enhancedStatusMapper, calculateConfidence } from '../services/rss/statusMapper.mjs';
import dotenv from 'dotenv';

dotenv.config();

const parser = new Parser();
const seenCache = new NodeCache({ stdTTL: 60 * 60 });

/**
 * Check if an RSS item is recent enough to process
 * @param {Object} item - RSS feed item with pubDate or isoDate
 * @param {number} maxAgeDays - Maximum age in days
 * @returns {boolean} - True if item is within maxAgeDays
 */
function isRecentItem(item, maxAgeDays) {
  const publishedDate = item.isoDate || item.pubDate;
  if (!publishedDate) {
    console.log('[RSS Poller] Item has no date, skipping for safety');
    return false;
  }

  const itemDate = new Date(publishedDate);
  const now = new Date();
  const ageInDays = (now - itemDate) / (1000 * 60 * 60 * 24);

  if (ageInDays > maxAgeDays) {
    console.log(`[RSS Poller] Skipping old item (published ${ageInDays.toFixed(1)} days ago): ${item.title}`);
    return false;
  }

  return true;
}

/**
 * Check if we've already processed this RSS item
 * @param {string} feedUrl - RSS feed URL (used as third_party_id)
 * @param {string} guid - Item GUID
 * @returns {boolean} - True if already seen
 */
export function alreadySeen(feedUrl, guid) {
  if (!guid) return false;
  const cacheKey = `${feedUrl}:${guid}`;
  if (seenCache.get(cacheKey)) return true;

  // Check database
  return db.isItemSeen(feedUrl, guid);
}

/**
 * Mark an RSS item as seen
 * @param {string} feedUrl - RSS feed URL
 * @param {string} guid - Item GUID
 * @param {string} link - Item link
 */
export function markSeen(feedUrl, guid, link) {
  if (!guid) return;
  const cacheKey = `${feedUrl}:${guid}`;
  seenCache.set(cacheKey, true);
  // Store in database
  db.markItemSeen(feedUrl, guid, link);
}

/**
 * Map RSS feed status keywords to component statuses
 * Now uses enhanced status mapper with vendor-specific parsing
 * @param {string} title - RSS item title
 * @param {string} content - RSS item content
 * @param {string} feedUrl - RSS feed URL for vendor detection
 * @returns {string} - Status (operational, degraded_performance, partial_outage, major_outage, under_maintenance)
 */
function mapRSSStatusToComponentStatus(title, content, feedUrl = '') {
  // Use enhanced status mapper with confidence scoring
  const status = enhancedStatusMapper(title, content, feedUrl);
  const text = `${title} ${content}`;
  const confidence = calculateConfidence(text, status);

  console.log(`[RSS POLLER] Status detection: ${status} (confidence: ${confidence}%)`);

  return status;
}

/**
 * Match RSS item to specific child components using regex patterns
 * @param {Object} item - RSS feed item
 * @param {Array} childComponents - Array of child components with regex patterns
 * @returns {Array} - Array of matched component IDs
 */
function matchComponentsByRegex(item, childComponents) {
  const itemText = `${item.title || ''} ${item.contentSnippet || item.content || ''}`.toLowerCase();
  const matchedComponents = [];

  for (const component of childComponents) {
    if (!component.component_regex) {
      // No regex pattern - try fuzzy matching on component name
      const componentName = component.app_name.toLowerCase();
      // Remove parent prefix (e.g., "Okta " from "Okta System Status")
      const parts = componentName.split(' ');
      const searchTerms = parts.slice(1).join(' ') || componentName;

      if (itemText.includes(searchTerms)) {
        matchedComponents.push(component.app_id);
        console.log(`[RSS Poller] Matched by name: ${component.app_name}`);
      }
    } else {
      // Use regex pattern (case-insensitive)
      try {
        const regex = new RegExp(component.component_regex, 'i');
        if (regex.test(itemText)) {
          matchedComponents.push(component.app_id);
          console.log(`[RSS Poller] Matched by regex '${component.component_regex}': ${component.app_name}`);
        }
      } catch (error) {
        console.error(`[RSS Poller] Invalid regex pattern for ${component.app_name}: ${component.component_regex}`, error);
      }
    }
  }

  // If no specific components matched, this might be a general service-wide issue
  // Match all child components
  if (matchedComponents.length === 0 && childComponents.length > 0) {
    console.log('[RSS Poller] No specific component matched, applying to all child components');
    return childComponents.map(c => c.app_id);
  }

  return matchedComponents;
}

/**
 * Update parent group status based on worst child status
 * @param {string} groupId - Parent group ID
 */
function updateParentGroupStatus(groupId) {
  const children = db.getChildComponentsForGroup(groupId);

  if (children.length === 0) return;

  // Find worst status among children
  const statusPriority = {
    'major_outage': 4,
    'partial_outage': 3,
    'degraded_performance': 2,
    'under_maintenance': 1,
    'operational': 0
  };

  let worstStatus = 'operational';
  let worstPriority = 0;

  for (const child of children) {
    const priority = statusPriority[child.app_status] || 0;
    if (priority > worstPriority) {
      worstPriority = priority;
      worstStatus = child.app_status;
    }
  }

  // Update parent group
  db.updateServiceStatusDirect(groupId, worstStatus);
  console.log(`[RSS Poller] Updated parent group ${groupId} to status: ${worstStatus}`);
}

/**
 * Poll a single RSS feed or JSON status API and update matched components
 * @param {string} feedUrl - RSS feed URL or JSON API URL
 * @param {number} pollingInterval - Polling interval in ms
 * @param {number} maxItemAgeDays - Maximum item age in days
 */
export async function pollRSSFeed(feedUrl, pollingInterval, maxItemAgeDays) {
  try {
    console.log(`[RSS Poller] Polling feed: ${feedUrl}`);

    // Get all services that use this RSS feed
    const services = db.getServicesForRSSFeed(feedUrl);

    if (services.length === 0) {
      console.log(`[RSS Poller] No services found for feed: ${feedUrl}`);
      return;
    }

    // Separate parent groups and child components
    const parentGroups = services.filter(s => s.is_group === 1);
    const childComponents = services.filter(s => s.is_group === 0);

    console.log(`[RSS Poller] Found ${parentGroups.length} parent groups and ${childComponents.length} child components`);

    // Detect feed type (RSS vs JSON)
    const isJsonFeed = feedUrl.includes('.json') || feedUrl.includes('/api/v2/status');

    if (isJsonFeed) {
      // Handle JSON status API (e.g., Cloudflare)
      await handleJsonStatusAPI(feedUrl, childComponents, parentGroups);
    } else {
      // Handle RSS feed
      await handleRSSFeed(feedUrl, childComponents, parentGroups, maxItemAgeDays);
    }

    console.log(`[RSS Poller] Completed polling for: ${feedUrl}`);

  } catch (error) {
    console.error(`[RSS Poller] Error polling feed ${feedUrl}:`, error);
  }
}

/**
 * Handle JSON status API (like Cloudflare)
 * @param {string} apiUrl - JSON API URL
 * @param {Array} childComponents - Child components
 * @param {Array} parentGroups - Parent groups
 */
async function handleJsonStatusAPI(apiUrl, childComponents, parentGroups) {
  try {
    // For Cloudflare, use the components endpoint to get per-component status
    let componentsUrl = apiUrl;
    if (apiUrl.includes('status.json')) {
      componentsUrl = apiUrl.replace('status.json', 'components.json');
    }

    // Fetch JSON components
    const response = await fetch(componentsUrl);
    const data = await response.json();

    console.log(`[RSS Poller] Fetched JSON components from ${componentsUrl}`);

    if (!data.components || !Array.isArray(data.components)) {
      console.error('[RSS Poller] No components array found in JSON response');
      return;
    }

    console.log(`[RSS Poller] Found ${data.components.length} components in JSON`);

    // Map each child component to its JSON component by regex matching
    const timestamp = new Date().toISOString();

    for (const component of childComponents) {
      // Try to match this component to a JSON component using regex
      let matchedJsonComponent = null;

      if (component.component_regex) {
        const regex = new RegExp(component.component_regex, 'i');
        matchedJsonComponent = data.components.find(c =>
          regex.test(c.name.toLowerCase())
        );
      }

      // Fallback to name matching if no regex or no match
      if (!matchedJsonComponent) {
        const componentName = component.app_name.toLowerCase();
        // Remove parent prefix (e.g., "Cloudflare " from "Cloudflare API")
        const parts = componentName.split(' ');
        const searchTerm = parts.slice(1).join(' ') || componentName;

        matchedJsonComponent = data.components.find(c =>
          c.name.toLowerCase().includes(searchTerm)
        );
      }

      if (matchedJsonComponent) {
        // Map JSON status to our component status
        const jsonStatus = matchedJsonComponent.status.toLowerCase();
        let detectedStatus = 'operational';

        if (jsonStatus === 'operational') {
          detectedStatus = 'operational';
        } else if (jsonStatus === 'degraded_performance') {
          detectedStatus = 'degraded_performance';
        } else if (jsonStatus === 'partial_outage') {
          detectedStatus = 'partial_outage';
        } else if (jsonStatus === 'major_outage') {
          detectedStatus = 'major_outage';
        } else if (jsonStatus === 'under_maintenance') {
          detectedStatus = 'under_maintenance';
        }

        if (component.manual_override === 1) {
          console.log(`[RSS Poller] Skipping update for ${component.app_name} due to manual override`);
          continue;
        }

        // Only update if status changed
        if (component.app_status !== detectedStatus) {
          console.log(`[RSS Poller] Updating ${component.app_name}: ${component.app_status} → ${detectedStatus} (matched: ${matchedJsonComponent.name})`);
          db.updateServiceStatusDirect(component.app_id, detectedStatus, timestamp);
        } else {
          console.log(`[RSS Poller] Status unchanged for ${component.app_name}: ${detectedStatus} (matched: ${matchedJsonComponent.name})`);
        }
      } else {
        console.log(`[RSS Poller] No JSON component match found for ${component.app_name}`);
      }
    }

    // Update parent group statuses
    const affectedGroups = new Set();
    for (const component of childComponents) {
      if (component.group_id) {
        affectedGroups.add(component.group_id);
      }
    }

    for (const groupId of affectedGroups) {
      updateParentGroupStatus(groupId);
    }

  } catch (error) {
    console.error(`[RSS Poller] Error handling JSON API ${apiUrl}:`, error);
  }
}

/**
 * Handle RSS feed
 * @param {string} feedUrl - RSS feed URL
 * @param {Array} childComponents - Child components
 * @param {Array} parentGroups - Parent groups
 * @param {number} maxItemAgeDays - Maximum item age in days
 */
async function handleRSSFeed(feedUrl, childComponents, parentGroups, maxItemAgeDays) {
  try {
    // Fetch and parse RSS feed
    const feed = await parser.parseURL(feedUrl);
    console.log(`[RSS Poller] Found ${feed.items.length} items in feed`);

    // Process items in chronological order (OLDEST FIRST)
    // This ensures that the state reflects the MOST RECENT item in the feed
    const items = [...feed.items].reverse();

    for (const item of items) {
      // Check if item is recent enough
      if (!isRecentItem(item, maxItemAgeDays)) {
        continue;
      }

      const guid = item.guid || item.id || item.link;

      // Check if we've already processed this item
      if (alreadySeen(feedUrl, guid)) {
        continue;
      }

      console.log(`[RSS Poller] Processing item: ${item.title}`);
      console.log(`[RSS Poller] Published: ${item.pubDate || item.isoDate}`);

      // Determine status from item content (pass feedUrl for vendor-specific detection)
      const detectedStatus = mapRSSStatusToComponentStatus(
        item.title || '',
        item.contentSnippet || item.content || '',
        feedUrl
      );

      console.log(`[RSS Poller] Detected status: ${detectedStatus}`);

      // Skip future-dated items (scheduled maintenance or announcements)
      const futureCheckDate = new Date(item.isoDate || item.pubDate);
      const now = new Date();

      if (futureCheckDate > now) {
        console.log(`[RSS Poller] Skipping future-dated item (scheduled for ${futureCheckDate.toISOString()}): ${item.title}`);
        markSeen(feedUrl, guid, item.link || null);
        continue;
      }

      // Match item to specific child components
      const matchedComponentIds = matchComponentsByRegex(item, childComponents);

      if (matchedComponentIds.length === 0) {
        console.log(`[RSS Poller] No components matched for item: ${item.title}`);
        markSeen(feedUrl, guid, item.link || null);
        continue;
      }

      // Update matched components
      const timestamp = item.isoDate || item.pubDate || new Date().toISOString();
      const itemDate = new Date(timestamp);

      for (const componentId of matchedComponentIds) {
        const component = childComponents.find(c => c.app_id === componentId);

        if (!component) continue;

        if (component.manual_override === 1) {
          console.log(`[RSS Poller] Skipping update for ${component.app_name} due to manual override`);
          continue; // Skip this component
        }

        // Check if this RSS item is newer than the last recorded incident
        // This prevents old RSS items from overwriting current status
        if (component.last_incident) {
          const lastIncidentDate = new Date(component.last_incident);
          if (itemDate <= lastIncidentDate) {
            console.log(`[RSS Poller] Skipping older item for ${component.app_name} (item: ${itemDate.toISOString()}, last incident: ${lastIncidentDate.toISOString()})`);
            continue;
          }
        }

        // Only update if status actually changed
        if (component.app_status !== detectedStatus) {
          console.log(`[RSS Poller] Updating ${component.app_name}: ${component.app_status} → ${detectedStatus} (item date: ${itemDate.toISOString()})`);
          db.updateServiceStatusDirect(component.app_id, detectedStatus, timestamp);
        } else {
          console.log(`[RSS Poller] Status unchanged for ${component.app_name}: ${detectedStatus}`);
        }
      }

      // Update parent group statuses
      const affectedGroups = new Set();
      for (const componentId of matchedComponentIds) {
        const component = childComponents.find(c => c.app_id === componentId);
        if (component && component.group_id) {
          affectedGroups.add(component.group_id);
        }
      }

      for (const groupId of affectedGroups) {
        updateParentGroupStatus(groupId);
      }

      // Mark item as seen
      markSeen(feedUrl, guid, item.link || null);
    }
  } catch (error) {
    console.error(`[RSS Poller] Error handling RSS feed ${feedUrl}:`, error);
  }
}

/**
 * Initialize RSS polling for all configured feeds
 */
export function initializeRSSPolling() {
  console.log('[RSS Poller] Initializing RSS polling...');

  // Get all unique RSS feeds from database
  const rssFeeds = db.getUniqueRSSFeeds();

  console.log(`[RSS Poller] Found ${rssFeeds.length} unique RSS feeds to poll`);

  // Set up polling for each feed
  for (const feed of rssFeeds) {
    if (!feed.rss_feed_url) continue;

    const interval = feed.polling_interval || 300000; // Default 5 minutes
    const maxAge = feed.max_item_age_days || 7; // Default 7 days

    console.log(`[RSS Poller] Setting up polling for ${feed.rss_feed_url} (interval: ${interval}ms)`);

    // Poll immediately on startup
    pollRSSFeed(feed.rss_feed_url, interval, maxAge);

    // Schedule recurring polls
    setInterval(() => {
      pollRSSFeed(feed.rss_feed_url, interval, maxAge);
    }, interval);
  }

  console.log('[RSS Poller] RSS polling initialized');
}

// Auto-initialize when module is imported
// This will be called from index.mjs
console.log('[RSS Poller] Module loaded');
