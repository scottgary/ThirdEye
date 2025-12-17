import * as alertMonitor from './API/alertMonitor.mjs';
import { errorSlackMessages } from './API/slack.mjs';
import * as utils from './util.mjs';
import * as db from './db.mjs';
import { getStatusSlackEmoji } from './config/statusConfig.mjs';
import dotenv from 'dotenv';
dotenv.config();

// sendToChannel actions
export async function sendToChannel(body, app) {
  try {
    // get user
    var userID = body.user.id;
    var token = body.token;
    var triggerID = body.trigger_id;
    // Prompt user to channel to post to
    var viewResult = await app.client.views.open({
      token: process.env.SLACK_USER_TOKEN,
      trigger_id: triggerID,
      view: {
        type: 'modal',
        callback_id: 'postToChannel',
        title: {
          type: 'plain_text',
          text: 'ThirdEye'
        },
        blocks: [
          {
            'type': 'input',
            'element': {
              'type': 'multi_channels_select',
              'placeholder': {
                'type': 'plain_text',
                'text': 'Select Channel(s)',
                'emoji': true
              }
            },
            'label': {
              'type': 'plain_text',
              'text': 'Label',
              'emoji': true
            }
          }
        ],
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
}

// Get results of user view and capture info
export async function postToChannel(body, app) {
  try {
    // console.log(body)
    let submittedUser = body['user']['id'];
    let channelBlockID = body.view.blocks[0].block_id;
    let block1ActionID = body.view.blocks[0].element.action_id;
    let submissionState = body.view.state.values;
    let userSelectedChannels = submissionState[channelBlockID][block1ActionID]['selected_channels'];
    // iterate through selected channels
    for (var i = 0; i < userSelectedChannels.length; ++i) {
      let selectedChannelID = userSelectedChannels[i];
      // Setup results arrays
      let slackText;
      let statusEmoji;
      let resultsArray = [];
      let groupIds = [];
      // call to database for this group and get overall statuses:
      let statusCheckerResults = db.getAllServices().map(service => ({
        id: service.app_id,
        group: service.is_group === 1,
        status: service.app_status,
        name: service.app_name,
        updated_at: service.updated_at
      }));
      for (var x = 0; x < statusCheckerResults.length; ++x) {
        var systemStatusInfo = statusCheckerResults[x];
        var isGroup = systemStatusInfo['group'];
        var status = systemStatusInfo['status'];
        if (isGroup) {
          groupIds.push(systemStatusInfo);
        }
        else {
          if (status != 'operational') {
            resultsArray.push(systemStatusInfo);
          }
        }
      }
      if (resultsArray.length == 0) {
        // make slack text all is well and post
        slackText = '';
        for (var z = 0; z < groupIds.length; ++z) {
          let group = groupIds[z];
          let groupName = group['name'];
          let serviceStatus = group['status'];
          // Use centralized status configuration
          statusEmoji = getStatusSlackEmoji(serviceStatus);
          let serviceUpate = group['updated_at'];
          let serviceDate = new Date(serviceUpate);
          let serviceEpoch = parseInt(serviceDate.getTime() / 1000);
          slackText = slackText + '• ' + statusEmoji + ' *' + groupName + '*  Status: *' + serviceStatus + '* Last Updated: *' + `<!date^${serviceEpoch}^{date_num} at {time}|${serviceDate}>* \n`;
        }
      }
      else {
        // const newSlackBlocks = []
        // const intro = await utils.postingIntroMessage(submittedUser)
        // const divider = await utils.slackDivider()
        // newSlackBlocks.push(intro, divider)
        // const services = resultsArray.map(service => {
        //         return {
        //           id: service.id,
        //           name: service.name,
        //           is_group: service.is_group,
        //           group_id: service.group_id,
        //           status: service.status,
        //           updated_at: service.updated_at,
        //           created_at: service.created_at,
        //           automation_email: service.automation_email,
        //           page_id: service.page_id,
        //           status_url: service.status_url,
        //           score: utils.statusScoring(service.status)
        //         }
        //  })
        // const divider = await utils.slackDivider()
        // let serviceSection = await utils.serviceSections(services[i])
        // slackBlocksNew.push(serviceSection)
        slackText = '';
        for (var q = 0; q < resultsArray.length; ++q) {
          let result = resultsArray[q];
          let parentID = result['group'];
          let serviceName = result['name'];
          let serviceStatus = result['status'];
          // Use centralized status configuration
          statusEmoji = getStatusSlackEmoji(serviceStatus);
          let serviceUpate = result['updated_at'];
          let serviceDate = new Date(serviceUpate);
          let serviceEpoch = parseInt(serviceDate.getTime() / 1000);
          slackText = slackText + '• ' + statusEmoji + ' *' + serviceName + '*  Status: *' + serviceStatus + '* Last Updated: *' + `<!date^${serviceEpoch}^{date_num} at {time}|${serviceDate}>* \n`;
        }
      }
      // send slack to user-defined channel
      let channelUpdate = app.client.chat.postMessage({
        // The token you used to initialize your app
        token: process.env.SLACK_BOT_TOKEN,
        channel: selectedChannelID,
        'blocks': [
          {
            'type': 'context',
            'elements': [
              {
                'type': 'mrkdwn',
                'text': `<@${submittedUser}> has shared ThirdEye Status. Here are the current outages:`
              }
            ]
          },
          {
            'type': 'divider'
          },
          {
            'type': 'section',
            'text': {
              'type': 'mrkdwn',
              'text': slackText
            }
          }
        ],
        text: slackText

      });
      console.log('Sent to Channel', selectedChannelID);
    }
  }
  catch (error) {
    console.log('ERROR: ' + error);

  }
}

export async function helpTicket() {
  try {
    console.log('SG HELP Opened');
  }
  catch (error) {
    console.log('err');
    console.error(error);
  }
}
