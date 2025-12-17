import OpenAI from 'openai';
import dotenv from 'dotenv';
dotenv.config();

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY
});

/**
 * Assesses the severity of an alert to determine if all-employee communications should be sent
 * @param {Object} service - The service object with alert information
 * @returns {Promise<{shouldNotify: boolean, message: string}>}
 */
export async function assessAlertSeverity(service) {
  try {
    const prompt = `You are an IT operations assistant analyzing service outages. 

Service Information:
- Name: ${service.name}
- Status: ${service.status}
- Last Updated: ${service.updated_at}

Status Definitions:
- degraded_performance: Service is slow but functional
- partial_outage: Some features are unavailable
- major_outage: Service is completely down or severely impacted
- under_maintenance: Planned maintenance window

Your task: Determine if this outage is severe enough to warrant sending all-employee communications.

Consider these factors:
1. Severity level (major_outage = highest priority)
2. Impact on business operations (critical services like Slack, GitHub, Okta should trigger notifications)
3. Whether this affects all users or just a subset

Respond in JSON format:
{
  "shouldNotify": true/false,
  "reasoning": "brief explanation",
  "enhancedMessage": "A concise, professional message to include in the Slack notification (1-2 sentences)"
}`;

    const completion = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [
        {
          role: 'system',
          content: 'You are an IT operations assistant that helps determine the severity of service outages. Always respond with valid JSON.'
        },
        {
          role: 'user',
          content: prompt
        }
      ],
      response_format: { type: 'json_object' },
      temperature: 0.3
    });

    const result = JSON.parse(completion.choices[0].message.content);
    console.log(`OpenAI Assessment for ${service.name}:`, result);

    return {
      shouldNotify: result.shouldNotify,
      message: result.enhancedMessage || `Service ${service.name} is experiencing ${service.status}.`
    };

  } catch (error) {
    console.error('OpenAI Assessment Error:', error);
    // Fallback: only notify on major outages if OpenAI fails
    return {
      shouldNotify: service.status === 'major_outage',
      message: `Service ${service.name} is experiencing ${service.status}.`
    };
  }
}

/**
 * Processes natural language queries about application status
 * @param {string} query - The user's natural language query
 * @param {Array} servicesArray - Array of all services being monitored
 * @returns {Promise<string>} - Formatted response message
 */
export async function queryApplicationStatus(query, servicesArray) {
  try {
    // Filter out services with null/undefined names
    const validServices = servicesArray.filter(s => s.name || s.app_name);

    // First, use OpenAI to extract the application name from the query
    const extractionPrompt = `Extract the application or service name from this user query: "${query}"

Available services: ${validServices.map(s => s.name || s.app_name).join(', ')}

Respond with ONLY the exact service name from the list above that best matches the query. If no match is found, respond with "UNKNOWN".`;

    const extraction = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [
        {
          role: 'system',
          content: 'You are a helpful assistant that extracts service names from user queries. Respond with only the service name or UNKNOWN.'
        },
        {
          role: 'user',
          content: extractionPrompt
        }
      ],
      temperature: 0.1
    });

    const serviceName = extraction.choices[0].message.content.trim();

    if (serviceName === 'UNKNOWN') {
      return `I couldn't identify which service you're asking about. Available services include: ${validServices.slice(0, 10).map(s => s.name || s.app_name).join(', ')}${validServices.length > 10 ? ', and more...' : ''}`;
    }

    // Find the service using intelligent matching:
    // 1. Exact match (case-insensitive)
    // 2. Group-level services (is_group=1) with name match
    // 3. Fuzzy match as fallback
    let service = validServices.find(s => {
      const name = s.name || s.app_name;
      if (!name) return false;
      return name.toLowerCase() === serviceName.toLowerCase();
    });

    // If no exact match, try group-level services
    if (!service) {
      service = validServices.find(s => {
        const name = s.name || s.app_name;
        const isGroup = s.is_group === 1 || s.is_group === true;
        if (!name || !isGroup) return false;
        return name.toLowerCase() === serviceName.toLowerCase() ||
          name.toLowerCase().includes(serviceName.toLowerCase());
      });
    }

    // If still no match, try fuzzy matching on non-group services
    if (!service) {
      service = validServices.find(s => {
        const name = s.name || s.app_name;
        if (!name) return false;
        return name.toLowerCase().includes(serviceName.toLowerCase());
      });
    }

    if (!service) {
      return `I couldn't find information about "${serviceName}". Please check the spelling or try another service.`;
    }

    // Normalize field names (database uses app_name/app_status/public_page, API uses name/status/url)
    const serviceName_display = service.name || service.app_name;
    const serviceStatus = service.status || service.app_status;
    const serviceUrl = service.url || service.public_page;
    const statusEmoji = service.emoji || ':grey_question:';
    const serviceDate = new Date(service.updated_at);
    const serviceEpoch = parseInt(serviceDate.getTime() / 1000);

    let statusMessage = `*${serviceName_display}* Status Update:\n\n`;
    statusMessage += `${statusEmoji} *Current Status:* ${serviceStatus}\n`;
    statusMessage += `🕐 *Last Updated:* <!date^${serviceEpoch}^{date_num} at {time}|${serviceDate}>\n`;

    if (serviceUrl) {
      statusMessage += `🔗 *Status Page:* <${serviceUrl}|View Details>\n`;
    }

    // Add context based on status
    if (serviceStatus === 'operational') {
      statusMessage += '\n✅ All systems are operating normally.';
    } else {
      statusMessage += '\n⚠️ There is currently an active incident. Check the status page for updates.';
    }

    return statusMessage;

  } catch (error) {
    console.error('OpenAI Query Processing Error:', error);
    return 'I encountered an error processing your request. Please try again or check the app home for current statuses.';
  }
}

/**
 * Handles @thirdeye mentions in channels to check app status from multiple sources
 * @param {string} query - The user's natural language query (with @thirdeye mention removed)
 * @param {Array} servicesArray - Array of all services being monitored
 * @returns {Promise<string>} - Formatted response message combining status page and Downdetector data
 */
export async function handleMentionQuery(query, servicesArray) {
  try {
    console.log(`Processing mention query: ${query}`);

    // Filter out services with null/undefined names
    const validServices = servicesArray.filter(s => s.name || s.app_name);

    // Step 1: Extract the application name from the query
    const extractionPrompt = `Extract the application or service name from this user query: "${query}"

Respond with ONLY the service name mentioned in the query. For example:
- "is GitHub down?" → "GitHub"
- "what's the status of Slack?" → "Slack"
- "is NetSuite working?" → "NetSuite"

If you cannot identify any service name in the query, respond with "UNKNOWN".`;

    const extraction = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [
        {
          role: 'system',
          content: 'You are a helpful assistant that extracts service names from user queries. Respond with only the service name or UNKNOWN.'
        },
        {
          role: 'user',
          content: extractionPrompt
        }
      ],
      temperature: 0.1
    });

    const serviceName = extraction.choices[0].message.content.trim();
    console.log(`Extracted service name: ${serviceName}`);

    if (serviceName === 'UNKNOWN') {
      return 'I couldn\'t identify which service you\'re asking about. Please mention a specific service name (e.g., "is Slack down?" or "what\'s the status of GitHub?").';
    }

    // Find the service using intelligent matching:
    // 1. Exact match (case-insensitive)
    // 2. Group-level services (is_group=1) with name match
    // 3. Fuzzy match as fallback
    let service = validServices.find(s => {
      const name = s.name || s.app_name;
      if (!name) return false;
      return name.toLowerCase() === serviceName.toLowerCase();
    });

    // If no exact match, try group-level services
    if (!service) {
      service = validServices.find(s => {
        const name = s.name || s.app_name;
        const isGroup = s.is_group === 1 || s.is_group === true;
        if (!name || !isGroup) return false;
        return name.toLowerCase() === serviceName.toLowerCase() ||
          name.toLowerCase().includes(serviceName.toLowerCase());
      });
    }

    // If still no match, try fuzzy matching on non-group services
    if (!service) {
      service = validServices.find(s => {
        const name = s.name || s.app_name;
        if (!name) return false;
        return name.toLowerCase().includes(serviceName.toLowerCase());
      });
    }

    if (!service) {
      // ====================================================================
      // FALLBACK: Service not in our database - use OpenAI to research it
      // ====================================================================
      console.log(`Service "${serviceName}" not found in database. Using OpenAI to research...`);

      const researchPrompt = `A user is asking about the status of "${serviceName}", which is not currently tracked in our monitoring system.

Please help by:
1. Identifying the official status page URL for ${serviceName} (if it exists)
2. Checking Downdetector at https://downdetector.com/status/${serviceName.toLowerCase().replace(/\s+/g, '-')}/
3. Providing a comprehensive status report

Your response should be formatted as a Slack message with:
- 🔍 A header indicating this is an untracked service
- Current status information from any available sources
- Links to the official status page and Downdetector
- A note that this service is not currently monitored by ThirdEye
- A suggestion to add it to monitoring if it's frequently checked

If you cannot find any status information, provide helpful alternatives (e.g., checking their Twitter, support page, etc.).

Keep the response concise but informative.`;

      try {
        const research = await openai.chat.completions.create({
          model: 'gpt-4o',
          messages: [
            {
              role: 'system',
              content: 'You are an IT operations assistant that researches service status for applications not currently being monitored. You have web browsing capabilities to find and check status pages.'
            },
            {
              role: 'user',
              content: researchPrompt
            }
          ],
          temperature: 0.3
        });

        const response = research.choices[0].message.content;
        console.log(`Successfully researched unknown service: ${serviceName}`);
        return response;

      } catch (researchError) {
        console.error('OpenAI Research Error:', researchError);
        return `🔍 *Service Not Tracked*\n\nI couldn't find "${serviceName}" in our monitoring system, and encountered an error while researching it.\n\n*Suggestions:*\n• Check Downdetector: https://downdetector.com/status/${serviceName.toLowerCase().replace(/\s+/g, '-')}/\n• Search for "${serviceName} status page" online\n• If this is a service you frequently check, let us know so we can add it to ThirdEye monitoring!`;
      }
    }

    // Normalize field names (database uses app_name/app_status/public_page, API uses name/status/url)
    const serviceName_display = service.name || service.app_name;
    const serviceStatus = service.status || service.app_status;
    const serviceUrl = service.url || service.public_page;
    const statusEmoji = service.emoji || ':grey_question:';
    const serviceDate = new Date(service.updated_at);
    const serviceEpoch = parseInt(serviceDate.getTime() / 1000);

    // Step 3: Construct Downdetector URL
    const appNameForDowndetector = serviceName.toLowerCase().replace(/\s+/g, '-');
    const downdetectorUrl = `https://downdetector.com/status/${appNameForDowndetector}/`;

    // Step 4: Use OpenAI to fetch and parse both sources
    const analysisPrompt = `You are an IT status monitoring assistant. Please check the current status of ${serviceName_display} from the following sources:

1. **Official Status Page**: ${serviceUrl || 'Not available'}
2. **Downdetector**: ${downdetectorUrl}

Please analyze both sources and provide a comprehensive status report. Include:
- Current operational status from the official page
- Any reported issues on Downdetector (number of reports, timeline)
- Whether there's a discrepancy between the two sources
- A clear summary of whether users are experiencing issues

Format your response as a Slack message with the following structure:
- Start with an emoji and bold status summary
- Include key findings from both sources
- Add links to both sources
- Keep it concise but informative

Note: If you cannot access either source, mention that and provide information from the source you can access.`;

    const analysis = await openai.chat.completions.create({
      model: 'gpt-4o',
      messages: [
        {
          role: 'system',
          content: 'You are an IT operations assistant that checks service status from multiple sources and provides clear, actionable summaries. You have web browsing capabilities to fetch real-time data.'
        },
        {
          role: 'user',
          content: analysisPrompt
        }
      ],
      temperature: 0.3
    });

    let response = analysis.choices[0].message.content;

    // Prepend our tracked status
    const internalStatus = `*${serviceName_display}* Status Check:\n\n📊 *Our Tracking:* ${statusEmoji} ${serviceStatus} (Last updated: <!date^${serviceEpoch}^{date_num} at {time}|${serviceDate}>)\n\n`;

    response = internalStatus + response;

    console.log(`Successfully generated mention response for ${service.name}`);
    return response;

  } catch (error) {
    console.error('Mention Query Processing Error:', error);
    return `I encountered an error checking the status. Please try again or check the app home for current statuses.\n\nError: ${error.message}`;
  }
}
