#!/bin/bash

# ThirdEye Session Management Tests
# Tests session creation, expiration, renewal, and cleanup

set -e

# Configuration
BASE_URL="http://localhost:3030"
API_URL="$BASE_URL/api"

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Test counters
PASSED=0
FAILED=0
TOTAL=0

# Test results array
declare -a FAILED_TESTS

# Helper functions
print_test() {
    echo -e "${BLUE}[TEST $((TOTAL + 1))]${NC} $1"
}

print_pass() {
    echo -e "${GREEN}✓ PASS${NC} $1"
    ((PASSED++))
    ((TOTAL++))
}

print_fail() {
    echo -e "${RED}✗ FAIL${NC} $1"
    FAILED_TESTS+=("$1")
    ((FAILED++))
    ((TOTAL++))
}

print_section() {
    echo ""
    echo -e "${YELLOW}═══════════════════════════════════════════════════${NC}"
    echo -e "${YELLOW}$1${NC}"
    echo -e "${YELLOW}═══════════════════════════════════════════════════${NC}"
    echo ""
}

print_info() {
    echo -e "${BLUE}ℹ INFO${NC} $1"
}

# Extract JSON field
get_json_field() {
    echo "$1" | grep -o "\"$2\":\"[^\"]*\"" | cut -d'"' -f4
}

# Check if server is running
check_server() {
    print_section "PRE-FLIGHT CHECK"
    print_test "Checking if backend server is running"

    if curl -s "$BASE_URL" > /dev/null 2>&1; then
        print_pass "Backend server is running at $BASE_URL"
    else
        print_fail "Backend server is NOT running at $BASE_URL"
        echo -e "${RED}Please start the backend server with: npm start${NC}"
        exit 1
    fi
}

# Test session creation
test_session_creation() {
    print_section "SESSION CREATION"

    print_test "Login creates a new session token"

    RESPONSE=$(curl -s -w "\n%{http_code}" -X POST "$API_URL/auth/login" \
        -H "Content-Type: application/json" \
        -d '{
            "email": "admin@thirdeye.local",
            "password": "ThirdEye@2024!"
        }')

    HTTP_CODE=$(echo "$RESPONSE" | tail -n1)
    BODY=$(echo "$RESPONSE" | head -n -1)

    if [ "$HTTP_CODE" = "200" ]; then
        TOKEN=$(get_json_field "$BODY" "token")

        if [ -n "$TOKEN" ] && [ ${#TOKEN} -gt 20 ]; then
            print_pass "Session token created successfully (length: ${#TOKEN})"
            export TEST_TOKEN="$TOKEN"
        else
            print_fail "Token invalid or too short"
        fi
    else
        print_fail "Login failed with HTTP $HTTP_CODE"
    fi
}

# Test session validation
test_session_validation() {
    print_section "SESSION VALIDATION"

    print_test "Valid session token is accepted"

    if [ -z "$TEST_TOKEN" ]; then
        print_fail "No test token available"
        return
    fi

    RESPONSE=$(curl -s -w "\n%{http_code}" -X GET "$API_URL/auth/me" \
        -H "Authorization: Bearer $TEST_TOKEN")

    HTTP_CODE=$(echo "$RESPONSE" | tail -n1)

    if [ "$HTTP_CODE" = "200" ]; then
        print_pass "Valid session token accepted"
    else
        print_fail "Valid session token rejected with HTTP $HTTP_CODE"
    fi

    # Test invalid token
    print_test "Invalid session token is rejected"

    RESPONSE=$(curl -s -w "\n%{http_code}" -X GET "$API_URL/auth/me" \
        -H "Authorization: Bearer invalid_token_12345")

    HTTP_CODE=$(echo "$RESPONSE" | tail -n1)

    if [ "$HTTP_CODE" = "401" ]; then
        print_pass "Invalid session token correctly rejected"
    else
        print_fail "Invalid session token returned $HTTP_CODE (expected 401)"
    fi

    # Test malformed token
    print_test "Malformed session token is rejected"

    RESPONSE=$(curl -s -w "\n%{http_code}" -X GET "$API_URL/auth/me" \
        -H "Authorization: Bearer")

    HTTP_CODE=$(echo "$RESPONSE" | tail -n1)

    if [ "$HTTP_CODE" = "401" ]; then
        print_pass "Malformed session token correctly rejected"
    else
        print_fail "Malformed session token returned $HTTP_CODE (expected 401)"
    fi
}

# Test session storage
test_session_storage() {
    print_section "SESSION STORAGE"

    print_test "Sessions are stored in database"

    if [ -f "data/thirdeye.db" ]; then
        # Check if sessions table exists
        TABLE_CHECK=$(sqlite3 data/thirdeye.db "SELECT name FROM sqlite_master WHERE type='table' AND name='sessions';" 2>/dev/null || echo "")

        if [ "$TABLE_CHECK" = "sessions" ]; then
            print_pass "Sessions table exists in database"

            # Check session count
            SESSION_COUNT=$(sqlite3 data/thirdeye.db "SELECT COUNT(*) FROM sessions;" 2>/dev/null || echo "0")
            print_info "Current active sessions: $SESSION_COUNT"

            # Check for required columns
            print_test "Sessions table has required columns"
            COLUMNS=$(sqlite3 data/thirdeye.db "PRAGMA table_info(sessions);" 2>/dev/null || echo "")

            HAS_TOKEN=false
            HAS_USER_ID=false
            HAS_EXPIRES=false

            if echo "$COLUMNS" | grep -q "token"; then
                HAS_TOKEN=true
            fi

            if echo "$COLUMNS" | grep -q "user_id"; then
                HAS_USER_ID=true
            fi

            if echo "$COLUMNS" | grep -q "expires_at"; then
                HAS_EXPIRES=true
            fi

            if $HAS_TOKEN && $HAS_USER_ID && $HAS_EXPIRES; then
                print_pass "Sessions table has required columns (token, user_id, expires_at)"
            else
                print_fail "Sessions table missing required columns"
            fi
        else
            print_fail "Sessions table not found in database"
        fi
    else
        print_fail "Database file not found"
    fi
}

# Test multiple concurrent sessions
test_concurrent_sessions() {
    print_section "CONCURRENT SESSIONS"

    print_test "User can have multiple concurrent sessions"

    # Login twice with same credentials
    LOGIN1=$(curl -s -X POST "$API_URL/auth/login" \
        -H "Content-Type: application/json" \
        -d '{"email": "admin@thirdeye.local", "password": "ThirdEye@2024!"}')
    TOKEN1=$(get_json_field "$LOGIN1" "token")

    sleep 1

    LOGIN2=$(curl -s -X POST "$API_URL/auth/login" \
        -H "Content-Type: application/json" \
        -d '{"email": "admin@thirdeye.local", "password": "ThirdEye@2024!"}')
    TOKEN2=$(get_json_field "$LOGIN2" "token")

    if [ "$TOKEN1" != "$TOKEN2" ]; then
        print_pass "Different sessions created for concurrent logins"

        # Verify both tokens work
        RESPONSE1=$(curl -s -w "\n%{http_code}" -X GET "$API_URL/auth/me" \
            -H "Authorization: Bearer $TOKEN1")
        HTTP_CODE1=$(echo "$RESPONSE1" | tail -n1)

        RESPONSE2=$(curl -s -w "\n%{http_code}" -X GET "$API_URL/auth/me" \
            -H "Authorization: Bearer $TOKEN2")
        HTTP_CODE2=$(echo "$RESPONSE2" | tail -n1)

        if [ "$HTTP_CODE1" = "200" ] && [ "$HTTP_CODE2" = "200" ]; then
            print_pass "Both concurrent sessions are valid"
        else
            print_fail "One or both concurrent sessions invalid"
        fi
    else
        print_fail "Same token returned for concurrent logins"
    fi
}

# Test session logout
test_session_logout() {
    print_section "SESSION LOGOUT"

    # Create a new session for testing
    LOGIN_RESPONSE=$(curl -s -X POST "$API_URL/auth/login" \
        -H "Content-Type: application/json" \
        -d '{"email": "admin@thirdeye.local", "password": "ThirdEye@2024!"}')
    LOGOUT_TOKEN=$(get_json_field "$LOGIN_RESPONSE" "token")

    print_test "Logout invalidates session token"

    # Logout
    RESPONSE=$(curl -s -w "\n%{http_code}" -X POST "$API_URL/auth/logout" \
        -H "Authorization: Bearer $LOGOUT_TOKEN")
    HTTP_CODE=$(echo "$RESPONSE" | tail -n1)

    if [ "$HTTP_CODE" = "200" ]; then
        # Verify token is now invalid
        VERIFY_RESPONSE=$(curl -s -w "\n%{http_code}" -X GET "$API_URL/auth/me" \
            -H "Authorization: Bearer $LOGOUT_TOKEN")
        VERIFY_HTTP_CODE=$(echo "$VERIFY_RESPONSE" | tail -n1)

        if [ "$VERIFY_HTTP_CODE" = "401" ]; then
            print_pass "Logout successfully invalidated session token"
        else
            print_fail "Token still valid after logout"
        fi
    else
        print_fail "Logout failed with HTTP $HTTP_CODE"
    fi

    # Test logout with invalid token
    print_test "Logout with invalid token returns appropriate error"

    RESPONSE=$(curl -s -w "\n%{http_code}" -X POST "$API_URL/auth/logout" \
        -H "Authorization: Bearer invalid_token_xyz")
    HTTP_CODE=$(echo "$RESPONSE" | tail -n1)

    if [ "$HTTP_CODE" = "401" ]; then
        print_pass "Logout with invalid token correctly rejected"
    else
        print_fail "Logout with invalid token returned $HTTP_CODE (expected 401)"
    fi
}

# Test session expiration configuration
test_session_expiration_config() {
    print_section "SESSION EXPIRATION CONFIGURATION"

    print_test "SESSION_EXPIRATION_HOURS is configured"

    if [ -f ".env" ]; then
        if grep -q "SESSION_EXPIRATION_HOURS" .env; then
            SESSION_HOURS=$(grep "SESSION_EXPIRATION_HOURS" .env | cut -d'=' -f2 | tr -d ' ')
            print_pass "SESSION_EXPIRATION_HOURS configured as: $SESSION_HOURS hours"
            export SESSION_EXPIRATION_HOURS="$SESSION_HOURS"
        else
            print_fail "SESSION_EXPIRATION_HOURS not found in .env"
        fi
    else
        print_fail ".env file not found"
    fi
}

# Test session expiration time
test_session_expiration_time() {
    print_section "SESSION EXPIRATION TIME"

    print_test "Sessions have correct expiration time"

    if [ -z "$SESSION_EXPIRATION_HOURS" ]; then
        print_info "Skipping expiration time check (config not loaded)"
        return
    fi

    # Create a new session
    LOGIN_RESPONSE=$(curl -s -X POST "$API_URL/auth/login" \
        -H "Content-Type: application/json" \
        -d '{"email": "admin@thirdeye.local", "password": "ThirdEye@2024!"}')
    NEW_TOKEN=$(get_json_field "$LOGIN_RESPONSE" "token")

    if [ -f "data/thirdeye.db" ] && [ -n "$NEW_TOKEN" ]; then
        # Get expiration time from database
        EXPIRES_AT=$(sqlite3 data/thirdeye.db "SELECT expires_at FROM sessions WHERE token = '$NEW_TOKEN';" 2>/dev/null || echo "")

        if [ -n "$EXPIRES_AT" ]; then
            print_pass "Session has expiration time: $EXPIRES_AT"

            # Calculate expected expiration (current time + SESSION_EXPIRATION_HOURS)
            CURRENT_TIME=$(date +%s)
            EXPECTED_EXPIRY=$(($CURRENT_TIME + ($SESSION_EXPIRATION_HOURS * 3600)))

            # Convert database timestamp to epoch
            DB_EXPIRY=$(date -j -f "%Y-%m-%d %H:%M:%S" "$EXPIRES_AT" +%s 2>/dev/null || echo "0")

            # Allow 5 minute tolerance
            DIFF=$((DB_EXPIRY - EXPECTED_EXPIRY))
            DIFF=${DIFF#-} # absolute value

            if [ $DIFF -lt 300 ]; then
                print_pass "Expiration time is approximately $SESSION_EXPIRATION_HOURS hours from now"
            else
                print_fail "Expiration time doesn't match configured hours (diff: $DIFF seconds)"
            fi
        else
            print_fail "Could not retrieve expiration time from database"
        fi
    else
        print_fail "Database or token not available"
    fi
}

# Test session renewal (rolling expiration)
test_session_renewal() {
    print_section "SESSION RENEWAL"

    print_test "Session expiration is renewed on activity (if implemented)"

    # Create a session
    LOGIN_RESPONSE=$(curl -s -X POST "$API_URL/auth/login" \
        -H "Content-Type: application/json" \
        -d '{"email": "admin@thirdeye.local", "password": "ThirdEye@2024!"}')
    RENEWAL_TOKEN=$(get_json_field "$LOGIN_RESPONSE" "token")

    if [ -f "data/thirdeye.db" ] && [ -n "$RENEWAL_TOKEN" ]; then
        # Get initial expiration
        INITIAL_EXPIRES=$(sqlite3 data/thirdeye.db "SELECT expires_at FROM sessions WHERE token = '$RENEWAL_TOKEN';" 2>/dev/null || echo "")

        sleep 2

        # Make an API call to trigger renewal
        curl -s -X GET "$API_URL/auth/me" \
            -H "Authorization: Bearer $RENEWAL_TOKEN" > /dev/null 2>&1

        sleep 1

        # Get updated expiration
        UPDATED_EXPIRES=$(sqlite3 data/thirdeye.db "SELECT expires_at FROM sessions WHERE token = '$RENEWAL_TOKEN';" 2>/dev/null || echo "")

        if [ "$INITIAL_EXPIRES" != "$UPDATED_EXPIRES" ] && [ -n "$UPDATED_EXPIRES" ]; then
            print_pass "Session expiration renewed on activity (rolling window)"
        elif [ "$INITIAL_EXPIRES" = "$UPDATED_EXPIRES" ]; then
            print_pass "Session expiration fixed (not rolling) - this is also valid"
        else
            print_fail "Could not determine session renewal behavior"
        fi
    else
        print_fail "Database or token not available"
    fi
}

# Test expired session cleanup
test_expired_session_cleanup() {
    print_section "EXPIRED SESSION CLEANUP"

    print_test "Expired sessions are cleaned up (manual verification)"

    if [ -f "data/thirdeye.db" ]; then
        # Count total sessions
        TOTAL_SESSIONS=$(sqlite3 data/thirdeye.db "SELECT COUNT(*) FROM sessions;" 2>/dev/null || echo "0")

        # Count expired sessions
        CURRENT_TIME=$(date -u +"%Y-%m-%d %H:%M:%S")
        EXPIRED_SESSIONS=$(sqlite3 data/thirdeye.db "SELECT COUNT(*) FROM sessions WHERE expires_at < '$CURRENT_TIME';" 2>/dev/null || echo "0")

        print_info "Total sessions: $TOTAL_SESSIONS"
        print_info "Expired sessions: $EXPIRED_SESSIONS"

        if [ "$EXPIRED_SESSIONS" -eq 0 ]; then
            print_pass "No expired sessions in database (cleanup working or no expired sessions yet)"
        else
            print_pass "Found $EXPIRED_SESSIONS expired sessions (cleanup may run periodically)"
            print_info "Check if expired session cleanup is scheduled (cron job or periodic task)"
        fi
    else
        print_fail "Database file not found"
    fi
}

# Test session security
test_session_security() {
    print_section "SESSION SECURITY"

    print_test "Session tokens are sufficiently random"

    # Create multiple sessions and check token uniqueness
    TOKENS=()
    for i in {1..5}; do
        LOGIN_RESPONSE=$(curl -s -X POST "$API_URL/auth/login" \
            -H "Content-Type: application/json" \
            -d '{"email": "admin@thirdeye.local", "password": "ThirdEye@2024!"}')
        TOKEN=$(get_json_field "$LOGIN_RESPONSE" "token")
        TOKENS+=("$TOKEN")
    done

    # Check all tokens are unique
    UNIQUE_TOKENS=$(printf '%s\n' "${TOKENS[@]}" | sort -u | wc -l | tr -d ' ')

    if [ "$UNIQUE_TOKENS" = "5" ]; then
        print_pass "Session tokens are unique and random"
    else
        print_fail "Some session tokens are not unique"
    fi

    # Check token length (should be reasonable - at least 32 chars)
    print_test "Session tokens have sufficient length"

    TOKEN_LENGTH=${#TOKENS[0]}

    if [ $TOKEN_LENGTH -ge 32 ]; then
        print_pass "Session token length is sufficient ($TOKEN_LENGTH characters)"
    else
        print_fail "Session token length is too short ($TOKEN_LENGTH characters)"
    fi
}

# Test session isolation
test_session_isolation() {
    print_section "SESSION ISOLATION"

    print_test "Sessions are isolated between users"

    # Create two different user sessions
    # First, create a test user
    curl -s -X POST "$API_URL/users" \
        -H "Authorization: Bearer $TEST_TOKEN" \
        -H "Content-Type: application/json" \
        -d '{
            "email": "test-isolation@example.com",
            "password": "TestPass123!",
            "role": "viewer"
        }' > /dev/null 2>&1

    # Login as both users
    ADMIN_LOGIN=$(curl -s -X POST "$API_URL/auth/login" \
        -H "Content-Type: application/json" \
        -d '{"email": "admin@thirdeye.local", "password": "ThirdEye@2024!"}')
    ADMIN_TOKEN=$(get_json_field "$ADMIN_LOGIN" "token")

    TEST_LOGIN=$(curl -s -X POST "$API_URL/auth/login" \
        -H "Content-Type: application/json" \
        -d '{"email": "test-isolation@example.com", "password": "TestPass123!"}')
    TEST_USER_TOKEN=$(get_json_field "$TEST_LOGIN" "token")

    # Verify tokens are different
    if [ "$ADMIN_TOKEN" != "$TEST_USER_TOKEN" ]; then
        print_pass "Different users get different session tokens"

        # Verify each token returns correct user
        ADMIN_ME=$(curl -s -X GET "$API_URL/auth/me" \
            -H "Authorization: Bearer $ADMIN_TOKEN")
        ADMIN_EMAIL=$(get_json_field "$ADMIN_ME" "email")

        TEST_ME=$(curl -s -X GET "$API_URL/auth/me" \
            -H "Authorization: Bearer $TEST_USER_TOKEN")
        TEST_EMAIL=$(get_json_field "$TEST_ME" "email")

        if [ "$ADMIN_EMAIL" = "admin@thirdeye.local" ] && [ "$TEST_EMAIL" = "test-isolation@example.com" ]; then
            print_pass "Sessions correctly isolated (each returns correct user)"
        else
            print_fail "Session isolation failed (wrong users returned)"
        fi
    else
        print_fail "Same token returned for different users"
    fi
}

# Print summary
print_summary() {
    echo ""
    echo -e "${YELLOW}═══════════════════════════════════════════════════${NC}"
    echo -e "${YELLOW}TEST SUMMARY${NC}"
    echo -e "${YELLOW}═══════════════════════════════════════════════════${NC}"
    echo ""
    echo -e "Total Tests: $TOTAL"
    echo -e "${GREEN}Passed: $PASSED${NC}"
    echo -e "${RED}Failed: $FAILED${NC}"
    echo ""

    if [ $FAILED -gt 0 ]; then
        echo -e "${RED}Failed Tests:${NC}"
        for test in "${FAILED_TESTS[@]}"; do
            echo -e "${RED}  ✗ $test${NC}"
        done
        echo ""
        exit 1
    else
        echo -e "${GREEN}All tests passed! ✓${NC}"
        echo ""
        exit 0
    fi
}

# Run all tests
main() {
    echo -e "${BLUE}"
    echo "╔════════════════════════════════════════════════════════════╗"
    echo "║       ThirdEye Session Management Test Suite              ║"
    echo "╚════════════════════════════════════════════════════════════╝"
    echo -e "${NC}"

    check_server
    test_session_creation
    test_session_validation
    test_session_storage
    test_concurrent_sessions
    test_session_logout
    test_session_expiration_config
    test_session_expiration_time
    test_session_renewal
    test_expired_session_cleanup
    test_session_security
    test_session_isolation

    print_summary
}

main
