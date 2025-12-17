import { WebClient } from '@slack/web-api';
import dotenv from 'dotenv';
dotenv.config();

const webClient = new WebClient(process.env.SLACK_BOT_TOKEN);

export async function getUserByEmail(email) {
  try {
    const response = await webClient.users.lookupByEmail({
      email: email
    });
    console.log('User Found: ', response);
    return response;
  }
  catch (e) {
    console.log('ERROR:', e);
    // post to slack channel that user could not be found
    // errorSlackMessages(`User could not be found: ${email} \n ${e}`)
    return e;
  }

}

/**
 * Ensures the bot is a member of the specified channel by attempting to join it
 * @param {string} channelId - Channel ID to join
 * @returns {Promise<{success: boolean, error?: string}>}
 */
async function ensureBotInChannel(channelId) {
  try {
    // First, check if we can get channel info (we're already in it)
    const info = await webClient.conversations.info({ channel: channelId });

    // If the channel is private and we got info, we're already a member
    if (info.channel.is_private || info.channel.is_im || info.channel.is_mpim) {
      console.log(`[SLACK] Already a member of private/DM channel ${channelId}`);
      return { success: true };
    }

    // For public channels, check if we're a member
    if (!info.channel.is_member) {
      console.log(`[SLACK] Not a member of channel ${channelId}, attempting to join...`);
      await webClient.conversations.join({ channel: channelId });
      console.log(`[SLACK] ✓ Successfully joined channel ${channelId}`);
    }

    return { success: true };
  } catch (error) {
    // If we get channel_not_found or not_in_channel, the bot needs to be invited
    if (error.data?.error === 'channel_not_found') {
      console.error(`[SLACK] ✗ Channel ${channelId} not found or bot not invited`);
      return {
        success: false,
        error: 'channel_not_found',
        message: 'Channel not found or bot is not invited to this private channel'
      };
    } else if (error.data?.error === 'not_in_channel') {
      console.error(`[SLACK] ✗ Bot is not in channel ${channelId}`);
      return {
        success: false,
        error: 'not_in_channel',
        message: 'Bot is not a member of this channel'
      };
    } else if (error.data?.error === 'method_not_supported_for_channel_type') {
      // This is a DM or private channel we're already in
      console.log(`[SLACK] Channel ${channelId} is a DM or private channel (cannot join via API)`);
      return { success: true };
    }

    console.error(`[SLACK] ✗ Unexpected error checking channel ${channelId}:`, error);
    return {
      success: false,
      error: error.data?.error || 'unknown_error',
      message: error.message
    };
  }
}

export async function postToChannel(channelId, message) {
  try {
    // First, ensure the bot is in the channel
    const channelCheck = await ensureBotInChannel(channelId);

    if (!channelCheck.success) {
      // Return a structured error object that calling code can handle
      const errorResponse = {
        ok: false,
        error: channelCheck.error,
        message: channelCheck.message,
        channelId: channelId
      };
      console.error(`[SLACK] ✗ Cannot post to channel ${channelId}: ${channelCheck.message}`);
      return errorResponse;
    }

    const messageBlocks = [
      {
        'type': 'section',
        'text': {
          'type': 'mrkdwn',
          'text': message
        }
      }
    ];
    console.log(`[SLACK] Posting message to channel ${channelId}`);
    const response = await webClient.chat.postMessage({
      channel: channelId,
      blocks: messageBlocks,
      text: message
    });
    console.log(`[SLACK] ✓ Message sent successfully. Timestamp: ${response.ts}`);
    return response;
  }
  catch (e) {
    console.error(`[SLACK] ✗ Failed to post message to channel ${channelId}:`, e);

    // Handle specific Slack API errors
    if (e.data?.error === 'channel_not_found' || e.data?.error === 'not_in_channel') {
      return {
        ok: false,
        error: e.data.error,
        message: e.data.error === 'channel_not_found'
          ? 'Channel not found or bot is not invited to this private channel'
          : 'Bot is not a member of this channel',
        channelId: channelId
      };
    }

    // For other errors, return the error object
    return {
      ok: false,
      error: e.data?.error || 'unknown_error',
      message: e.message,
      channelId: channelId
    };
  }
}

/**
 * Post a message to a thread, optionally broadcasting to the channel
 * @param {string} channelId - Channel ID
 * @param {string} message - Message text
 * @param {string} threadTs - Thread timestamp to reply to
 * @param {boolean} broadcast - Whether to also send to channel (reply_broadcast)
 * @returns {Promise} Slack API response
 */
export async function postToThread(channelId, message, threadTs, broadcast = false) {
  try {
    const messageBlocks = [
      {
        'type': 'section',
        'text': {
          'type': 'mrkdwn',
          'text': message
        }
      }
    ];
    console.log(`[SLACK] Posting threaded message to channel ${channelId}, thread ${threadTs}, broadcast: ${broadcast}`);
    const response = await webClient.chat.postMessage({
      channel: channelId,
      blocks: messageBlocks,
      text: message,
      thread_ts: threadTs,
      reply_broadcast: broadcast  // "Also send to channel" feature
    });
    console.log(`[SLACK] ✓ Threaded message sent successfully. Timestamp: ${response.ts}`);
    return response;
  }
  catch (e) {
    console.error(`[SLACK] ✗ Failed to post threaded message to ${channelId}, thread ${threadTs}:`, e);
    // Fallback to regular channel message if threading fails
    console.log('[SLACK] Falling back to regular channel message...');
    return await postToChannel(channelId, message);
  }
}


export async function errorSlackMessages(errorMessage) {
  try {
    const messageBlocks = [
      {
        'type': 'section',
        'text': {
          'type': 'mrkdwn',
          'text': errorMessage
        }
      }
    ];
    const response = await webClient.chat.postMessage({
      channel: process.env.SLACK_ERROR_ALERTS_CHANNEL,
      blocks: messageBlocks,
      text: errorMessage
    });
    console.log('Error Message Sent: ', response);
    return response;
  }
  catch (e) {
    console.log('ERROR:', e);
    return e;
  }
}
