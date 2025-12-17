import Parser from 'rss-parser';
import fetch from 'node-fetch';

const parser = new Parser();

async function checkCloudflare() {
  console.log('\n--- Checking Cloudflare (JSON) ---');
  const url = 'https://www.cloudflarestatus.com/api/v2/status.json';
  const componentsUrl = 'https://www.cloudflarestatus.com/api/v2/components.json';

  try {
    console.log(`Fetching ${componentsUrl}...`);
    const response = await fetch(componentsUrl);
    const data = await response.json();

    console.log(`Found ${data.components.length} components.`);

    // Check for specific components that might be triggering the outage
    const problematic = data.components.filter(c => c.status !== 'operational');

    if (problematic.length === 0) {
      console.log('ALL components are operational.');
    } else {
      console.log('Found non-operational components:');
      problematic.forEach(c => console.log(`- ${c.name}: ${c.status}`));
    }

  } catch (e) {
    console.error('Error checking Cloudflare:', e);
  }
}

async function checkOkta() {
  console.log('\n--- Checking Okta (RSS) ---');
  const url = 'https://feeds.feedburner.com/OktaStatusRSS';

  try {
    console.log(`Fetching ${url}...`);
    const feed = await parser.parseURL(url);

    console.log(`Found ${feed.items.length} items.`);

    // Sort oldest first (mimic the fix)
    const items = [...feed.items].reverse();

    items.forEach((item, i) => {
      console.log(`\nItem ${i + 1}:`);
      console.log(`Title: ${item.title}`);
      console.log(`Date: ${item.pubDate || item.isoDate}`);
      console.log(`Content: ${item.contentSnippet || item.content}`);
      // Simple status detection logic from rssPoller
      const text = `${item.title} ${item.content}`.toLowerCase();
      let status = 'operational';
      if (text.includes('monitoring') || text.includes('investigating')) status = 'partial_outage';
      if (text.includes('resolved') || text.includes('completed')) status = 'operational';

      console.log(`Detected Status: ${status}`);
    });

  } catch (e) {
    console.error('Error checking Okta:', e);
  }
}

async function main() {
  await checkCloudflare();
  await checkOkta();
}

main();
