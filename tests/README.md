# ThirdEye Test Suites

Automated test scripts for ThirdEye authentication and authorization system.

## Quick Start

```bash
# Run all tests
./run-all-tests.sh

# Run individual test suite
./backend-auth-tests.sh
./backend-user-tests.sh
./backend-rbac-tests.sh
./jit-provisioning-tests.sh
./password-security-tests.sh
./session-management-tests.sh
```

## Prerequisites

1. Backend server running at `http://localhost:3030`
2. Database initialized with default superadmin user
3. `.env` file configured with all required variables

## Test Suites

### 1. Authentication API Tests
**File**: `backend-auth-tests.sh`
**Tests**: 13 tests covering login, logout, password change, token validation

### 2. User Management Tests
**File**: `backend-user-tests.sh`
**Tests**: 16 tests covering CRUD operations, validation, permissions

### 3. RBAC Permission Tests
**File**: `backend-rbac-tests.sh`
**Tests**: 20+ tests covering role-based access control for all roles

### 4. JIT Provisioning Tests
**File**: `jit-provisioning-tests.sh`
**Tests**: 10 tests covering Okta user auto-creation and configuration

### 5. Password Security Tests
**File**: `password-security-tests.sh`
**Tests**: 15+ tests covering password validation, hashing, and security

### 6. Session Management Tests
**File**: `session-management-tests.sh`
**Tests**: 17 tests covering session lifecycle and security

## Test Output

### Success
```
✓ PASS Test name
```

### Failure
```
✗ FAIL Test name
```

### Info
```
ℹ INFO Additional information
```

## Exit Codes

- `0` - All tests passed
- `1` - One or more tests failed

## Troubleshooting

### "Backend server is NOT running"
Start the backend:
```bash
cd /Users/sgary/Documents/ThirdEye
npm start
```

### "Permission denied"
Make scripts executable:
```bash
chmod +x *.sh
```

### "Superadmin login failed"
Verify default credentials:
- Email: `admin@thirdeye.local`
- Password: `ThirdEye@2024!`

## Documentation

See [TESTING_GUIDE.md](../TESTING_GUIDE.md) for comprehensive testing documentation including:
- Detailed test coverage
- Manual testing procedures
- Troubleshooting guide
- Best practices

## Test Development

Each test script follows this structure:
1. Configuration and setup
2. Helper functions
3. Pre-flight checks
4. Individual test functions
5. Summary and exit

To add new tests:
1. Create new test functions in existing scripts
2. Add test function to main() execution
3. Update test counters and summary
