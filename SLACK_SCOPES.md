# Required Slack Scopes for ThirdEye Bot

This document lists all the Slack API scopes required for the ThirdEye bot to function properly.

## Bot Token Scopes

The following scopes must be added to your Slack app under **OAuth & Permissions** → **Bot Token Scopes**:

### Core Functionality
- `app_mentions:read` - **REQUIRED FOR @thirdeye FEATURE** - Allows the bot to receive events when @thirdeye is mentioned in channels
- `chat:write` - Allows the bot to send messages to channels and DMs
- `im:history` - Allows the bot to read direct message history
- `im:read` - Allows the bot to view basic information about direct messages
- `im:write` - Allows the bot to send direct messages to users

### User & Profile Access
- `users:read` - Allows the bot to view basic user information
- `users.profile:read` - Allows the bot to view user profile information (for personalized home views)

### Channel Access
- `channels:read` - Allows the bot to view basic channel information
- `channels:join` - Allows the bot to join public channels
- `groups:write` - Allows the bot to join private channels (when invited)

## How to Add Scopes

1. Go to [api.slack.com/apps](https://api.slack.com/apps)
2. Select your ThirdEye app
3. Navigate to **OAuth & Permissions** in the left sidebar
4. Scroll down to **Scopes** → **Bot Token Scopes**
5. Click **Add an OAuth Scope** and add any missing scopes from the list above
6. **Important**: After adding new scopes, you must **reinstall the app** to your workspace:
   - Scroll to the top of the OAuth & Permissions page
   - Click **Reinstall to Workspace**
   - Approve the new permissions

## Event Subscriptions

Make sure the following events are enabled under **Event Subscriptions** → **Subscribe to bot events**:

- `app_home_opened` - Triggers when users open the app home
- `app_mention` - **REQUIRED FOR @thirdeye FEATURE** - Triggers when the bot is mentioned
- `message.im` - Triggers when users send direct messages to the bot

## Socket Mode

This app uses Socket Mode for real-time events. Ensure:
- Socket Mode is **enabled** under **Socket Mode** settings
- You have generated an **App-Level Token** with `connections:write` scope
- The token is set as `SLACK_APP_TOKEN` in your `.env` file

## Testing Scopes

After adding scopes and reinstalling:

1. Test @mentions: `@thirdeye is GitHub down?`
2. Test DMs: Send a direct message asking about a service
3. Test app home: Click on the app in the sidebar to view the home tab

If any feature doesn't work, verify:
- The scope is added
- The app has been reinstalled
- The event subscription is enabled
- Your `.env` file has the correct tokens

## Slash Commands

- `/addservice` - Add a service to the ThirdEye database and start rss polling