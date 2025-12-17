import { getStatusSlackEmoji, getStatusGif, getStatusScore } from './config/statusConfig.mjs';

export function statusEmojiMaker(status) {
  // Use centralized status configuration
  return getStatusSlackEmoji(status);
}

const GIF_TEXT = {
  operational: 'All is Well',
  degraded_performance: "Don't Panic",
  partial_outage: 'Mild Shock',
  major_outage: 'Okay, Now Panic',
  under_maintenance: 'Maintenance'
};

export async function statusGif(status) {
  const gifText = GIF_TEXT[status] || 'Unknown Status';
  const statusGif = getStatusGif(status);

  return {
    'type': 'image',
    'title': {
      'type': 'plain_text',
      'text': gifText,
      'emoji': true
    },
    'image_url': statusGif,
    'alt_text': gifText
  };
}

export function serviceSections(service) {
  const lastIncident = service.last_incident || 'N/A';
  return {
    'type': 'section',
    'text': {
      'type': 'mrkdwn',
      'text': `• ${service.emoji} *<${service.url}|${service.name}>* - *${service.status}* - _Last Incident:_ ${lastIncident}`
    }
  };
}

export async function introMessage(userID) {
  const date = new Date();
  const epoch = parseInt(date.getTime() / 1000);
  return {
    'type': 'section',
    'text': {
      'type': 'mrkdwn',
      'text': `:wave: Hey there <@${userID}>! Last Check of SG Internal Systems: *<!date^${epoch}^{date} at {time}|${date}>* `
    }
  };
}

export function postingIntroMessage(userID) {
  const date = new Date();
  const epoch = parseInt(date.getTime() / 1000);
  return {
    'type': 'section',
    'text': {
      'type': 'mrkdwn',
      'text': `<@${userID}> has shared ThirdEye Statuses. Here are the current outages:`
    }
  };
}

export function statusScoring(status) {
  // Use centralized status configuration
  return getStatusScore(status);
}

export function slackDivider() {
  return { type: 'divider' };
}

export async function addActions() {
  return {
    type: 'actions',
    elements: [
      {
        action_id: 'sendToChannel',
        type: 'button',
        text: {
          type: 'plain_text',
          text: 'Send Outages to Channel',
          emoji: true
        },
        style: 'primary',
        value: 'send_to_channel'
      },
      {
        action_id: 'helpTicket',
        type: 'button',
        text: {
          type: 'plain_text',
          text: 'Open A Ticket'
        },
        url: 'https://seatgeek.atlassian.net/servicedesk/customer/portal/4',
        value: 'help_ticket'
      }
    ]
  };
}
