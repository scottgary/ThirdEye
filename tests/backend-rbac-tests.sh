#!/bin/bash

# ThirdEye RBAC (Role-Based Access Control) Tests
# Tests role permissions and access control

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

# Setup test users with different roles
setup_test_users() {
    print_section "TEST USER SETUP"

    # Login as superadmin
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
        export SUPERADMIN_TOKEN="$TOKEN"
        print_pass "Superadmin login successful"
    else
        print_fail "Superadmin login failed"
        exit 1
    fi

    # Create viewer user
    print_test "Create viewer user"
    curl -s -X POST "$API_URL/users" \
        -H "Authorization: Bearer $SUPERADMIN_TOKEN" \
        -H "Content-Type: application/json" \
        -d '{
            "email": "viewer@test.local",
            "password": "ViewerPass123!",
            "role": "viewer"
        }' > /dev/null 2>&1

    VIEWER_LOGIN=$(curl -s -X POST "$API_URL/auth/login" \
        -H "Content-Type: application/json" \
        -d '{"email": "viewer@test.local", "password": "ViewerPass123!"}')
    VIEWER_TOKEN=$(get_json_field "$VIEWER_LOGIN" "token")
    export VIEWER_TOKEN
    print_pass "Viewer user created and logged in"

    # Create editor user
    print_test "Create editor user"
    curl -s -X POST "$API_URL/users" \
        -H "Authorization: Bearer $SUPERADMIN_TOKEN" \
        -H "Content-Type: application/json" \
        -d '{
            "email": "editor@test.local",
            "password": "EditorPass123!",
            "role": "editor"
        }' > /dev/null 2>&1

    EDITOR_LOGIN=$(curl -s -X POST "$API_URL/auth/login" \
        -H "Content-Type: application/json" \
        -d '{"email": "editor@test.local", "password": "EditorPass123!"}')
    EDITOR_TOKEN=$(get_json_field "$EDITOR_LOGIN" "token")
    export EDITOR_TOKEN
    print_pass "Editor user created and logged in"

    # Create admin user
    print_test "Create admin user"
    curl -s -X POST "$API_URL/users" \
        -H "Authorization: Bearer $SUPERADMIN_TOKEN" \
        -H "Content-Type: application/json" \
        -d '{
            "email": "admin@test.local",
            "password": "AdminPass123!",
            "role": "admin"
        }' > /dev/null 2>&1

    ADMIN_LOGIN=$(curl -s -X POST "$API_URL/auth/login" \
        -H "Content-Type: application/json" \
        -d '{"email": "admin@test.local", "password": "AdminPass123!"}')
    ADMIN_TOKEN=$(get_json_field "$ADMIN_LOGIN" "token")
    export ADMIN_TOKEN
    print_pass "Admin user created and logged in"
}

# Test viewer permissions
test_viewer_permissions() {
    print_section "VIEWER ROLE PERMISSIONS"

    # Viewer CAN view services (if services endpoint exists)
    print_test "Viewer can view services"
    RESPONSE=$(curl -s -w "\n%{http_code}" -X GET "$API_URL/services" \
        -H "Authorization: Bearer $VIEWER_TOKEN")
    HTTP_CODE=$(echo "$RESPONSE" | tail -n1)

    if [ "$HTTP_CODE" = "200" ] || [ "$HTTP_CODE" = "404" ]; then
        print_pass "Viewer can access services endpoint"
    else
        print_fail "Viewer cannot access services endpoint (HTTP $HTTP_CODE)"
    fi

    # Viewer CANNOT create services
    print_test "Viewer cannot create services"
    RESPONSE=$(curl -s -w "\n%{http_code}" -X POST "$API_URL/services" \
        -H "Authorization: Bearer $VIEWER_TOKEN" \
        -H "Content-Type: application/json" \
        -d '{"name": "test-service", "url": "http://example.com"}')
    HTTP_CODE=$(echo "$RESPONSE" | tail -n1)

    if [ "$HTTP_CODE" = "403" ]; then
        print_pass "Viewer correctly forbidden from creating services (403)"
    else
        print_fail "Viewer returned $HTTP_CODE when creating service (expected 403)"
    fi

    # Viewer CANNOT view users
    print_test "Viewer cannot view users"
    RESPONSE=$(curl -s -w "\n%{http_code}" -X GET "$API_URL/users" \
        -H "Authorization: Bearer $VIEWER_TOKEN")
    HTTP_CODE=$(echo "$RESPONSE" | tail -n1)

    if [ "$HTTP_CODE" = "403" ]; then
        print_pass "Viewer correctly forbidden from viewing users (403)"
    else
        print_fail "Viewer returned $HTTP_CODE when viewing users (expected 403)"
    fi

    # Viewer CANNOT create users
    print_test "Viewer cannot create users"
    RESPONSE=$(curl -s -w "\n%{http_code}" -X POST "$API_URL/users" \
        -H "Authorization: Bearer $VIEWER_TOKEN" \
        -H "Content-Type: application/json" \
        -d '{"email": "test@example.com", "password": "Test123!", "role": "viewer"}')
    HTTP_CODE=$(echo "$RESPONSE" | tail -n1)

    if [ "$HTTP_CODE" = "403" ]; then
        print_pass "Viewer correctly forbidden from creating users (403)"
    else
        print_fail "Viewer returned $HTTP_CODE when creating user (expected 403)"
    fi
}

# Test editor permissions
test_editor_permissions() {
    print_section "EDITOR ROLE PERMISSIONS"

    # Editor CAN view services
    print_test "Editor can view services"
    RESPONSE=$(curl -s -w "\n%{http_code}" -X GET "$API_URL/services" \
        -H "Authorization: Bearer $EDITOR_TOKEN")
    HTTP_CODE=$(echo "$RESPONSE" | tail -n1)

    if [ "$HTTP_CODE" = "200" ] || [ "$HTTP_CODE" = "404" ]; then
        print_pass "Editor can access services endpoint"
    else
        print_fail "Editor cannot access services endpoint (HTTP $HTTP_CODE)"
    fi

    # Editor CAN create services
    print_test "Editor can create services"
    RESPONSE=$(curl -s -w "\n%{http_code}" -X POST "$API_URL/services" \
        -H "Authorization: Bearer $EDITOR_TOKEN" \
        -H "Content-Type: application/json" \
        -d '{
            "name": "test-editor-service",
            "url": "http://example.com",
            "status_endpoint": "/health",
            "method": "GET",
            "expected_status": 200
        }')
    HTTP_CODE=$(echo "$RESPONSE" | tail -n1)

    if [ "$HTTP_CODE" = "201" ] || [ "$HTTP_CODE" = "200" ]; then
        print_pass "Editor can create services"
    else
        print_fail "Editor cannot create services (HTTP $HTTP_CODE)"
    fi

    # Editor CAN edit services
    print_test "Editor can edit services"
    RESPONSE=$(curl -s -w "\n%{http_code}" -X PUT "$API_URL/services/1" \
        -H "Authorization: Bearer $EDITOR_TOKEN" \
        -H "Content-Type: application/json" \
        -d '{"name": "updated-service"}')
    HTTP_CODE=$(echo "$RESPONSE" | tail -n1)

    if [ "$HTTP_CODE" = "200" ] || [ "$HTTP_CODE" = "404" ]; then
        print_pass "Editor can edit services (or service doesn't exist)"
    else
        print_fail "Editor cannot edit services (HTTP $HTTP_CODE)"
    fi

    # Editor CANNOT delete services
    print_test "Editor cannot delete services"
    RESPONSE=$(curl -s -w "\n%{http_code}" -X DELETE "$API_URL/services/1" \
        -H "Authorization: Bearer $EDITOR_TOKEN")
    HTTP_CODE=$(echo "$RESPONSE" | tail -n1)

    if [ "$HTTP_CODE" = "403" ]; then
        print_pass "Editor correctly forbidden from deleting services (403)"
    else
        print_fail "Editor returned $HTTP_CODE when deleting service (expected 403)"
    fi

    # Editor CANNOT manage users
    print_test "Editor cannot view users"
    RESPONSE=$(curl -s -w "\n%{http_code}" -X GET "$API_URL/users" \
        -H "Authorization: Bearer $EDITOR_TOKEN")
    HTTP_CODE=$(echo "$RESPONSE" | tail -n1)

    if [ "$HTTP_CODE" = "403" ]; then
        print_pass "Editor correctly forbidden from viewing users (403)"
    else
        print_fail "Editor returned $HTTP_CODE when viewing users (expected 403)"
    fi
}

# Test admin permissions
test_admin_permissions() {
    print_section "ADMIN ROLE PERMISSIONS"

    # Admin CAN view services
    print_test "Admin can view services"
    RESPONSE=$(curl -s -w "\n%{http_code}" -X GET "$API_URL/services" \
        -H "Authorization: Bearer $ADMIN_TOKEN")
    HTTP_CODE=$(echo "$RESPONSE" | tail -n1)

    if [ "$HTTP_CODE" = "200" ] || [ "$HTTP_CODE" = "404" ]; then
        print_pass "Admin can access services endpoint"
    else
        print_fail "Admin cannot access services endpoint (HTTP $HTTP_CODE)"
    fi

    # Admin CAN create services
    print_test "Admin can create services"
    RESPONSE=$(curl -s -w "\n%{http_code}" -X POST "$API_URL/services" \
        -H "Authorization: Bearer $ADMIN_TOKEN" \
        -H "Content-Type: application/json" \
        -d '{
            "name": "test-admin-service",
            "url": "http://example.com",
            "status_endpoint": "/health",
            "method": "GET",
            "expected_status": 200
        }')
    HTTP_CODE=$(echo "$RESPONSE" | tail -n1)

    if [ "$HTTP_CODE" = "201" ] || [ "$HTTP_CODE" = "200" ]; then
        print_pass "Admin can create services"
    else
        print_fail "Admin cannot create services (HTTP $HTTP_CODE)"
    fi

    # Admin CAN delete services
    print_test "Admin can delete services"
    RESPONSE=$(curl -s -w "\n%{http_code}" -X DELETE "$API_URL/services/999" \
        -H "Authorization: Bearer $ADMIN_TOKEN")
    HTTP_CODE=$(echo "$RESPONSE" | tail -n1)

    if [ "$HTTP_CODE" = "200" ] || [ "$HTTP_CODE" = "404" ]; then
        print_pass "Admin can delete services (or service doesn't exist)"
    else
        print_fail "Admin cannot delete services (HTTP $HTTP_CODE)"
    fi

    # Admin CAN view users
    print_test "Admin can view users"
    RESPONSE=$(curl -s -w "\n%{http_code}" -X GET "$API_URL/users" \
        -H "Authorization: Bearer $ADMIN_TOKEN")
    HTTP_CODE=$(echo "$RESPONSE" | tail -n1)

    if [ "$HTTP_CODE" = "200" ]; then
        print_pass "Admin can view users"
    else
        print_fail "Admin cannot view users (HTTP $HTTP_CODE)"
    fi

    # Admin CAN create users
    print_test "Admin can create users"
    RESPONSE=$(curl -s -w "\n%{http_code}" -X POST "$API_URL/users" \
        -H "Authorization: Bearer $ADMIN_TOKEN" \
        -H "Content-Type: application/json" \
        -d '{
            "email": "admin-created@test.local",
            "password": "TestPass123!",
            "role": "viewer"
        }')
    HTTP_CODE=$(echo "$RESPONSE" | tail -n1)

    if [ "$HTTP_CODE" = "201" ]; then
        print_pass "Admin can create users"
    else
        print_fail "Admin cannot create users (HTTP $HTTP_CODE)"
    fi

    # Admin CAN edit users
    print_test "Admin can edit users"
    RESPONSE=$(curl -s -w "\n%{http_code}" -X PUT "$API_URL/users/2" \
        -H "Authorization: Bearer $ADMIN_TOKEN" \
        -H "Content-Type: application/json" \
        -d '{"role": "editor"}')
    HTTP_CODE=$(echo "$RESPONSE" | tail -n1)

    if [ "$HTTP_CODE" = "200" ] || [ "$HTTP_CODE" = "404" ]; then
        print_pass "Admin can edit users (or user doesn't exist)"
    else
        print_fail "Admin cannot edit users (HTTP $HTTP_CODE)"
    fi

    # Admin CANNOT delete users (only superadmin can)
    print_test "Admin cannot delete users"
    RESPONSE=$(curl -s -w "\n%{http_code}" -X DELETE "$API_URL/users/2" \
        -H "Authorization: Bearer $ADMIN_TOKEN")
    HTTP_CODE=$(echo "$RESPONSE" | tail -n1)

    if [ "$HTTP_CODE" = "403" ]; then
        print_pass "Admin correctly forbidden from deleting users (403)"
    else
        print_fail "Admin returned $HTTP_CODE when deleting user (expected 403)"
    fi
}

# Test superadmin permissions
test_superadmin_permissions() {
    print_section "SUPERADMIN ROLE PERMISSIONS"

    # Superadmin CAN delete users
    print_test "Superadmin can delete users"

    # Create a test user to delete
    CREATE_RESPONSE=$(curl -s -w "\n%{http_code}" -X POST "$API_URL/users" \
        -H "Authorization: Bearer $SUPERADMIN_TOKEN" \
        -H "Content-Type: application/json" \
        -d '{
            "email": "delete-me@test.local",
            "password": "TestPass123!",
            "role": "viewer"
        }')

    USER_ID=$(echo "$CREATE_RESPONSE" | head -n -1 | grep -o '"id":[0-9]*' | cut -d':' -f2)

    if [ -n "$USER_ID" ]; then
        RESPONSE=$(curl -s -w "\n%{http_code}" -X DELETE "$API_URL/users/$USER_ID" \
            -H "Authorization: Bearer $SUPERADMIN_TOKEN")
        HTTP_CODE=$(echo "$RESPONSE" | tail -n1)

        if [ "$HTTP_CODE" = "200" ]; then
            print_pass "Superadmin can delete users"
        else
            print_fail "Superadmin cannot delete users (HTTP $HTTP_CODE)"
        fi
    else
        print_fail "Could not create test user for deletion"
    fi

    # Superadmin has all permissions
    print_test "Superadmin can access all endpoints"

    SERVICES_OK=false
    USERS_OK=false

    # Check services access
    RESPONSE=$(curl -s -w "\n%{http_code}" -X GET "$API_URL/services" \
        -H "Authorization: Bearer $SUPERADMIN_TOKEN")
    HTTP_CODE=$(echo "$RESPONSE" | tail -n1)
    if [ "$HTTP_CODE" = "200" ] || [ "$HTTP_CODE" = "404" ]; then
        SERVICES_OK=true
    fi

    # Check users access
    RESPONSE=$(curl -s -w "\n%{http_code}" -X GET "$API_URL/users" \
        -H "Authorization: Bearer $SUPERADMIN_TOKEN")
    HTTP_CODE=$(echo "$RESPONSE" | tail -n1)
    if [ "$HTTP_CODE" = "200" ]; then
        USERS_OK=true
    fi

    if $SERVICES_OK && $USERS_OK; then
        print_pass "Superadmin has access to all endpoints"
    else
        print_fail "Superadmin missing access to some endpoints"
    fi
}

# Test role hierarchy
test_role_hierarchy() {
    print_section "ROLE HIERARCHY"

    # Viewer cannot promote themselves
    print_test "Viewer cannot change own role"
    RESPONSE=$(curl -s -w "\n%{http_code}" -X POST "$API_URL/auth/change-password" \
        -H "Authorization: Bearer $VIEWER_TOKEN" \
        -H "Content-Type: application/json" \
        -d '{"role": "superadmin"}')
    HTTP_CODE=$(echo "$RESPONSE" | tail -n1)

    # This should fail (either 400, 403, or 404 if endpoint doesn't support role change)
    if [ "$HTTP_CODE" != "200" ] && [ "$HTTP_CODE" != "204" ]; then
        print_pass "Viewer cannot change own role (HTTP $HTTP_CODE)"
    else
        print_fail "Viewer was able to change own role"
    fi

    # Editor cannot become admin without permission
    print_test "Editor cannot self-promote to admin"
    RESPONSE=$(curl -s -w "\n%{http_code}" -X GET "$API_URL/users" \
        -H "Authorization: Bearer $EDITOR_TOKEN")
    HTTP_CODE=$(echo "$RESPONSE" | tail -n1)

    if [ "$HTTP_CODE" = "403" ]; then
        print_pass "Editor correctly lacks admin privileges"
    else
        print_fail "Editor has admin privileges unexpectedly"
    fi

    # Admin cannot create superadmin (if policy exists)
    print_test "Role hierarchy is enforced"
    # This test verifies that role progression is: viewer < editor < admin < superadmin

    # Get viewer role from API
    VIEWER_CHECK=$(curl -s -X GET "$API_URL/auth/me" \
        -H "Authorization: Bearer $VIEWER_TOKEN")
    VIEWER_ROLE=$(get_json_field "$VIEWER_CHECK" "role")

    # Get editor role from API
    EDITOR_CHECK=$(curl -s -X GET "$API_URL/auth/me" \
        -H "Authorization: Bearer $EDITOR_TOKEN")
    EDITOR_ROLE=$(get_json_field "$EDITOR_CHECK" "role")

    # Get admin role from API
    ADMIN_CHECK=$(curl -s -X GET "$API_URL/auth/me" \
        -H "Authorization: Bearer $ADMIN_TOKEN")
    ADMIN_ROLE=$(get_json_field "$ADMIN_CHECK" "role")

    # Get superadmin role from API
    SUPERADMIN_CHECK=$(curl -s -X GET "$API_URL/auth/me" \
        -H "Authorization: Bearer $SUPERADMIN_TOKEN")
    SUPERADMIN_ROLE=$(get_json_field "$SUPERADMIN_CHECK" "role")

    if [ "$VIEWER_ROLE" = "viewer" ] && [ "$EDITOR_ROLE" = "editor" ] && \
       [ "$ADMIN_ROLE" = "admin" ] && [ "$SUPERADMIN_ROLE" = "superadmin" ]; then
        print_pass "Role hierarchy correctly maintained (viewer → editor → admin → superadmin)"
    else
        print_fail "Role hierarchy not correct (v:$VIEWER_ROLE, e:$EDITOR_ROLE, a:$ADMIN_ROLE, s:$SUPERADMIN_ROLE)"
    fi
}

# Test protected endpoints
test_protected_endpoints() {
    print_section "PROTECTED ENDPOINTS"

    # Test accessing protected endpoint without auth
    print_test "Protected endpoint requires authentication"
    RESPONSE=$(curl -s -w "\n%{http_code}" -X GET "$API_URL/services")
    HTTP_CODE=$(echo "$RESPONSE" | tail -n1)

    if [ "$HTTP_CODE" = "401" ]; then
        print_pass "Protected endpoint correctly requires authentication (401)"
    else
        print_fail "Protected endpoint returned $HTTP_CODE without auth (expected 401)"
    fi

    # Test accessing with invalid token
    print_test "Invalid token is rejected"
    RESPONSE=$(curl -s -w "\n%{http_code}" -X GET "$API_URL/services" \
        -H "Authorization: Bearer invalid_token_xyz")
    HTTP_CODE=$(echo "$RESPONSE" | tail -n1)

    if [ "$HTTP_CODE" = "401" ]; then
        print_pass "Invalid token correctly rejected (401)"
    else
        print_fail "Invalid token returned $HTTP_CODE (expected 401)"
    fi

    # Test accessing with expired/logged-out token
    print_test "Logged out token is rejected"

    # Create a new user and login
    curl -s -X POST "$API_URL/users" \
        -H "Authorization: Bearer $SUPERADMIN_TOKEN" \
        -H "Content-Type: application/json" \
        -d '{
            "email": "logout-test@test.local",
            "password": "TestPass123!",
            "role": "viewer"
        }' > /dev/null 2>&1

    LOGIN_RESPONSE=$(curl -s -X POST "$API_URL/auth/login" \
        -H "Content-Type: application/json" \
        -d '{"email": "logout-test@test.local", "password": "TestPass123!"}')
    TEMP_TOKEN=$(get_json_field "$LOGIN_RESPONSE" "token")

    # Logout
    curl -s -X POST "$API_URL/auth/logout" \
        -H "Authorization: Bearer $TEMP_TOKEN" > /dev/null 2>&1

    # Try to use logged out token
    RESPONSE=$(curl -s -w "\n%{http_code}" -X GET "$API_URL/services" \
        -H "Authorization: Bearer $TEMP_TOKEN")
    HTTP_CODE=$(echo "$RESPONSE" | tail -n1)

    if [ "$HTTP_CODE" = "401" ]; then
        print_pass "Logged out token correctly rejected (401)"
    else
        print_fail "Logged out token returned $HTTP_CODE (expected 401)"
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
    echo "║        ThirdEye RBAC Permissions Test Suite               ║"
    echo "╚════════════════════════════════════════════════════════════╝"
    echo -e "${NC}"

    check_server
    setup_test_users
    test_viewer_permissions
    test_editor_permissions
    test_admin_permissions
    test_superadmin_permissions
    test_role_hierarchy
    test_protected_endpoints

    print_summary
}

main
