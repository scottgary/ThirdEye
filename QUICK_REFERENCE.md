# ThirdEye Quick Reference

## 🚀 Common Commands

### Application
```bash
npm start                    # Start ThirdEye
npm run dev                  # Start in development mode
npm test                     # Run tests
npm run lint                 # Check code style
npm run logs                 # Tail logs in real-time
npm run logs:errors          # Show recent errors
```

### Database
```bash
npm run db:backup            # Backup database
npm run db:query             # Open SQLite shell
npm run db:reset-alert-state # Reset alert state (troubleshooting)
```

### Docker
```bash
npm run docker:build         # Build Docker image
npm run docker:run           # Run in Docker container
```

## 📁 Key Files

| File | Purpose |
|------|---------|
| [statusConfig.mjs](src/config/statusConfig.mjs) | Status definitions (emoji, scores, colors) |
| [logger.mjs](src/config/logger.mjs) | Logging system |
| [statusMapper.mjs](src/services/rss/statusMapper.mjs) | RSS status detection |
| [rssPoller.mjs](src/API/rssPoller.mjs) | RSS feed polling engine |
| [alertMonitor.mjs](src/API/alertMonitor.mjs) | Outage detection & alerting |
| [db.mjs](src/db.mjs) | Database operations |
| [services_seed.csv](src/services_seed.csv) | Service configuration |

## 🐛 Debugging False Outages

```bash
# 1. Check recent logs
npm run logs:errors

# 2. Search for specific service
grep "ServiceName" logs/thirdeye.log | tail -20

# 3. Check alert state
sqlite3 data/thirdeye.db "SELECT * FROM alert_state WHERE service_id='ServiceName';"

# 4. Check service status
sqlite3 data/thirdeye.db "SELECT app_name, app_status, last_incident FROM services WHERE app_name='ServiceName';"

# 5. Reset alert state if needed
npm run db:reset-alert-state
npm start
```

## 📝 Adding Services

### Via Slack
```
/add-service
# Follow prompts in modal
```

### Via CSV
1. Edit `src/services_seed.csv`
2. Add row with service details
3. Set `max_item_age_days` to `7`
4. Restart: `npm start`

### Via Database
```sql
sqlite3 data/thirdeye.db
INSERT INTO services (app_name, app_status, app_id, rss_feed_url, max_item_age_days, polling_interval)
VALUES ('ServiceName', 'operational', 'unique-id', 'https://feed.url', 7, 300000);
```

## 🔍 Log Queries

```bash
# Show all errors
grep '"level":"ERROR"' logs/thirdeye.log | tail -20

# Show status changes
grep 'statusChange' logs/thirdeye.log | tail -20

# Show RSS items processed
grep 'RSS_POLLER' logs/thirdeye.log | tail -30

# Show alerts triggered
grep 'alertTriggered' logs/thirdeye.log | tail -10

# Search by service name
grep '"service":"ServiceName"' logs/thirdeye.log

# Search by time range (last hour)
grep "$(date -u -v-1H '+%Y-%m-%dT%H')" logs/thirdeye.log
```

## 🗃️ Database Queries

```sql
-- Open database
sqlite3 data/thirdeye.db

-- List all services
SELECT app_name, app_status, last_incident FROM services;

-- Check services in outage
SELECT app_name, app_status, last_incident
FROM services
WHERE app_status != 'operational';

-- Count services by status
SELECT app_status, COUNT(*)
FROM services
GROUP BY app_status;

-- Check alert state
SELECT * FROM alert_state LIMIT 10;

-- Recently updated services
SELECT app_name, updated_at
FROM services
ORDER BY updated_at DESC
LIMIT 10;

-- Services with old incidents (possible stale)
SELECT app_name, last_incident
FROM services
WHERE last_incident < date('now', '-7 days');

-- RSS feeds being monitored
SELECT DISTINCT rss_feed_url, polling_interval
FROM services
WHERE rss_feed_url IS NOT NULL;
```

## 🎨 Modifying Status Detection

### Add New Keywords
Edit `src/services/rss/statusMapper.mjs`:

```javascript
const STATUS_PATTERNS = {
  operational: [
    /\bresolved\b/i,
    /\byour new pattern\b/i,  // Add here
  ],
  major_outage: [
    /\bmajor outage\b/i,
    /\bcritical\b/i,  // Add here
  ],
};
```

### Add Vendor-Specific Detection
```javascript
const VENDOR_PATTERNS = {
  your_vendor: {
    'vendor-specific-term': 'major_outage',
    'another-term': 'degraded_performance',
  },
};
```

## 🔧 Status Configuration

### Change Emoji/Score
Edit `src/config/statusConfig.mjs`:

```javascript
export const STATUS_CONFIG = {
  operational: {
    emoji: '✅',        // Change this
    slackEmoji: ':large_green_circle:',
    score: 0,          // Or this
    color: 'green',
  },
  // ...
};
```

Changes apply everywhere automatically!

## 📊 Health Checks

```bash
# Check app is running
ps aux | grep "node.*index.mjs"

# Check Slack connection
curl http://localhost:3000/health

# Check database size
ls -lh data/thirdeye.db

# Check log size
ls -lh logs/

# Check recent activity
tail -20 logs/thirdeye.log

# Count active services
sqlite3 data/thirdeye.db "SELECT COUNT(*) FROM services;"

# Count services in outage
sqlite3 data/thirdeye.db "SELECT COUNT(*) FROM services WHERE app_status != 'operational';"
```

## 🚨 Emergency Procedures

### App Won't Start
```bash
# Check for errors
npm start 2>&1 | tee startup.log

# Verify dependencies
npm install

# Check database
sqlite3 data/thirdeye.db ".schema"
```

### False Alerts Storm
```bash
# 1. Stop app immediately
npm stop

# 2. Reset alert state
npm run db:reset-alert-state

# 3. Check recent status changes
sqlite3 data/thirdeye.db "SELECT app_name, app_status, updated_at FROM services ORDER BY updated_at DESC LIMIT 20;"

# 4. If needed, reset statuses to operational
sqlite3 data/thirdeye.db "UPDATE services SET app_status='operational' WHERE app_status != 'operational';"

# 5. Restart
npm start
```

### Database Corruption
```bash
# 1. Stop app
npm stop

# 2. Try to repair
sqlite3 data/thirdeye.db "PRAGMA integrity_check;"

# 3. If fails, restore from backup
cp data/thirdeye.db.backup.YYYYMMDD data/thirdeye.db

# 4. Restart
npm start
```

## 📚 Documentation Links

- **Technical Overview**: [REFACTORING_SUMMARY.md](REFACTORING_SUMMARY.md)
- **Contributing Guide**: [CONTRIBUTING.md](CONTRIBUTING.md)
- **Upgrade Instructions**: [UPGRADE_GUIDE.md](UPGRADE_GUIDE.md)
- **Complete Changes**: [CHANGES_COMPLETE.md](CHANGES_COMPLETE.md)

## 💡 Tips & Tricks

### Increase Log Verbosity
```bash
LOG_LEVEL=DEBUG npm start
```

### Test RSS Feed Parsing
```javascript
// In Node REPL
import Parser from 'rss-parser';
const parser = new Parser();
const feed = await parser.parseURL('https://feed.url');
console.log(feed.items[0]);
```

### Check Slack Permissions
```bash
# In Slack, send DM to bot
"test message"

# Check logs for response
grep "message event" logs/thirdeye.log
```

### Monitor RSS Polling
```bash
# Watch RSS polling in real-time
tail -f logs/thirdeye.log | grep RSS_POLLER
```

## 🎯 Performance Tuning

### Adjust Polling Intervals
```sql
-- Increase interval for non-critical services (10 min)
UPDATE services SET polling_interval = 600000 WHERE app_name IN ('Service1', 'Service2');

-- Decrease for critical services (2 min)
UPDATE services SET polling_interval = 120000 WHERE app_name IN ('CriticalService');
```

### Reduce Log File Size
```bash
# Set higher log level
echo "LOG_LEVEL=WARN" >> .env

# Manual log rotation
mv logs/thirdeye.log logs/thirdeye-$(date +%Y%m%d).log
```

---

**Quick Reference v2.0** | Updated: 2025-12-10
