# ThirdEye Frontend

React-based admin dashboard for ThirdEye outage monitoring application.

## Overview

ThirdEye is a Slack-based outage monitoring system that tracks service status pages and alerts teams when incidents occur. This frontend provides an admin interface for managing services, viewing statuses, and configuring alert settings.

## Tech Stack

- **React 18** - UI library
- **Vite** - Build tool and dev server
- **Tailwind CSS** - Utility-first CSS framework
- **Okta Auth** - Authentication (can be disabled with SKIP_AUTH=true)
- **Lucide React** - Icon library

## Key Features

- **Service Dashboard** - View all monitored services and their current status
- **Real-time Updates** - Status changes reflect immediately
- **Dark Mode** - Automatic dark/light theme support
- **Service Management** - Add, edit, and configure monitored services
- **Alert Configuration** - Manage Slack channel routing and notification settings
- **Group Management** - Organize services into logical groups

## Development

### Prerequisites

- Node.js 18+
- npm or yarn

### Setup

```bash
# Install dependencies
npm install

# Start development server (Vite HMR enabled)
npm run dev

# Access at http://localhost:5173
```

### Environment Variables

Create `.env` file in frontend directory:

```bash
# Okta Configuration
VITE_OKTA_ISSUER=https://{yourOktaDomain}/oauth2/default
VITE_OKTA_CLIENT_ID={yourClientId}
```

**Disable Authentication (Development)**:

Set `SKIP_AUTH=true` in backend `.env` to bypass Okta authentication.

## Production Build

```bash
# Build for production
npm run build

# Output: dist/ directory
# - Optimized JS/CSS bundles
# - Static assets (icon.png, etc.)
# - index.html with hashed asset references
```

The backend serves the built `dist/` directory at `http://localhost:3000`.

## Project Structure

```
frontend/
├── public/
│   └── icon.png              # ThirdEye logo (favicon & header)
├── src/
│   ├── main.jsx              # App entry point
│   ├── App.jsx               # Root component with Okta auth
│   ├── Dashboard.jsx         # Main admin dashboard
│   ├── Login.jsx             # Okta login page
│   ├── config.js             # Okta configuration
│   └── index.css             # Tailwind imports
├── dist/                     # Built output (gitignored)
├── index.html                # HTML template
├── vite.config.js            # Vite configuration
└── tailwind.config.js        # Tailwind configuration
```

## Key Components

### Dashboard.jsx

Main admin interface displaying:
- Service groups with status indicators
- Individual service statuses
- Alert configuration
- Real-time status updates via API polling

### App.jsx

Root component handling:
- Okta authentication flow
- Route management (/, /login, /login/callback)
- Protected route enforcement

### Login.jsx

Okta login page with:
- Single sign-on (SSO) integration
- Automatic redirect after authentication
- Error handling

## API Integration

Frontend communicates with backend API at `http://localhost:3000/api`:

- `GET /api/services` - Fetch all services and statuses
- `POST /api/services` - Add new service
- `PUT /api/services/:id` - Update service
- `DELETE /api/services/:id` - Delete service

## Styling

Uses **Tailwind CSS** for styling:
- Utility-first approach
- Dark mode via `dark:` prefix
- Custom color palette (indigo primary)
- Responsive breakpoints

## Development Tips

### Hot Module Replacement (HMR)

Vite provides instant HMR - changes reflect immediately without full page reload.

### ESLint

```bash
# Check for linting issues
npm run lint

# Auto-fix issues
npm run lint:fix
```

### Testing Changes

1. Start dev server: `npm run dev`
2. Make changes to components
3. View updates instantly at `http://localhost:5173`
4. Build for production: `npm run build`
5. Test production build via backend: `http://localhost:3000`

## Troubleshooting

### Blank Page After Build

- Check browser console for errors
- Verify `dist/index.html` has correct asset paths
- Hard refresh: `Cmd+Shift+R` (Mac) or `Ctrl+Shift+F5` (Windows)
- Clear browser cache

### Authentication Issues

- Verify Okta credentials in `.env`
- Check Okta redirect URIs include `http://localhost:5173/login/callback`
- Temporarily disable auth: Set `SKIP_AUTH=true` in backend `.env`

### Assets Not Loading

- Ensure `public/` files are copied to `dist/` after build
- Check asset paths use leading slash: `/icon.png` not `icon.png`
- Rebuild frontend: `npm run build`

## Related Documentation

- [Main README](../README.md) - Full ThirdEye documentation
- [Icon Integration](../ICON_INTEGRATION.md) - Logo setup guide
- [Testing Guide](../TESTING_AND_LINTING.md) - Test and lint commands

## Build Configuration

### Vite Config

- **Base URL**: `/` (served from root)
- **Output**: `dist/`
- **React Plugin**: Fast Refresh enabled
- **Dev Server**: Port 5173

### Tailwind Config

- **Dark Mode**: `class` strategy
- **Content**: Scans `index.html` and `src/**/*.{js,jsx}`
- **Theme**: Extended with custom colors

## Production Deployment

The frontend is built as static files and served by the backend:

1. Build frontend: `cd frontend && npm run build`
2. Backend serves `dist/` at root path
3. All routes handled by Express.js
4. SPA routing via `index.html` fallback

**No separate frontend server needed in production.**

## Performance

- **Code Splitting**: Vite automatically splits vendor bundles
- **Tree Shaking**: Unused code eliminated
- **Minification**: JS/CSS minified in production
- **Asset Optimization**: Images and fonts optimized

Current bundle sizes (approximate):
- `index.js`: ~150KB (gzipped)
- `index.css`: ~20KB (gzipped)
- Total: ~170KB initial load

## Future Enhancements

- [ ] Add TypeScript for type safety
- [ ] Implement React Query for API state management
- [ ] Add component unit tests (Vitest + React Testing Library)
- [ ] Add E2E tests (Playwright)
- [ ] Optimize bundle size (<100KB gzipped)
- [ ] Add service worker for offline support

---

**Questions?** See the [main README](../README.md) or [QUICK_REFERENCE.md](../QUICK_REFERENCE.md)
