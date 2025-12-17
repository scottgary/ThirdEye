# ThirdEye 👁️

**Intelligent Slack-based outage monitoring and alerting for third-party SaaS applications**

ThirdEye monitors RSS feeds from your critical SaaS providers, detects outages, and sends intelligent alerts to your Slack workspace. With AI-powered severity assessment and a beautiful web dashboard, ThirdEye keeps your entire team informed about service disruptions.

---

## 🎯 Features

### Core Capabilities
- 🔔 **Real-time Outage Detection** - Monitors RSS feeds from 270+ services
- 🤖 **AI-Powered Severity Assessment** - OpenAI determines critical vs. routine alerts
- 💬 **Slack Integration** - Native bot, home tab, threaded notifications
- 📊 **Admin Dashboard** - React-based GUI with Okta authentication
- 🌙 **Dark Mode Support** - Full theme support across all interfaces
- 📈 **Alert Threading** - Escalations and recoveries threaded to original alerts
- 🔄 **Automatic Recovery Notifications** - Know when services are back online

### Advanced Features
- **False Outage Prevention** - Persistent state prevents restart-triggered false alerts
- **Multi-day Incident Detection** - 7-day RSS lookups catch weekend outages
- **Vendor-Specific Parsing** - Custom detection for AWS, StatusPage, Cloudflare, etc.
- **Manual Status Override** - Admins can set custom statuses when needed
- **Natural Language Queries** - Ask the bot "Is Slack down?" via DM
- **Group Management** - Organize services by provider with drill-down navigation

---

## 🚀 Quick Start

### Prerequisites
- Node.js 18+ (20+ recommended)
- npm 8+
- SQLite3
- Slack workspace with bot permissions
- OpenAI API key (for severity assessment)
- Okta account (for admin dashboard auth)

### Installation

```bash
# 1. Clone repository
git clone <repository-url>
cd ThirdEye

# 2. Install dependencies
npm install

# 3. Configure environment
cp .env.example .env
# Edit .env with your credentials

# 4. Initialize database (automatic on first run)
# Database will be created at data/thirdeye.db

# 5. Build frontend
cd frontend
npm install
npm run build
cd ..

# 6. Start application
npm start
```

The application will start on:
- **Slack Bot**: Socket Mode (no exposed ports needed)
- **Web Dashboard**: http://localhost:3000 (or WEB_PORT from .env)

---

## ⚙️ Configuration

### Required Environment Variables

Create a `.env` file with the following variables:

```bash
# Slack Configuration
SLACK_APP_TOKEN=xapp-...              # Socket Mode app token
SLACK_SIGNING_SECRET=...              # Request verification
SLACK_BOT_TOKEN=xoxb-...              # Bot user token
SLACK_ALERTS_CHANNEL=C...             # Primary alerts channel ID
SLACK_ALL_EMPLOYEE_CHANNEL=C...       # Critical alerts channel ID
SLACK_ERROR_ALERTS_CHANNEL=C...       # Bot error logs channel ID

# OpenAI Configuration
OPENAI_API_KEY=sk-...                 # For severity assessment

# Okta Authentication (Admin Dashboard)
OKTA_ISSUER=https://...               # Okta issuer URL
OKTA_CLIENT_ID=...                    # Okta application client ID

# Application Configuration
PORT=3030                             # Slack bot port (optional)
WEB_PORT=3000                         # Web dashboard port
DB_PATH=./data/thirdeye.db           # Database location

# Optional: Development
SKIP_AUTH=false                       # Set to 'true' to bypass Okta (NEVER in production!)
LOG_LEVEL=INFO                        # DEBUG, INFO, WARN, ERROR, CRITICAL
```

### Finding Slack Channel IDs

1. Right-click channel in Slack
2. Select "View channel details"
3. Scroll to bottom - channel ID is shown
4. Use format: `C01234567AB` (not channel name)

---

## 📚 Architecture

### Technology Stack
- **Backend**: Node.js with ES modules (.mjs)
- **Database**: SQLite with better-sqlite3
- **Slack**: Slack Bolt SDK (Socket Mode)
- **RSS Parsing**: rss-parser
- **AI**: OpenAI GPT-4o-mini
- **Frontend**: React + Vite + Tailwind CSS
- **Auth**: Okta OIDC

### Project Structure

```
ThirdEye/
├── src/
│   ├── config/
│   │   ├── statusConfig.mjs      # Central status configuration
│   │   └── logger.mjs            # Logging system
│   ├── services/
│   │   └── rss/
│   │       └── statusMapper.mjs  # Enhanced RSS detection
│   ├── API/
│   │   ├── rssPoller.mjs        # RSS feed polling engine
│   │   ├── alertMonitor.mjs     # Outage detection & alerting
│   │   ├── openai.mjs           # AI severity assessment
│   │   └── slack.mjs            # Slack API wrapper
│   ├── index.mjs                 # Main Slack bot entry point
│   ├── server.mjs                # Express API server
│   ├── db.mjs                    # Database layer
│   ├── util.mjs                  # Shared utilities
│   ├── actions.mjs               # Slack action handlers
│   ├── home.mjs                  # Slack home tab
│   ├── slashCommands.mjs         # /add-service command
│   └── services_seed.csv         # Service database seed (270+ services)
├── frontend/
│   ├── src/
│   │   ├── Dashboard.jsx         # Main admin dashboard
│   │   ├── components/           # React components
│   │   └── context/              # Theme context
│   └── public/
│       └── icon.png              # App icon
├── tests/
│   └── unit/                     # Unit tests
├── data/
│   └── thirdeye.db              # SQLite database (auto-created)
├── logs/
│   └── thirdeye.log             # Application logs (auto-rotated)
└── .github/
    └── workflows/
        └── ci.yml               # CI/CD pipeline
```

---

## 🔧 Usage

### Slack Commands

**Slash Commands:**
```
/add-service    # Add a new service to monitor (opens modal)
```

**Direct Messages:**
```
"Is Slack down?"
"What's the status of GitHub?"
"Tell me about AWS"
```

**Emoji Reactions:**
Add `:third-eye:` emoji reaction to any message - bot will analyze and respond

**Home Tab:**
- View all service statuses organized by group
- Drill down into service groups
- Send outages to channel with one click

### Admin Dashboard

Access at: `http://localhost:3000`

**Features:**
- View all monitored services
- Search and filter services
- Add new services
- Edit service details
- Override service status manually
- Dark/light theme toggle
- Organized by service groups with drill-down

---

## 📝 Adding New Services

### Option 1: Via Slack (Recommended)

```
1. Type /add-service in any Slack channel
2. Fill out modal:
   - Service name (e.g., "GitHub")
   - Components (comma-separated child services)
   - Public status page URL
   - RSS feed URL
3. Submit - service starts monitoring immediately
```

### Option 2: Via Admin Dashboard

```
1. Navigate to http://localhost:3000
2. Click "Add Service" button
3. Fill out form
4. Save - service added and begins monitoring
```

### Option 3: Via CSV (Bulk Import)

Edit `src/services_seed.csv`:

```csv
app_name,app_status,app_id,group_id,is_group,public_page,last_incident,rss_feed_url,polling_interval,max_item_age_days,component_regex
GitHub,operational,github_1,,TRUE,https://githubstatus.com/,2025-01-01,https://githubstatus.com/history.rss,300000,7,
GitHub API,operational,github_2,github_1,FALSE,https://githubstatus.com/,2025-01-01,https://githubstatus.com/history.rss,300000,7,api
```

Then restart the application.

---

## 🧪 Testing

### Run Tests
```bash
npm test                 # Run all tests
npm run test:watch       # Watch mode (auto-rerun)
```

### Run Linter
```bash
npm run lint             # Check code style
npm run lint:fix         # Auto-fix issues
```

### View Logs
```bash
npm run logs             # Tail logs in real-time
npm run logs:errors      # Show recent errors
```

---

## 🐛 Troubleshooting

### False Outage Alerts

**Issue**: False recovery alerts on restart
**Solution**: Fixed in v2.0 with persistent alert state

```bash
# If you still see issues, reset alert state:
npm run db:reset-alert-state
npm start
```

### Missing Multi-Day Incidents

**Issue**: Weekend outages not detected
**Solution**: Fixed in v2.0 - `max_item_age_days` now defaults to 7

### RSS Detection Issues

**Issue**: Status not detected correctly
**Solution**: Check logs for pattern matches

```bash
npm run logs | grep "STATUS MAPPER"
```

See [QUICK_REFERENCE.md](QUICK_REFERENCE.md) for more troubleshooting tips.

---

## 🗃️ Database

### Schema

ThirdEye uses SQLite with the following tables:

**services** - Main service tracking
- `app_id` (PK), `app_name`, `app_status`, `group_id`, `is_group`
- `rss_feed_url`, `polling_interval`, `max_item_age_days`
- `last_incident`, `updated_at`, `score`, `emoji`
- `outage_message_id`, `outage_message_ts` (for threading)
- `manual_override`, `notified_all_employees`

**alert_state** - Persistent alert monitor state (v2.0+)
- `service_id` (PK), `last_known_status`, `updated_at`

**seen_items** - RSS duplicate prevention
- `third_party_id`, `guid` (unique), `link`, `seen_at`

### Database Management

```bash
# Backup database
npm run db:backup

# Query database
npm run db:query

# Example queries:
sqlite3 data/thirdeye.db "SELECT * FROM services WHERE app_status != 'operational';"
```

---

## 🚢 Deployment

### Docker (Recommended)

```bash
# Build image
npm run docker:build

# Run container
npm run docker:run

# Or use docker-compose
docker-compose up -d
```

### Manual Deployment

```bash
# 1. Build frontend
cd frontend
npm run build
cd ..

# 2. Start application
npm start

# 3. Use process manager (recommended)
pm2 start src/index.mjs --name thirdeye
```

### Health Checks

```bash
# Check application is running
ps aux | grep "node.*index.mjs"

# Check database
sqlite3 data/thirdeye.db "SELECT COUNT(*) FROM services;"

# Check logs
tail -f logs/thirdeye.log
```

---

## 🔒 Security

### Best Practices

✅ **Do:**
- Use environment variables for all secrets
- Enable Okta authentication for admin dashboard
- Restrict Slack app permissions to minimum needed
- Regularly update dependencies: `npm audit fix`
- Use HTTPS for public deployments
- Monitor error logs for suspicious activity

❌ **Don't:**
- Set `SKIP_AUTH=true` in production
- Commit `.env` file to git
- Expose database file publicly
- Use default/weak passwords for Okta

### Rate Limiting

ThirdEye respects RSS feed rate limits:
- Default polling: 5 minutes (300000ms)
- Configurable per service
- Automatic backoff on 429 responses

---

### Development Workflow

```bash
# 1. Create feature branch
git checkout -b feat/your-feature

# 2. Make changes and test
npm test
npm run lint:fix

# 3. Commit with conventional commits
git commit -m "feat: add new feature"

# 4. Push and create PR
git push origin feat/your-feature
```

CI/CD will automatically:
- ✅ Lint code
- ✅ Run tests
- ✅ Check build
- ✅ Run security scans

---

## 🎯 Monitored Services

ThirdEye currently monitors **270+ services** including:

**Popular Services:**
- AWS (40+ regional components)
- Slack, GitHub, GitLab
- Datadog, PagerDuty, Sentry
- Okta, Auth0
- Salesforce, HubSpot
- And many more...

See [services_seed.csv](src/services_seed.csv) for complete list.

---

## 📜 License

MIT License - see [LICENSE](LICENSE) file for details

---

## 👥 Team

Maintained by Scott Gary

### Acknowledgments
- Slack Bolt SDK team
- OpenAI for AI capabilities
- All contributors and testers


For questions or feedback, please [open an issue](../../issues/new).
