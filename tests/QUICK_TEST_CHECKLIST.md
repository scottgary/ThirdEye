# Quick Test Checklist

Fast reference for running ThirdEye tests before commits and deployments.

## Pre-Test Checklist

- [ ] Backend server running (`npm start`)
- [ ] Server accessible at `http://localhost:3030`
- [ ] Database initialized (`data/thirdeye.db` exists)
- [ ] Environment variables configured (`.env` file present)

## Run All Automated Tests

```bash
cd tests
./run-all-tests.sh
```

**Expected**: All 6 test suites pass with ~100 tests passing

## Individual Test Suites (if needed)

```bash
# Authentication (13 tests)
./backend-auth-tests.sh

# User Management (16 tests)
./backend-user-tests.sh

# RBAC (20+ tests)
./backend-rbac-tests.sh

# JIT Provisioning (10 tests)
./jit-provisioning-tests.sh

# Password Security (15+ tests)
./password-security-tests.sh

# Session Management (17 tests)
./session-management-tests.sh
```

## Quick Manual Verification

### 1. Basic Login (1 min)
- [ ] Open `http://localhost:3000`
- [ ] Login with `admin@thirdeye.local` / `ThirdEye@2024!`
- [ ] Should redirect to dashboard
- [ ] Can access Settings

### 2. Okta Login (2 min)
- [ ] Click "Sign in with Okta SSO"
- [ ] Login with Okta credentials
- [ ] User appears in Settings > Users with "Okta SSO" badge

### 3. User Management (2 min)
- [ ] Settings > Users shows list
- [ ] Can create new user
- [ ] Can edit user role
- [ ] Can delete user (if superadmin)

### 4. Role Permissions (3 min)
- [ ] Login as different roles
- [ ] Verify UI elements hidden/shown correctly
- [ ] Viewer: Can't edit
- [ ] Editor: Can edit, can't delete
- [ ] Admin: Can manage users, can't delete users
- [ ] Superadmin: Can do everything

### 5. Password Security (1 min)
- [ ] Try weak password → rejected
- [ ] Try password without special char → rejected
- [ ] Valid complex password → accepted

## Before Commit Checklist

- [ ] All automated tests pass
- [ ] Basic login works
- [ ] No console errors
- [ ] Code formatted and linted

## Before Deployment Checklist

- [ ] All automated tests pass
- [ ] All manual tests completed
- [ ] Okta SSO tested with real account
- [ ] Session expiration verified
- [ ] Password requirements work
- [ ] RBAC correctly enforces permissions
- [ ] **IMPORTANT**: Change `OKTA_DEFAULT_ROLE` to `"viewer"` for production
- [ ] Database backed up
- [ ] Environment variables configured for production

## Verification Commands

```bash
# Check server is running
curl -s http://localhost:3030 | head -n 1

# Check database exists
ls -lh data/thirdeye.db

# Check environment variables
grep -E "OKTA_|SESSION_" .env

# Count active sessions
sqlite3 data/thirdeye.db "SELECT COUNT(*) FROM sessions;"

# List Okta users
sqlite3 data/thirdeye.db "SELECT email, role FROM users WHERE password_hash = 'okta_sso';"
```

## Common Issues Quick Fix

| Issue | Quick Fix |
|-------|-----------|
| Server not running | `npm start` |
| Test permission denied | `chmod +x tests/*.sh` |
| Login fails | Check credentials in `.env` |
| Session expired | Re-login |
| Okta login fails | Check Okta config in `.env` |

## Test Coverage Summary

| Area | Coverage | Status |
|------|----------|--------|
| Authentication API | 100% | ✅ |
| User Management | 100% | ✅ |
| RBAC Permissions | 100% | ✅ |
| Password Security | 100% | ✅ |
| Session Management | 100% | ✅ |
| JIT Provisioning | 90% (manual test needed) | ✅ |

## Success Criteria

**All tests pass = System is ready**
- Zero failed automated tests
- Manual smoke tests complete
- No errors in server logs
- Database integrity verified

## Time Estimates

- **Automated tests**: 2-5 minutes
- **Manual smoke tests**: 5-10 minutes
- **Full manual test suite**: 30 minutes
- **Total**: ~40 minutes for complete verification

---

**Quick Reference**: For detailed testing procedures, see [TESTING_GUIDE.md](../TESTING_GUIDE.md)
