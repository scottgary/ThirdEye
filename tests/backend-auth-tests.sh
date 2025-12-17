#!/bin/bash

# ThirdEye Backend Authentication API Tests
# Tests all authentication endpoints and flows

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

# Test 1: Health Check
test_health_check() {
    print_section "BASIC CONNECTIVITY"
    print_test "GET / - Health check"

    RESPONSE=$(curl -s -w "\n%{http_code}" "$BASE_URL/")
    HTTP_CODE=$(echo "$RESPONSE" | tail -n1)

    if [ "$HTTP_CODE" = "200" ]; then
        print_pass "Health check returned 200"
    else
        print_fail "Health check returned $HTTP_CODE (expected 200)"
    fi
}

# Test 2: Basic Auth - Login Success
test_basic_login_success() {
    print_section "BASIC AUTHENTICATION - LOGIN"
    print_test "POST /api/auth/login - Valid credentials"

    RESPONSE=$(curl -s -w "\n%{http_code}" -X POST "$API_URL/auth/login" \
        -H "Content-Type: application/json" \
        -d '{
            "email": "admin@thirdeye.local",
            "password": "ThirdEye@2024!"
        }')

    HTTP_CODE=$(echo "$RESPONSE" | tail -n1)
    BODY=$(echo "$RESPONSE" | head -n -1)

    if [ "$HTTP_CODE" = "200" ]; then
        # Extract token
        TOKEN=$(get_json_field "$BODY" "token")

        if [ -n "$TOKEN" ]; then
            print_pass "Login successful with token"
            export VALID_TOKEN="$TOKEN"
            export ADMIN_EMAIL="admin@thirdeye.local"
        else
            print_fail "Login returned 200 but no token in response"
        fi
    else
        print_fail "Login failed with HTTP $HTTP_CODE"
        echo "Response: $BODY"
    fi
}

# Test 3: Basic Auth - Login with Invalid Password
test_basic_login_invalid_password() {
    print_test "POST /api/auth/login - Invalid password"

    RESPONSE=$(curl -s -w "\n%{http_code}" -X POST "$API_URL/auth/login" \
        -H "Content-Type: application/json" \
        -d '{
            "email": "admin@thirdeye.local",
            "password": "WrongPassword123!"
        }')

    HTTP_CODE=$(echo "$RESPONSE" | tail -n1)

    if [ "$HTTP_CODE" = "401" ]; then
        print_pass "Invalid password correctly rejected with 401"
    else
        print_fail "Invalid password returned $HTTP_CODE (expected 401)"
    fi
}

# Test 4: Basic Auth - Login with Non-existent User
test_basic_login_nonexistent_user() {
    print_test "POST /api/auth/login - Non-existent user"

    RESPONSE=$(curl -s -w "\n%{http_code}" -X POST "$API_URL/auth/login" \
        -H "Content-Type: application/json" \
        -d '{
            "email": "nonexistent@example.com",
            "password": "SomePassword123!"
        }')

    HTTP_CODE=$(echo "$RESPONSE" | tail -n1)

    if [ "$HTTP_CODE" = "401" ]; then
        print_pass "Non-existent user correctly rejected with 401"
    else
        print_fail "Non-existent user returned $HTTP_CODE (expected 401)"
    fi
}

# Test 5: Basic Auth - Login with Missing Fields
test_basic_login_missing_fields() {
    print_test "POST /api/auth/login - Missing email field"

    RESPONSE=$(curl -s -w "\n%{http_code}" -X POST "$API_URL/auth/login" \
        -H "Content-Type: application/json" \
        -d '{
            "password": "SomePassword123!"
        }')

    HTTP_CODE=$(echo "$RESPONSE" | tail -n1)

    if [ "$HTTP_CODE" = "400" ]; then
        print_pass "Missing email correctly rejected with 400"
    else
        print_fail "Missing email returned $HTTP_CODE (expected 400)"
    fi
}

# Test 6: Get Current User with Valid Token
test_get_current_user() {
    print_section "AUTHENTICATION VERIFICATION"
    print_test "GET /api/auth/me - With valid token"

    if [ -z "$VALID_TOKEN" ]; then
        print_fail "No valid token available (previous test failed)"
        return
    fi

    RESPONSE=$(curl -s -w "\n%{http_code}" -X GET "$API_URL/auth/me" \
        -H "Authorization: Bearer $VALID_TOKEN")

    HTTP_CODE=$(echo "$RESPONSE" | tail -n1)
    BODY=$(echo "$RESPONSE" | head -n -1)

    if [ "$HTTP_CODE" = "200" ]; then
        EMAIL=$(get_json_field "$BODY" "email")
        ROLE=$(get_json_field "$BODY" "role")

        if [ "$EMAIL" = "admin@thirdeye.local" ]; then
            print_pass "Get current user returned correct email: $EMAIL (role: $ROLE)"
        else
            print_fail "Get current user returned wrong email: $EMAIL"
        fi
    else
        print_fail "Get current user failed with HTTP $HTTP_CODE"
    fi
}

# Test 7: Get Current User with Invalid Token
test_get_current_user_invalid_token() {
    print_test "GET /api/auth/me - With invalid token"

    RESPONSE=$(curl -s -w "\n%{http_code}" -X GET "$API_URL/auth/me" \
        -H "Authorization: Bearer invalid_token_12345")

    HTTP_CODE=$(echo "$RESPONSE" | tail -n1)

    if [ "$HTTP_CODE" = "401" ]; then
        print_pass "Invalid token correctly rejected with 401"
    else
        print_fail "Invalid token returned $HTTP_CODE (expected 401)"
    fi
}

# Test 8: Get Current User without Token
test_get_current_user_no_token() {
    print_test "GET /api/auth/me - Without token"

    RESPONSE=$(curl -s -w "\n%{http_code}" -X GET "$API_URL/auth/me")

    HTTP_CODE=$(echo "$RESPONSE" | tail -n1)

    if [ "$HTTP_CODE" = "401" ]; then
        print_pass "Missing token correctly rejected with 401"
    else
        print_fail "Missing token returned $HTTP_CODE (expected 401)"
    fi
}

# Test 9: Change Password - Success
test_change_password_success() {
    print_section "PASSWORD MANAGEMENT"
    print_test "POST /api/auth/change-password - Valid password change"

    if [ -z "$VALID_TOKEN" ]; then
        print_fail "No valid token available (previous test failed)"
        return
    fi

    # First login to create a test user
    CREATE_RESPONSE=$(curl -s -w "\n%{http_code}" -X POST "$API_URL/users" \
        -H "Authorization: Bearer $VALID_TOKEN" \
        -H "Content-Type: application/json" \
        -d '{
            "email": "test-password@example.com",
            "password": "OldPassword123!",
            "role": "viewer"
        }')

    CREATE_HTTP_CODE=$(echo "$CREATE_RESPONSE" | tail -n1)

    if [ "$CREATE_HTTP_CODE" != "201" ]; then
        # User might already exist, try to login instead
        LOGIN_RESPONSE=$(curl -s -w "\n%{http_code}" -X POST "$API_URL/auth/login" \
            -H "Content-Type: application/json" \
            -d '{
                "email": "test-password@example.com",
                "password": "OldPassword123!"
            }')

        TEST_TOKEN=$(echo "$LOGIN_RESPONSE" | head -n -1 | grep -o '"token":"[^"]*"' | cut -d'"' -f4)
    else
        # Login with new user
        LOGIN_RESPONSE=$(curl -s -w "\n%{http_code}" -X POST "$API_URL/auth/login" \
            -H "Content-Type: application/json" \
            -d '{
                "email": "test-password@example.com",
                "password": "OldPassword123!"
            }')

        TEST_TOKEN=$(echo "$LOGIN_RESPONSE" | head -n -1 | grep -o '"token":"[^"]*"' | cut -d'"' -f4)
    fi

    if [ -z "$TEST_TOKEN" ]; then
        print_fail "Could not get test user token"
        return
    fi

    # Try to change password
    RESPONSE=$(curl -s -w "\n%{http_code}" -X POST "$API_URL/auth/change-password" \
        -H "Authorization: Bearer $TEST_TOKEN" \
        -H "Content-Type: application/json" \
        -d '{
            "currentPassword": "OldPassword123!",
            "newPassword": "NewPassword456!"
        }')

    HTTP_CODE=$(echo "$RESPONSE" | tail -n1)

    if [ "$HTTP_CODE" = "200" ]; then
        # Verify we can login with new password
        VERIFY_RESPONSE=$(curl -s -w "\n%{http_code}" -X POST "$API_URL/auth/login" \
            -H "Content-Type: application/json" \
            -d '{
                "email": "test-password@example.com",
                "password": "NewPassword456!"
            }')

        VERIFY_HTTP_CODE=$(echo "$VERIFY_RESPONSE" | tail -n1)

        if [ "$VERIFY_HTTP_CODE" = "200" ]; then
            print_pass "Password changed successfully and new password works"
        else
            print_fail "Password change returned 200 but new password doesn't work"
        fi
    else
        print_fail "Password change failed with HTTP $HTTP_CODE"
    fi
}

# Test 10: Change Password - Wrong Current Password
test_change_password_wrong_current() {
    print_test "POST /api/auth/change-password - Wrong current password"

    if [ -z "$VALID_TOKEN" ]; then
        print_fail "No valid token available (previous test failed)"
        return
    fi

    RESPONSE=$(curl -s -w "\n%{http_code}" -X POST "$API_URL/auth/change-password" \
        -H "Authorization: Bearer $VALID_TOKEN" \
        -H "Content-Type: application/json" \
        -d '{
            "currentPassword": "WrongPassword123!",
            "newPassword": "NewPassword456!"
        }')

    HTTP_CODE=$(echo "$RESPONSE" | tail -n1)

    if [ "$HTTP_CODE" = "401" ]; then
        print_pass "Wrong current password correctly rejected with 401"
    else
        print_fail "Wrong current password returned $HTTP_CODE (expected 401)"
    fi
}

# Test 11: Change Password - Weak New Password
test_change_password_weak() {
    print_test "POST /api/auth/change-password - Weak new password"

    if [ -z "$VALID_TOKEN" ]; then
        print_fail "No valid token available (previous test failed)"
        return
    fi

    RESPONSE=$(curl -s -w "\n%{http_code}" -X POST "$API_URL/auth/change-password" \
        -H "Authorization: Bearer $VALID_TOKEN" \
        -H "Content-Type: application/json" \
        -d '{
            "currentPassword": "ThirdEye@2024!",
            "newPassword": "weak"
        }')

    HTTP_CODE=$(echo "$RESPONSE" | tail -n1)

    if [ "$HTTP_CODE" = "400" ]; then
        print_pass "Weak password correctly rejected with 400"
    else
        print_fail "Weak password returned $HTTP_CODE (expected 400)"
    fi
}

# Test 12: Logout
test_logout() {
    print_section "SESSION MANAGEMENT"
    print_test "POST /api/auth/logout - Valid token"

    if [ -z "$VALID_TOKEN" ]; then
        print_fail "No valid token available (previous test failed)"
        return
    fi

    RESPONSE=$(curl -s -w "\n%{http_code}" -X POST "$API_URL/auth/logout" \
        -H "Authorization: Bearer $VALID_TOKEN")

    HTTP_CODE=$(echo "$RESPONSE" | tail -n1)

    if [ "$HTTP_CODE" = "200" ]; then
        # Verify token is now invalid
        VERIFY_RESPONSE=$(curl -s -w "\n%{http_code}" -X GET "$API_URL/auth/me" \
            -H "Authorization: Bearer $VALID_TOKEN")

        VERIFY_HTTP_CODE=$(echo "$VERIFY_RESPONSE" | tail -n1)

        if [ "$VERIFY_HTTP_CODE" = "401" ]; then
            print_pass "Logout successful, token invalidated"
        else
            print_fail "Logout returned 200 but token still valid"
        fi
    else
        print_fail "Logout failed with HTTP $HTTP_CODE"
    fi
}

# Test 13: Re-login after logout (for subsequent tests)
test_relogin() {
    print_test "POST /api/auth/login - Re-login after logout"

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

        if [ -n "$TOKEN" ]; then
            print_pass "Re-login successful"
            export VALID_TOKEN="$TOKEN"
        else
            print_fail "Re-login returned 200 but no token"
        fi
    else
        print_fail "Re-login failed with HTTP $HTTP_CODE"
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
    echo "║     ThirdEye Backend Authentication API Test Suite        ║"
    echo "╚════════════════════════════════════════════════════════════╝"
    echo -e "${NC}"

    check_server
    test_health_check
    test_basic_login_success
    test_basic_login_invalid_password
    test_basic_login_nonexistent_user
    test_basic_login_missing_fields
    test_get_current_user
    test_get_current_user_invalid_token
    test_get_current_user_no_token
    test_change_password_success
    test_change_password_wrong_current
    test_change_password_weak
    test_logout
    test_relogin

    print_summary
}

main
