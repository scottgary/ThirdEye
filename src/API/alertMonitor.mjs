import { errorSlackMessages, postToChannel, postToThread } from './slack.mjs';
import * as utils from '../util.mjs';
import { assessAlertSeverity } from './openai.mjs';
import * as db from '../db.mjs';
import dotenv from 'dotenv';

dotenv.config();

// Track last check timestamp to only process new changes
let lastCheckTimestamp = new Date().toISOString();

/**
 * Get all services from database and format them for alert checking
 * This replaces the StatusPage API polling
 */
async function getDatabaseServices() {
  try {
    // Get all services from database
    const allServices = db.getAllServices();

    // Format services to match the structure expected by checkStatuses
    const formattedServices = allServices.map((service) => {
      return {
        id: service.app_id,
        page_id: service.page_id || null,
        group_id: service.group_id,
        updated_at: service.updated_at,
        group: service.is_group === 1,
        name: service.app_name,
        status: service.app_status,
        score: service.score,
        url: service.public_page,
        emoji: service.emoji,
        last_incident: service.last_incident,
        actioned: false
      };
    });

    return formattedServices;
  } catch (error) {
    console.error('[DATABASE] Error fetching services:', error);
    return [];
  }
}
// In-memory cache of previous service states to detect changes
const previousServiceStates = new Map();

// Initialize alert states from database on startup (prevents false alerts)
function initializePreviousStates() {
  console.log('[ALERT MONITOR] Initializing previous states from database...');
  const alertStates = db.getAllAlertStates();

  if (alertStates.length === 0) {
    // First run - initialize from current service statuses
    console.log('[ALERT MONITOR] No alert states found, initializing from current service statuses');
    db.initializeAlertStates();
    const newStates = db.getAllAlertStates();
    for (const state of newStates) {
      previousServiceStates.set(state.service_id, state.last_known_status);
    }
  } else {
    // Load from database
    for (const state of alertStates) {
      previousServiceStates.set(state.service_id, state.last_known_status);
    }
  }

  console.log(`[ALERT MONITOR] Loaded ${previousServiceStates.size} previous service states`);
}

// Initialize on module load
initializePreviousStates();

// NEW Check Status Logic - Monitors database for changes made by RSS Poller
export async function checkStatuses() {
  try {
    console.log('[ALERT MONITOR] Checking database for status changes...');
    // Get all service statuses from database (updated by RSS poller)
    const statusCheckerResults = await getDatabaseServices();

    let activeAlertsCount = 0;

    for (let service of statusCheckerResults) {
      // Get previous state from cache (already initialized from database on startup)
      // If somehow not present (new service added while running), use current status to avoid false alert
      if (!previousServiceStates.has(service.id)) {
        console.log(`[ALERT MONITOR] New service detected: ${service.name} (${service.id}), setting initial state to current status`);
        previousServiceStates.set(service.id, service.status);
        db.setAlertState(service.id, service.status);
        continue; // Skip alerting on first detection
      }

      const previousStatus = previousServiceStates.get(service.id);
      const currentStatus = service.status;

      // Handle active alerts (non-group services with non-operational status)
      if (!service.group) {
        if (currentStatus !== 'operational') {
          activeAlertsCount++;

          // Check if status has changed from previous state
          if (currentStatus !== previousStatus) {
            console.log(`[THREADING] Status Change Detected for ${service.name} (${service.id})`);
            console.log(`[THREADING] Current: ${currentStatus}, Previous: ${previousStatus}`);

            const isNewAlert = previousStatus === 'operational';

            if (isNewAlert) {
              console.log(`[THREADING] New Alert Condition for ${service.name}`);

              // Use OpenAI to assess severity
              const assessment = await assessAlertSeverity(service);

              // Determine which channel to send to based on OpenAI assessment
              let channelID = assessment.shouldNotify
                ? (process.env.SLACK_ALL_EMPLOYEE_CHANNEL || process.env.SLACK_ALERTS_CHANNEL)
                : process.env.SLACK_ALERTS_CHANNEL;

              // Track if we're notifying all employees so we can follow up on recovery
              db.setServiceNotifiedAllEmployees(service.id, assessment.shouldNotify);

              // Mark as actioned
              db.setServiceActioned(service.id, true);

              // Use the incident timestamp from the DB (set by RSS poller) if available, otherwise now
              let incidentTime = service.last_incident ? new Date(service.last_incident) : new Date();
              let serviceEpoch = parseInt(incidentTime.getTime() / 1000);

              // Create message with OpenAI enhancement
              let message = `${assessment.shouldNotify ? '🚨 *CRITICAL ALERT* 🚨\n\n' : ''}New ThirdEye Alert:\n\n${assessment.message}\n\n• ${service.emoji} *<${service.url}|${service.name}>* - *${service.status}* - _Last Incident:_ *<!date^${serviceEpoch}^{date} at {time}|${incidentTime.toISOString()}>*`;

              console.log(`[THREADING] Posting new alert to channel ${channelID}`);
              const messageResponse = await postToChannel(channelID, message);

              // Store message timestamp for threading future updates
              if (messageResponse && messageResponse.ts) {
                db.setServiceOutageMessage(service.id, messageResponse.ts, messageResponse.ts);
                console.log(`[THREADING] ✓ Stored outage message timestamp for ${service.name}: ${messageResponse.ts}`);
              } else {
                console.error(`[THREADING] ✗ Failed to get message timestamp for ${service.name}. Response:`, messageResponse);
              }

              console.log(`[THREADING] Alert sent to ${assessment.shouldNotify ? 'all-employee' : 'alerts'} channel`);
            } else {
              // Status changed, but was already not operational (e.g. partial_outage -> major_outage)
              console.log(`[THREADING] Escalation/Change for ${service.name}: ${previousStatus} -> ${currentStatus}`);

              // Get the original outage message for threading
              const outageMessage = db.getServiceOutageMessage(service.id);
              console.log(`[THREADING] Looking for existing thread for ${service.name} (${service.id}):`, outageMessage);

              if (outageMessage && outageMessage.messageTs) {
                // Thread the escalation under the original alert
                const wasNotifiedToAllEmployees = db.getServiceNotifiedAllEmployees(service.id);
                let channelID = wasNotifiedToAllEmployees
                  ? (process.env.SLACK_ALL_EMPLOYEE_CHANNEL || process.env.SLACK_ALERTS_CHANNEL)
                  : process.env.SLACK_ALERTS_CHANNEL;

                let incidentTime = service.last_incident ? new Date(service.last_incident) : new Date();
                let serviceEpoch = parseInt(incidentTime.getTime() / 1000);

                const prefix = wasNotifiedToAllEmployees ? '⚠️ *CRITICAL UPDATE* ⚠️\n\n' : '';
                let escalationMessage = `${prefix}🔄 *Status Escalation*\n\nService status has changed\n\n• ${service.emoji} *<${service.url}|${service.name}>* - *${previousStatus}* → *${currentStatus}* - _Updated:_ *<!date^${serviceEpoch}^{date} at {time}|${incidentTime.toISOString()}>*`;

                // Post as thread reply (no broadcast for escalations)
                console.log(`[THREADING] Posting escalation to thread ${outageMessage.messageTs}`);
                await postToThread(channelID, escalationMessage, outageMessage.messageTs, false);
                console.log(`[THREADING] ✓ Escalation posted to thread for ${service.name}`);
              } else {
                console.log(`[THREADING] ✗ No outage message found for ${service.name}, skipping threaded escalation`);
              }
            }
          }
        } else {
          // Service is CURRENTLY operational
          // Check if it WAS NOT operational previously
          if (previousStatus !== 'operational') {
            console.log(`[THREADING] Service Recovered: ${service.name} (${previousStatus} -> operational)`);

            // Check if we already posted a recovery for this service recently (prevent duplicates)
            const outageMessage = db.getServiceOutageMessage(service.id);
            console.log(`[THREADING] Checking for existing thread for recovery of ${service.name} (${service.id}):`, outageMessage);

            // If there's no outage message, maybe we missed the original alert, but we update status anyway
            if (outageMessage && outageMessage.messageTs) {
              // Check if this outage was sent to all employees
              const wasNotifiedToAllEmployees = db.getServiceNotifiedAllEmployees(service.id);

              // Send recovery to same channel as original alert
              let channelID = wasNotifiedToAllEmployees
                ? (process.env.SLACK_ALL_EMPLOYEE_CHANNEL || process.env.SLACK_ALERTS_CHANNEL)
                : process.env.SLACK_ALERTS_CHANNEL;

              let serviceDate = new Date();
              let serviceEpoch = parseInt(serviceDate.getTime() / 1000);

              // Get emoji for operational status
              const emoji = utils.statusEmojiMaker('operational');

              // Add special prefix for all-employee recoveries
              const prefix = wasNotifiedToAllEmployees ? '🎉 *ALL CLEAR* 🎉\n\n' : '';
              let message = `${prefix}✅ *Service Recovered*\n\nService has recovered from an outage\n\n• ${emoji} *<${service.url}|${service.name}>* - *${currentStatus}* - _Last Incident:_ *<!date^${serviceEpoch}^{date} at {time}|${serviceDate.toISOString()}>*`;

              // Post recovery as thread reply WITH broadcast to channel
              console.log(`[THREADING] Posting recovery to thread ${outageMessage.messageTs} with broadcast`);
              await postToThread(channelID, message, outageMessage.messageTs, true);
              console.log(`[THREADING] ✓ Recovery posted to thread with broadcast for ${service.name}`);

              // Clear the outage message info since service recovered
              db.clearServiceOutageMessage(service.id);
              console.log(`[THREADING] Cleared outage message timestamp for ${service.name}`);

              // Reset the all-employee flag since the outage is resolved
              db.setServiceNotifiedAllEmployees(service.id, false);
            }
          }
        }
      }

      // Update cache AND persist to database
      previousServiceStates.set(service.id, currentStatus);
      db.setAlertState(service.id, currentStatus);
    }

    console.log(`[ALERT MONITOR] Check completed. Monitored ${statusCheckerResults.length} services, ${activeAlertsCount} active alerts`);
  } catch (error) {
    console.error(`ERROR in checkStatuses: ${error}`);
  }
}

// setInterval for live checking function
// Reduced frequency to avoid rate limiting
setInterval(checkStatuses, 30000);
