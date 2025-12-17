import { errorSlackMessages } from './API/slack.mjs';
import * as utils from './util.mjs';
import * as db from './db.mjs';
import dotenv from 'dotenv';
dotenv.config();

export default async (body, app) => {
  try {
    let slackBlocksNew = [];
    let serviceStatus;
    const divider = utils.slackDivider();
    // get user
    const { user: userID } = body.event;
    const userProfile = await app.client.users.profile.get({ token: process.env.SLACK_BOT_TOKEN, user: userID });
    console.log(`${userProfile.profile.real_name} home opened`);
    // get date and epoch for comparison
    var date = new Date();
    var epoch = parseInt(date.getTime() / 1000);

    // get intro message
    let introMessage = await utils.introMessage(userID);
    slackBlocksNew.push(introMessage, divider);

    // fill in alerts and gif
    const activeAlertsCount = db.getActiveAlertsCount();
    if (activeAlertsCount == 0) {
      serviceStatus = 'operational';
      let statusGifSection = await utils.statusGif(serviceStatus);
      slackBlocksNew.push(statusGifSection, divider);

    } else {
      const activeAlerts = db.getActiveAlerts();
      for (let i = 0; i < activeAlerts.length; ++i) {
        // Convert database fields to expected format
        const alertData = {
          ...activeAlerts[i],
          id: activeAlerts[i].app_id,
          name: activeAlerts[i].app_name,
          status: activeAlerts[i].app_status,
          url: activeAlerts[i].public_page,
          emoji: utils.statusEmojiMaker(activeAlerts[i].app_status)
        };
        let serviceSection = utils.serviceSections(alertData);
        slackBlocksNew.push(serviceSection);
      }
      serviceStatus = activeAlerts[0].app_status;
      let statusGifSection = await utils.statusGif(serviceStatus);
      slackBlocksNew.push(statusGifSection, divider);
    }

    // get all group entries from database
    const serviceGroups = db.getServiceGroups();
    for (let i = 0; i < serviceGroups.length; ++i) {
      // Convert database fields to expected format
      const groupData = {
        ...serviceGroups[i],
        id: serviceGroups[i].app_id,
        name: serviceGroups[i].app_name,
        status: serviceGroups[i].app_status,
        url: serviceGroups[i].public_page,
        emoji: utils.statusEmojiMaker(serviceGroups[i].app_status)
      };

      let serviceSection = utils.serviceSections(groupData);
      slackBlocksNew.push(serviceSection);
    }

    // add actions to blocks if there are outages
    const actions = await utils.addActions();
    if (activeAlertsCount != 0) {
      slackBlocksNew.push(actions);
    }

    // setup home view
    var viewObject = {
      'type': 'home',
      'blocks': slackBlocksNew
    };
    let homeResult = await app.client.views.publish({
      token: process.env.SLACK_BOT_TOKEN,
      user_id: userID,
      view: viewObject
    });
    console.log('home built');

  } catch (error) {
    const slackText = `ThirdEye App Home Error: \n${error}`;
    // errorSlackMessages(slackText)
    console.error(`ERROR: ${error}`);
  }
};
