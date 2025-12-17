#!/bin/bash

# ThirdEye Backend User Management API Tests
# Tests all user CRUD endpoints and role-based permissions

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

get_json_number() {
    echo "$1" | grep -o "\"$2\":[0-9]*" | cut -d':' -f2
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

# Login as superadmin
login_as_superadmin() {
    print_section "AUTHENTICATION SETUP"
    print_test "Login as superadmin"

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
        ROLE=$(get_json_field "$BODY" "role")

        if [ -n "$TOKEN" ]; then
            print_pass "Superadmin login successful (role: $ROLE)"
            export SUPERADMIN_TOKEN="$TOKEN"
        else
            print_fail "Login returned 200 but no token"
            exit 1
        fi
    else
        print_fail "Superadmin login failed with HTTP $HTTP_CODE"
        exit 1
    fi
}

# Test 1: Get All Users
test_get_all_users() {
    print_section "USER LISTING"
    print_test "GET /api/users - Get all users"

    RESPONSE=$(curl -s -w "\n%{http_code}" -X GET "$API_URL/users" \
        -H "Authorization: Bearer $SUPERADMIN_TOKEN")

    HTTP_CODE=$(echo "$RESPONSE" | tail -n1)
    BODY=$(echo "$RESPONSE" | head -n -1)

    if [ "$HTTP_CODE" = "200" ]; then
        # Check if response is an array with users
        if echo "$BODY" | grep -q "\"email\""; then
            print_pass "Successfully retrieved user list"
        else
            print_fail "Response returned 200 but no users in response"
        fi
    else
        print_fail "Get users failed with HTTP $HTTP_CODE"
    fi
}

# Test 2: Get All Users - Without Auth
test_get_all_users_no_auth() {
    print_test "GET /api/users - Without authentication"

    RESPONSE=$(curl -s -w "\n%{http_code}" -X GET "$API_URL/users")

    HTTP_CODE=$(echo "$RESPONSE" | tail -n1)

    if [ "$HTTP_CODE" = "401" ]; then
        print_pass "Unauthenticated request correctly rejected with 401"
    else
        print_fail "Unauthenticated request returned $HTTP_CODE (expected 401)"
    fi
}

# Test 3: Create User - Success
test_create_user_success() {
    print_section "USER CREATION"
    print_test "POST /api/users - Create new user"

    RESPONSE=$(curl -s -w "\n%{http_code}" -X POST "$API_URL/users" \
        -H "Authorization: Bearer $SUPERADMIN_TOKEN" \
        -H "Content-Type: application/json" \
        -d '{
            "email": "test-create@example.com",
            "password": "TestPassword123!",
            "role": "editor"
        }')

    HTTP_CODE=$(echo "$RESPONSE" | tail -n1)
    BODY=$(echo "$RESPONSE" | head -n -1)

    if [ "$HTTP_CODE" = "201" ]; then
        USER_ID=$(get_json_number "$BODY" "id")

        if [ -n "$USER_ID" ]; then
            print_pass "User created successfully with ID: $USER_ID"
            export TEST_USER_ID="$USER_ID"
        else
            print_fail "User creation returned 201 but no user ID"
        fi
    else
        print_fail "User creation failed with HTTP $HTTP_CODE"
        echo "Response: $BODY"
    fi
}

# Test 4: Create User - Duplicate Email
test_create_user_duplicate() {
    print_test "POST /api/users - Duplicate email"

    RESPONSE=$(curl -s -w "\n%{http_code}" -X POST "$API_URL/users" \
        -H "Authorization: Bearer $SUPERADMIN_TOKEN" \
        -H "Content-Type: application/json" \
        -d '{
            "email": "test-create@example.com",
            "password": "TestPassword123!",
            "role": "editor"
        }')

    HTTP_CODE=$(echo "$RESPONSE" | tail -n1)

    if [ "$HTTP_CODE" = "400" ] || [ "$HTTP_CODE" = "409" ]; then
        print_pass "Duplicate email correctly rejected with $HTTP_CODE"
    else
        print_fail "Duplicate email returned $HTTP_CODE (expected 400 or 409)"
    fi
}

# Test 5: Create User - Invalid Email
test_create_user_invalid_email() {
    print_test "POST /api/users - Invalid email format"

    RESPONSE=$(curl -s -w "\n%{http_code}" -X POST "$API_URL/users" \
        -H "Authorization: Bearer $SUPERADMIN_TOKEN" \
        -H "Content-Type: application/json" \
        -d '{
            "email": "not-an-email",
            "password": "TestPassword123!",
            "role": "editor"
        }')

    HTTP_CODE=$(echo "$RESPONSE" | tail -n1)

    if [ "$HTTP_CODE" = "400" ]; then
        print_pass "Invalid email correctly rejected with 400"
    else
        print_fail "Invalid email returned $HTTP_CODE (expected 400)"
    fi
}

# Test 6: Create User - Weak Password
test_create_user_weak_password() {
    print_test "POST /api/users - Weak password"

    RESPONSE=$(curl -s -w "\n%{http_code}" -X POST "$API_URL/users" \
        -H "Authorization: Bearer $SUPERADMIN_TOKEN" \
        -H "Content-Type: application/json" \
        -d '{
            "email": "test-weak@example.com",
            "password": "weak",
            "role": "editor"
        }')

    HTTP_CODE=$(echo "$RESPONSE" | tail -n1)

    if [ "$HTTP_CODE" = "400" ]; then
        print_pass "Weak password correctly rejected with 400"
    else
        print_fail "Weak password returned $HTTP_CODE (expected 400)"
    fi
}

# Test 7: Create User - Invalid Role
test_create_user_invalid_role() {
    print_test "POST /api/users - Invalid role"

    RESPONSE=$(curl -s -w "\n%{http_code}" -X POST "$API_URL/users" \
        -H "Authorization: Bearer $SUPERADMIN_TOKEN" \
        -H "Content-Type: application/json" \
        -d '{
            "email": "test-invalid-role@example.com",
            "password": "TestPassword123!",
            "role": "hacker"
        }')

    HTTP_CODE=$(echo "$RESPONSE" | tail -n1)

    if [ "$HTTP_CODE" = "400" ]; then
        print_pass "Invalid role correctly rejected with 400"
    else
        print_fail "Invalid role returned $HTTP_CODE (expected 400)"
    fi
}

# Test 8: Get User by ID
test_get_user_by_id() {
    print_section "USER RETRIEVAL"
    print_test "GET /api/users/:id - Get user by ID"

    if [ -z "$TEST_USER_ID" ]; then
        print_fail "No test user ID available (previous test failed)"
        return
    fi

    RESPONSE=$(curl -s -w "\n%{http_code}" -X GET "$API_URL/users/$TEST_USER_ID" \
        -H "Authorization: Bearer $SUPERADMIN_TOKEN")

    HTTP_CODE=$(echo "$RESPONSE" | tail -n1)
    BODY=$(echo "$RESPONSE" | head -n -1)

    if [ "$HTTP_CODE" = "200" ]; then
        EMAIL=$(get_json_field "$BODY" "email")

        if [ "$EMAIL" = "test-create@example.com" ]; then
            print_pass "Retrieved user by ID successfully"
        else
            print_fail "Retrieved user but wrong email: $EMAIL"
        fi
    else
        print_fail "Get user by ID failed with HTTP $HTTP_CODE"
    fi
}

# Test 9: Get User by ID - Non-existent
test_get_user_nonexistent() {
    print_test "GET /api/users/:id - Non-existent user"

    RESPONSE=$(curl -s -w "\n%{http_code}" -X GET "$API_URL/users/999999" \
        -H "Authorization: Bearer $SUPERADMIN_TOKEN")

    HTTP_CODE=$(echo "$RESPONSE" | tail -n1)

    if [ "$HTTP_CODE" = "404" ]; then
        print_pass "Non-existent user correctly returned 404"
    else
        print_fail "Non-existent user returned $HTTP_CODE (expected 404)"
    fi
}

# Test 10: Update User
test_update_user() {
    print_section "USER UPDATE"
    print_test "PUT /api/users/:id - Update user"

    if [ -z "$TEST_USER_ID" ]; then
        print_fail "No test user ID available (previous test failed)"
        return
    fi

    RESPONSE=$(curl -s -w "\n%{http_code}" -X PUT "$API_URL/users/$TEST_USER_ID" \
        -H "Authorization: Bearer $SUPERADMIN_TOKEN" \
        -H "Content-Type: application/json" \
        -d '{
            "email": "test-updated@example.com",
            "role": "admin",
            "active": true
        }')

    HTTP_CODE=$(echo "$RESPONSE" | tail -n1)
    BODY=$(echo "$RESPONSE" | head -n -1)

    if [ "$HTTP_CODE" = "200" ]; then
        # Verify the update
        VERIFY_RESPONSE=$(curl -s -w "\n%{http_code}" -X GET "$API_URL/users/$TEST_USER_ID" \
            -H "Authorization: Bearer $SUPERADMIN_TOKEN")

        VERIFY_BODY=$(echo "$VERIFY_RESPONSE" | head -n -1)
        EMAIL=$(get_json_field "$VERIFY_BODY" "email")
        ROLE=$(get_json_field "$VERIFY_BODY" "role")

        if [ "$EMAIL" = "test-updated@example.com" ] && [ "$ROLE" = "admin" ]; then
            print_pass "User updated successfully (email: $EMAIL, role: $ROLE)"
        else
            print_fail "User update returned 200 but data not updated correctly"
        fi
    else
        print_fail "User update failed with HTTP $HTTP_CODE"
    fi
}

# Test 11: Update User - Change Password
test_update_user_password() {
    print_test "PUT /api/users/:id - Update password"

    if [ -z "$TEST_USER_ID" ]; then
        print_fail "No test user ID available (previous test failed)"
        return
    fi

    RESPONSE=$(curl -s -w "\n%{http_code}" -X PUT "$API_URL/users/$TEST_USER_ID" \
        -H "Authorization: Bearer $SUPERADMIN_TOKEN" \
        -H "Content-Type: application/json" \
        -d '{
            "password": "NewTestPassword456!"
        }')

    HTTP_CODE=$(echo "$RESPONSE" | tail -n1)

    if [ "$HTTP_CODE" = "200" ]; then
        # Verify new password works
        LOGIN_RESPONSE=$(curl -s -w "\n%{http_code}" -X POST "$API_URL/auth/login" \
            -H "Content-Type: application/json" \
            -d '{
                "email": "test-updated@example.com",
                "password": "NewTestPassword456!"
            }')

        LOGIN_HTTP_CODE=$(echo "$LOGIN_RESPONSE" | tail -n1)

        if [ "$LOGIN_HTTP_CODE" = "200" ]; then
            print_pass "Password updated successfully and new password works"
        else
            print_fail "Password update returned 200 but new password doesn't work"
        fi
    else
        print_fail "Password update failed with HTTP $HTTP_CODE"
    fi
}

# Test 12: Toggle User Active Status
test_toggle_user_active() {
    print_test "PUT /api/users/:id - Toggle active status to false"

    if [ -z "$TEST_USER_ID" ]; then
        print_fail "No test user ID available (previous test failed)"
        return
    fi

    # Deactivate user
    RESPONSE=$(curl -s -w "\n%{http_code}" -X PUT "$API_URL/users/$TEST_USER_ID" \
        -H "Authorization: Bearer $SUPERADMIN_TOKEN" \
        -H "Content-Type: application/json" \
        -d '{
            "active": false
        }')

    HTTP_CODE=$(echo "$RESPONSE" | tail -n1)

    if [ "$HTTP_CODE" = "200" ]; then
        # Try to login with inactive user
        LOGIN_RESPONSE=$(curl -s -w "\n%{http_code}" -X POST "$API_URL/auth/login" \
            -H "Content-Type: application/json" \
            -d '{
                "email": "test-updated@example.com",
                "password": "NewTestPassword456!"
            }')

        LOGIN_HTTP_CODE=$(echo "$LOGIN_RESPONSE" | tail -n1)

        if [ "$LOGIN_HTTP_CODE" = "403" ] || [ "$LOGIN_HTTP_CODE" = "401" ]; then
            print_pass "Inactive user correctly cannot login"
        else
            print_fail "Inactive user was able to login with HTTP $LOGIN_HTTP_CODE"
        fi
    else
        print_fail "Toggle active status failed with HTTP $HTTP_CODE"
    fi
}

# Test 13: Delete User
test_delete_user() {
    print_section "USER DELETION"
    print_test "DELETE /api/users/:id - Delete user"

    if [ -z "$TEST_USER_ID" ]; then
        print_fail "No test user ID available (previous test failed)"
        return
    fi

    RESPONSE=$(curl -s -w "\n%{http_code}" -X DELETE "$API_URL/users/$TEST_USER_ID" \
        -H "Authorization: Bearer $SUPERADMIN_TOKEN")

    HTTP_CODE=$(echo "$RESPONSE" | tail -n1)

    if [ "$HTTP_CODE" = "200" ]; then
        # Verify user is deleted
        VERIFY_RESPONSE=$(curl -s -w "\n%{http_code}" -X GET "$API_URL/users/$TEST_USER_ID" \
            -H "Authorization: Bearer $SUPERADMIN_TOKEN")

        VERIFY_HTTP_CODE=$(echo "$VERIFY_RESPONSE" | tail -n1)

        if [ "$VERIFY_HTTP_CODE" = "404" ]; then
            print_pass "User deleted successfully and no longer exists"
        else
            print_fail "User deletion returned 200 but user still exists"
        fi
    else
        print_fail "User deletion failed with HTTP $HTTP_CODE"
    fi
}

# Test 14: Delete User - Non-existent
test_delete_user_nonexistent() {
    print_test "DELETE /api/users/:id - Non-existent user"

    RESPONSE=$(curl -s -w "\n%{http_code}" -X DELETE "$API_URL/users/999999" \
        -H "Authorization: Bearer $SUPERADMIN_TOKEN")

    HTTP_CODE=$(echo "$RESPONSE" | tail -n1)

    if [ "$HTTP_CODE" = "404" ]; then
        print_pass "Delete non-existent user correctly returned 404"
    else
        print_fail "Delete non-existent user returned $HTTP_CODE (expected 404)"
    fi
}

# Test 15: Create User as Viewer (should fail)
test_create_user_as_viewer() {
    print_section "PERMISSION TESTS"
    print_test "POST /api/users - Create user as viewer (should fail)"

    # First create a viewer account
    CREATE_RESPONSE=$(curl -s -w "\n%{http_code}" -X POST "$API_URL/users" \
        -H "Authorization: Bearer $SUPERADMIN_TOKEN" \
        -H "Content-Type: application/json" \
        -d '{
            "email": "test-viewer@example.com",
            "password": "ViewerPassword123!",
            "role": "viewer"
        }')

    # Login as viewer
    LOGIN_RESPONSE=$(curl -s -w "\n%{http_code}" -X POST "$API_URL/auth/login" \
        -H "Content-Type: application/json" \
        -d '{
            "email": "test-viewer@example.com",
            "password": "ViewerPassword123!"
        }')

    VIEWER_TOKEN=$(echo "$LOGIN_RESPONSE" | head -n -1 | grep -o '"token":"[^"]*"' | cut -d'"' -f4)

    if [ -z "$VIEWER_TOKEN" ]; then
        print_fail "Could not get viewer token"
        return
    fi

    # Try to create user as viewer
    RESPONSE=$(curl -s -w "\n%{http_code}" -X POST "$API_URL/users" \
        -H "Authorization: Bearer $VIEWER_TOKEN" \
        -H "Content-Type: application/json" \
        -d '{
            "email": "should-not-exist@example.com",
            "password": "TestPassword123!",
            "role": "editor"
        }')

    HTTP_CODE=$(echo "$RESPONSE" | tail -n1)

    if [ "$HTTP_CODE" = "403" ]; then
        print_pass "Viewer correctly forbidden from creating users (403)"
    else
        print_fail "Viewer returned $HTTP_CODE (expected 403)"
    fi
}

# Test 16: Auth Type Display (Okta vs Local)
test_auth_type_display() {
    print_section "AUTH TYPE DETECTION"
    print_test "GET /api/users - Verify auth_type field"

    RESPONSE=$(curl -s -w "\n%{http_code}" -X GET "$API_URL/users" \
        -H "Authorization: Bearer $SUPERADMIN_TOKEN")

    HTTP_CODE=$(echo "$RESPONSE" | tail -n1)
    BODY=$(echo "$RESPONSE" | head -n -1)

    if [ "$HTTP_CODE" = "200" ]; then
        # Check if auth_type field exists
        if echo "$BODY" | grep -q "\"auth_type\""; then
            print_pass "auth_type field present in user list"
        else
            print_fail "auth_type field missing from user list"
        fi
    else
        print_fail "Get users failed with HTTP $HTTP_CODE"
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
    echo "║      ThirdEye User Management API Test Suite              ║"
    echo "╚════════════════════════════════════════════════════════════╝"
    echo -e "${NC}"

    check_server
    login_as_superadmin
    test_get_all_users
    test_get_all_users_no_auth
    test_create_user_success
    test_create_user_duplicate
    test_create_user_invalid_email
    test_create_user_weak_password
    test_create_user_invalid_role
    test_get_user_by_id
    test_get_user_nonexistent
    test_update_user
    test_update_user_password
    test_toggle_user_active
    test_delete_user
    test_delete_user_nonexistent
    test_create_user_as_viewer
    test_auth_type_display

    print_summary
}

main
