import * as db from './db.mjs';
import { initializeRSSPolling, pollRSSFeed } from './API/rssPoller.mjs';
import dotenv from 'dotenv';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config();

/**
 * Handle /add-service slash command
 * Opens a modal for users to input service details
 */
export async function handleAddServiceCommand({ command, ack, client }) {
  try {
    // Acknowledge the command request
    await ack();

    // Open modal with form inputs
    await client.views.open({
      trigger_id: command.trigger_id,
      view: {
        type: 'modal',
        callback_id: 'add_service_modal',
        title: {
          type: 'plain_text',
          text: 'Add RSS Service'
        },
        submit: {
          type: 'plain_text',
          text: 'Add Service'
        },
        close: {
          type: 'plain_text',
          text: 'Cancel'
        },
        blocks: [
          {
            type: 'input',
            block_id: 'group_name_block',
            element: {
              type: 'plain_text_input',
              action_id: 'group_name_input',
              placeholder: {
                type: 'plain_text',
                text: 'e.g., GitHub'
              }
            },
            label: {
              type: 'plain_text',
              text: 'Service Group Name'
            },
            hint: {
              type: 'plain_text',
              text: 'The main service name (parent group)'
            }
          },
          {
            type: 'input',
            block_id: 'components_block',
            element: {
              type: 'plain_text_input',
              action_id: 'components_input',
              multiline: true,
              placeholder: {
                type: 'plain_text',
                text: 'API, Git Operations, Webhooks, Pages'
              }
            },
            label: {
              type: 'plain_text',
              text: 'Child Component Names'
            },
            hint: {
              type: 'plain_text',
              text: 'Comma-separated list of components to monitor'
            }
          },
          {
            type: 'input',
            block_id: 'public_page_block',
            element: {
              type: 'url_text_input',
              action_id: 'public_page_input',
              placeholder: {
                type: 'plain_text',
                text: 'https://www.githubstatus.com/'
              }
            },
            label: {
              type: 'plain_text',
              text: 'Public Status Page URL'
            },
            hint: {
              type: 'plain_text',
              text: 'The public-facing status page URL'
            }
          },
          {
            type: 'input',
            block_id: 'rss_feed_block',
            element: {
              type: 'url_text_input',
              action_id: 'rss_feed_input',
              placeholder: {
                type: 'plain_text',
                text: 'https://www.githubstatus.com/history.rss'
              }
            },
            label: {
              type: 'plain_text',
              text: 'RSS Feed URL'
            },
            hint: {
              type: 'plain_text',
              text: 'The RSS feed to poll for outages'
            }
          },
          {
            type: 'context',
            elements: [
              {
                type: 'mrkdwn',
                text: '💡 *Default settings:* Polling interval: 5 minutes | Max item age: 2 days'
              }
            ]
          }
        ]
      }
    });

    console.log(`[Slash Command] /add-service modal opened by user ${command.user_id}`);
  } catch (error) {
    console.error('[Slash Command] Error opening modal:', error);
  }
}

/**
 * Handle modal submission for adding a new service
 */
export async function handleAddServiceSubmission({ ack, body, view, client }) {
  try {
    // Extract form values
    const values = view.state.values;
    const groupName = values.group_name_block.group_name_input.value.trim();
    const componentsInput = values.components_block.components_input.value.trim();
    const publicPage = values.public_page_block.public_page_input.value.trim();
    const rssFeedUrl = values.rss_feed_block.rss_feed_input.value.trim();

    // Validate inputs
    const errors = {};

    if (!groupName) {
      errors.group_name_block = 'Service group name is required';
    }

    if (!componentsInput) {
      errors.components_block = 'At least one component name is required';
    }

    if (!publicPage || !publicPage.startsWith('http')) {
      errors.public_page_block = 'Valid public page URL is required';
    }

    if (!rssFeedUrl || !rssFeedUrl.startsWith('http')) {
      errors.rss_feed_block = 'Valid RSS feed URL is required';
    }

    // If there are validation errors, return them
    if (Object.keys(errors).length > 0) {
      await ack({
        response_action: 'errors',
        errors: errors
      });
      return;
    }

    // Acknowledge successful submission
    await ack();

    // Parse component names (comma-separated)
    const componentNames = componentsInput
      .split(',')
      .map(name => name.trim())
      .filter(name => name.length > 0);

    console.log(`[Slash Command] Adding service group: ${groupName}`);
    console.log(`[Slash Command] Components: ${componentNames.join(', ')}`);
    console.log(`[Slash Command] RSS Feed: ${rssFeedUrl}`);

    // Add service group to database
    const groupId = db.addServiceGroup(
      groupName,
      publicPage,
      rssFeedUrl,
      300000, // 5 minutes
      7 // 7 days to catch multi-day incidents (weekends, holidays)
    );

    // Add child components
    const componentIds = [];
    for (const componentName of componentNames) {
      const fullComponentName = `${groupName} ${componentName}`;
      const componentId = db.addChildComponent(
        fullComponentName,
        groupId,
        publicPage,
        rssFeedUrl,
        300000, // 5 minutes
        2, // 2 days (reduced from 7 for more accurate recent status)
        null // No regex pattern by default
      );
      componentIds.push(componentId);
    }

    // Append to CSV file for persistence across restarts
    try {
      const csvPath = path.join(__dirname, 'services_seed.csv');
      const currentDate = new Date().toISOString().split('T')[0];

      // Build CSV rows
      const csvRows = [];

      // Add parent group row
      csvRows.push(
        `${groupName},operational,${groupId},,TRUE,${publicPage},${currentDate},${rssFeedUrl},300000,2,`
      );

      // Add child component rows
      for (let i = 0; i < componentNames.length; i++) {
        const fullComponentName = `${groupName} ${componentNames[i]}`;
        const componentId = componentIds[i];
        csvRows.push(
          `${fullComponentName},operational,${componentId},${groupId},FALSE,${publicPage},${currentDate},${rssFeedUrl},300000,2,`
        );
      }

      // Append to CSV file
      const csvContent = '\n' + csvRows.join('\n');
      fs.appendFileSync(csvPath, csvContent, 'utf8');

      console.log(`[Slash Command] Appended ${csvRows.length} rows to services_seed.csv`);
    } catch (csvError) {
      console.error('[Slash Command] Error appending to CSV:', csvError);
      // Don't fail the entire operation if CSV append fails
    }

    // Start polling the new RSS feed immediately
    console.log(`[Slash Command] Starting RSS polling for new feed: ${rssFeedUrl}`);
    pollRSSFeed(rssFeedUrl, 300000, 7);

    // Set up recurring polling
    setInterval(() => {
      pollRSSFeed(rssFeedUrl, 300000, 7);
    }, 300000);

    // Send confirmation message to user
    const userId = body.user.id;
    const confirmationMessage = '✅ *Service Added Successfully!*\n\n' +
            `*Group:* ${groupName}\n` +
            `*Components:* ${componentNames.join(', ')}\n` +
            `*Public Page:* ${publicPage}\n` +
            `*RSS Feed:* ${rssFeedUrl}\n\n` +
            'The service is now being monitored. Check the ThirdEye app home to see it in action! 🎉';

    await client.chat.postMessage({
      channel: userId,
      text: confirmationMessage
    });

    console.log(`[Slash Command] Service added successfully: ${groupName} (Group ID: ${groupId})`);

  } catch (error) {
    console.error('[Slash Command] Error handling submission:', error);

    // Try to send error message to user
    try {
      await client.chat.postMessage({
        channel: body.user.id,
        text: `❌ Error adding service: ${error.message}\n\nPlease try again or contact support.`
      });
    } catch (msgError) {
      console.error('[Slash Command] Failed to send error message:', msgError);
    }
  }
}
