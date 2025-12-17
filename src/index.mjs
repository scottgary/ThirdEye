import Bolt from '@slack/bolt';
import * as dotenv from 'dotenv';
import * as utils from './util.mjs';
import * as alertMonitor from './API/alertMonitor.mjs';
import * as db from './db.mjs';
import home from './home.mjs';
import { helpTicket } from './actions.mjs';
import { queryApplicationStatus, handleMentionQuery } from './API/openai.mjs';
import { handleAddServiceCommand, handleAddServiceSubmission } from './slashCommands.mjs';

import { startServer } from './server.mjs';

// Initialize centralized RSS polling (replaces individual module imports)
import { initializeRSSPolling } from './API/rssPoller.mjs';

// Start RSS polling for all configured feeds from database
initializeRSSPolling();

dotenv.config();

// Start the Web/API Server
startServer();

const app = new Bolt.App({
  token: process.env.SLACK_BOT_TOKEN,
  signingSecret: process.env.SLACK_SIGNING_SECRET,
  socketMode: true, // enable the following to use socket mode
  appToken: process.env.SLACK_APP_TOKEN
});

// App Home
app.event('app_home_opened', async ({ body }) => home(body, app));

// Handle direct messages for natural language queries
app.event('message', async ({ event, say }) => {
  try {
    // Only respond to direct messages (not channel messages)
    // Filter out: bot messages, messages without text, and message subtypes (edits, deletes, etc.)
    if (event.channel_type === 'im' && !event.bot_id && event.text && !event.subtype) {
      console.log(`Received message query: ${event.text}`);

      // Use OpenAI to process the query
      const allServices = db.getAllServices();
      const response = await queryApplicationStatus(event.text, allServices);

      // Send response back to user
      await say(response);
    }
  } catch (error) {
    console.error('Message handling error:', error);
    await say('Sorry, I encountered an error processing your request. Please try again.');
  }
});

// Handle @thirdeye mentions in channels
app.event('app_mention', async ({ event, say, client }) => {
  try {
    console.log(`Received mention in channel ${event.channel}: ${event.text}`);

    let query = '';

    // Check if this mention is in a thread
    if (event.thread_ts && event.thread_ts !== event.ts) {
      // This is a threaded reply - fetch the parent message
      try {
        const result = await client.conversations.replies({
          channel: event.channel,
          ts: event.thread_ts,
          limit: 1,
          inclusive: true
        });

        if (result.messages && result.messages.length > 0) {
          const parentMessage = result.messages[0];
          console.log(`Found parent message in thread: ${parentMessage.text}`);
          // Use the parent message text as the query
          query = parentMessage.text;
        }
      } catch (error) {
        console.error('Error fetching parent message:', error);
        // Fall back to using the mention text
        query = event.text.replace(/<@[A-Z0-9]+>/g, '').trim();
      }
    } else {
      // Not in a thread - use the mention text directly
      // Remove the @thirdeye mention from the text to get the actual query
      // The mention is in the format <@U12345678>
      query = event.text.replace(/<@[A-Z0-9]+>/g, '').trim();
    }

    if (!query) {
      await say({
        channel: event.channel,
        thread_ts: event.ts, // Reply in thread
        text: "Hi! Please ask me about a service status. For example: 'is GitHub down?' or 'what's the status of Slack?'"
      });
      return;
    }

    // Use OpenAI to process the query and fetch data from both sources
    const allServices = db.getAllServices();
    const response = await handleMentionQuery(query, allServices);

    // Send response in the same channel
    await say({
      channel: event.channel,
      thread_ts: event.thread_ts || event.ts, // Reply in thread if it's a threaded mention
      text: response
    });

    console.log(`Successfully responded to mention in channel ${event.channel}`);

  } catch (error) {
    console.error('Mention handling error:', error);
    await say({
      channel: event.channel,
      thread_ts: event.ts,
      text: 'Sorry, I encountered an error processing your request. Please try again or check the app home for current statuses.'
    });
  }
});

// Handle :third-eye: emoji reactions to messages
app.event('reaction_added', async ({ event, client }) => {
  try {
    // Only process if the reaction is :third-eye:
    if (event.reaction !== 'third-eye') {
      return;
    }

    console.log(`Received :third-eye: reaction in channel ${event.item.channel}`);

    // Fetch the message that was reacted to
    const result = await client.conversations.history({
      channel: event.item.channel,
      latest: event.item.ts,
      limit: 1,
      inclusive: true
    });

    if (!result.messages || result.messages.length === 0) {
      console.log('Could not fetch the reacted message');
      return;
    }

    const message = result.messages[0];
    const messageText = message.text;

    if (!messageText || messageText.trim() === '') {
      console.log('Reacted message has no text content');
      return;
    }

    console.log(`Processing message text: ${messageText}`);

    // Use OpenAI to process the message and fetch status
    const allServices = db.getAllServices();
    const response = await handleMentionQuery(messageText, allServices);

    // Post response as a thread reply to the original message
    await client.chat.postMessage({
      channel: event.item.channel,
      thread_ts: event.item.ts,
      text: response
    });

    console.log(`Successfully responded to :third-eye: reaction in channel ${event.item.channel}`);

  } catch (error) {
    console.error('Reaction handling error:', error);
    // Silently fail - don't spam the channel with error messages for reactions
  }
});



// Slash Commands
app.command('/add-service', handleAddServiceCommand);

// Modal Submissions
app.view('add_service_modal', handleAddServiceSubmission);

// CreateOutageIncident actions
app.action('showAllStatuses', async ({ body }) => showAllStatuses(body, app));

// Go To Helpdesk Usage
app.action('helpTicket', async ({ body }) => helpTicket(body, app));

// sendToChannel actions
app.action('sendToChannel', async ({ body, ack }) => {
  try {
    await ack();
    // get user
    var userID = body.user.id;
    var token = body.token;
    var triggerID = body.trigger_id;

    // Get active alerts from database
    const activeAlerts = db.getActiveAlerts();

    // Slack has a limit of 10 options for checkboxes
    const MAX_CHECKBOX_OPTIONS = 10;
    const limitedAlerts = activeAlerts.slice(0, MAX_CHECKBOX_OPTIONS);
    const hasMoreAlerts = activeAlerts.length > MAX_CHECKBOX_OPTIONS;

    // Build checkbox options from active alerts
    const outageOptions = limitedAlerts.map(alert => ({
      value: alert.app_id,
      text: {
        type: 'plain_text',
        text: `${alert.app_name} - ${alert.app_status}`
      }
    }));

    // Build blocks array
    const modalBlocks = [
      {
        'type': 'input',
        'block_id': 'outage_selection',
        'element': {
          'type': 'checkboxes',
          'action_id': 'selected_outages',
          'options': outageOptions
        },
        'label': {
          'type': 'plain_text',
          'text': 'Select Outages to Share',
          'emoji': true
        }
      }
    ];

    // Add warning if there are more alerts than can be displayed
    if (hasMoreAlerts) {
      modalBlocks.push({
        'type': 'context',
        'elements': [
          {
            'type': 'mrkdwn',
            'text': `⚠️ Showing ${MAX_CHECKBOX_OPTIONS} of ${activeAlerts.length} active alerts (sorted by severity)`
          }
        ]
      });
    }

    // Add channel selection block
    modalBlocks.push({
      'type': 'input',
      'block_id': 'channel_selection',
      'element': {
        'type': 'multi_conversations_select',
        'action_id': 'selected_conversations',
        'placeholder': {
          'type': 'plain_text',
          'text': 'Select Channel(s)',
          'emoji': true
        },
        'filter': {
          'include': ['public', 'private'],
          'exclude_bot_users': true
        }
      },
      'label': {
        'type': 'plain_text',
        'text': 'Select Channel(s)',
        'emoji': true
      }
    });

    // Prompt user to select outages and channels
    var viewResult = await app.client.views.open({
      token: process.env.SLACK_BOT_TOKEN,
      trigger_id: triggerID,
      view: {
        type: 'modal',
        callback_id: 'postToChannel',
        title: {
          type: 'plain_text',
          text: 'ThirdEye'
        },
        blocks: modalBlocks,
        submit: {
          type: 'plain_text',
          text: 'Submit'
        }
      }
    });
    console.log('command sucess');
  }
  catch (error) {
    console.log('err');
    console.error(error);
  }
});

// Get results of user view and capture info
app.view('postToChannel', async ({ ack, body, payload }) => {
  ack();
  try {
    console.log('Starting Channel send');
    // vars setup for action
    let submittedUser = body['user']['id'];
    let submissionState = payload['state']['values'];

    // Extract selected outages from checkboxes
    const selectedOutageIds = submissionState['outage_selection']?.['selected_outages']?.selected_options?.map(opt => opt.value) || [];

    // Extract selected channels (public and private)
    let userSelectedChannels = submissionState['channel_selection']?.['selected_conversations']?.selected_conversations || [];

    // Get active alerts from database and filter by selected IDs
    const activeAlerts = db.getActiveAlerts();
    const selectedAlerts = activeAlerts.filter(alert => selectedOutageIds.includes(alert.app_id));

    // Build slack blocks
    const slackBlocks = [];
    const divider = utils.slackDivider();
    const introMessage = utils.postingIntroMessage(submittedUser);
    slackBlocks.push(introMessage, divider);

    // Add only selected alerts to blocks
    for (var x = 0; x < selectedAlerts.length; ++x) {
      // Convert database fields to expected format
      const alertData = {
        ...selectedAlerts[x],
        id: selectedAlerts[x].app_id,
        name: selectedAlerts[x].app_name,
        status: selectedAlerts[x].app_status,
        url: selectedAlerts[x].public_page
      };
      let serviceSection = utils.serviceSections(alertData);
      slackBlocks.push(serviceSection);
    }

    // Track successful and failed channel posts
    const successfulChannels = [];
    const failedChannels = [];

    // iterate through selected channels
    for (var i = 0; i < userSelectedChannels.length; ++i) {
      var selectedChannelID = userSelectedChannels[i];

      try {
        // send slack to user-defined channel
        var channelUpdate = await app.client.chat.postMessage({
          // The token you used to initialize your app
          token: process.env.SLACK_BOT_TOKEN,
          channel: selectedChannelID,
          'blocks': slackBlocks,
          text: 'ThirdEye'
        });

        if (channelUpdate.ok) {
          console.log('Sent to Channel', selectedChannelID);
          successfulChannels.push(selectedChannelID);
        } else {
          console.error(`Failed to send to channel ${selectedChannelID}:`, channelUpdate.error);
          failedChannels.push({ channelId: selectedChannelID, error: channelUpdate.error });
        }
      } catch (channelError) {
        console.error(`Error posting to channel ${selectedChannelID}:`, channelError);

        // Handle specific error types
        if (channelError.data?.error === 'channel_not_found') {
          failedChannels.push({
            channelId: selectedChannelID,
            error: 'channel_not_found',
            message: 'The bot is not invited to this private channel'
          });
        } else if (channelError.data?.error === 'not_in_channel') {
          failedChannels.push({
            channelId: selectedChannelID,
            error: 'not_in_channel',
            message: 'The bot is not a member of this channel'
          });
        } else {
          failedChannels.push({
            channelId: selectedChannelID,
            error: channelError.data?.error || 'unknown_error',
            message: channelError.message
          });
        }
      }
    }

    // Send a summary message to the user
    let summaryMessage = '';
    if (successfulChannels.length > 0) {
      summaryMessage += `✓ Successfully posted to ${successfulChannels.length} channel(s).\n`;
    }
    if (failedChannels.length > 0) {
      summaryMessage += `\n✗ Failed to post to ${failedChannels.length} channel(s):\n`;
      failedChannels.forEach(failure => {
        if (failure.error === 'channel_not_found' || failure.error === 'not_in_channel') {
          summaryMessage += `• <#${failure.channelId}>: Please invite the bot to this private channel first. Use: \`/invite @ThirdEye\` in the channel.\n`;
        } else {
          summaryMessage += `• <#${failure.channelId}>: ${failure.message}\n`;
        }
      });
    }

    // Send DM to user with summary
    try {
      await app.client.chat.postMessage({
        token: process.env.SLACK_BOT_TOKEN,
        channel: submittedUser,
        text: summaryMessage
      });
    } catch (dmError) {
      console.error('Failed to send summary DM to user:', dmError);
    }
  }
  catch (error) {
    console.log('ERROR: ' + error);

    // Try to notify the user of the error
    try {
      await app.client.chat.postMessage({
        token: process.env.SLACK_BOT_TOKEN,
        channel: body['user']['id'],
        text: `❌ An error occurred while posting your message: ${error.message}`
      });
    } catch (dmError) {
      console.error('Failed to send error DM to user:', dmError);
    }
  }
});



// run app
(async () => {
  const port = 3005;
  // Start your app
  await app.start(process.env.PORT || port);
  console.log(`⚡️ Slack Bolt app is running on port ${port}!`);
})();
