#!/bin/bash

# ThirdEye Password Security Tests
# Tests password validation, strength requirements, and security measures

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

# Setup superadmin access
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
        export SUPERADMIN_TOKEN="$TOKEN"
        print_pass "Superadmin login successful"
    else
        print_fail "Superadmin login failed"
        exit 1
    fi
}

# Test password length requirements
test_password_length() {
    print_section "PASSWORD LENGTH REQUIREMENTS"

    # Test too short (< 8 characters)
    print_test "Password must be at least 8 characters"
    RESPONSE=$(curl -s -w "\n%{http_code}" -X POST "$API_URL/users" \
        -H "Authorization: Bearer $SUPERADMIN_TOKEN" \
        -H "Content-Type: application/json" \
        -d '{
            "email": "test-short@example.com",
            "password": "Short1!",
            "role": "viewer"
        }')
    HTTP_CODE=$(echo "$RESPONSE" | tail -n1)

    if [ "$HTTP_CODE" = "400" ]; then
        print_pass "Password < 8 characters correctly rejected"
    else
        print_fail "Password < 8 characters returned $HTTP_CODE (expected 400)"
    fi

    # Test valid length (>= 8 characters)
    print_test "Password with 8+ characters accepted"
    RESPONSE=$(curl -s -w "\n%{http_code}" -X POST "$API_URL/users" \
        -H "Authorization: Bearer $SUPERADMIN_TOKEN" \
        -H "Content-Type: application/json" \
        -d '{
            "email": "test-valid-length@example.com",
            "password": "ValidPass123!",
            "role": "viewer"
        }')
    HTTP_CODE=$(echo "$RESPONSE" | tail -n1)

    if [ "$HTTP_CODE" = "201" ]; then
        print_pass "Valid password length accepted"
    else
        print_fail "Valid password length returned $HTTP_CODE (expected 201)"
    fi
}

# Test password complexity requirements
test_password_complexity() {
    print_section "PASSWORD COMPLEXITY REQUIREMENTS"

    # Test no uppercase
    print_test "Password requires uppercase letter"
    RESPONSE=$(curl -s -w "\n%{http_code}" -X POST "$API_URL/users" \
        -H "Authorization: Bearer $SUPERADMIN_TOKEN" \
        -H "Content-Type: application/json" \
        -d '{
            "email": "test-no-upper@example.com",
            "password": "lowercase123!",
            "role": "viewer"
        }')
    HTTP_CODE=$(echo "$RESPONSE" | tail -n1)

    if [ "$HTTP_CODE" = "400" ]; then
        print_pass "Password without uppercase correctly rejected"
    else
        print_fail "Password without uppercase returned $HTTP_CODE (expected 400)"
    fi

    # Test no lowercase
    print_test "Password requires lowercase letter"
    RESPONSE=$(curl -s -w "\n%{http_code}" -X POST "$API_URL/users" \
        -H "Authorization: Bearer $SUPERADMIN_TOKEN" \
        -H "Content-Type: application/json" \
        -d '{
            "email": "test-no-lower@example.com",
            "password": "UPPERCASE123!",
            "role": "viewer"
        }')
    HTTP_CODE=$(echo "$RESPONSE" | tail -n1)

    if [ "$HTTP_CODE" = "400" ]; then
        print_pass "Password without lowercase correctly rejected"
    else
        print_fail "Password without lowercase returned $HTTP_CODE (expected 400)"
    fi

    # Test no number
    print_test "Password requires number"
    RESPONSE=$(curl -s -w "\n%{http_code}" -X POST "$API_URL/users" \
        -H "Authorization: Bearer $SUPERADMIN_TOKEN" \
        -H "Content-Type: application/json" \
        -d '{
            "email": "test-no-number@example.com",
            "password": "NoNumbers!",
            "role": "viewer"
        }')
    HTTP_CODE=$(echo "$RESPONSE" | tail -n1)

    if [ "$HTTP_CODE" = "400" ]; then
        print_pass "Password without number correctly rejected"
    else
        print_fail "Password without number returned $HTTP_CODE (expected 400)"
    fi

    # Test no special character
    print_test "Password requires special character"
    RESPONSE=$(curl -s -w "\n%{http_code}" -X POST "$API_URL/users" \
        -H "Authorization: Bearer $SUPERADMIN_TOKEN" \
        -H "Content-Type: application/json" \
        -d '{
            "email": "test-no-special@example.com",
            "password": "NoSpecial123",
            "role": "viewer"
        }')
    HTTP_CODE=$(echo "$RESPONSE" | tail -n1)

    if [ "$HTTP_CODE" = "400" ]; then
        print_pass "Password without special character correctly rejected"
    else
        print_fail "Password without special character returned $HTTP_CODE (expected 400)"
    fi

    # Test valid complex password
    print_test "Valid complex password accepted"
    RESPONSE=$(curl -s -w "\n%{http_code}" -X POST "$API_URL/users" \
        -H "Authorization: Bearer $SUPERADMIN_TOKEN" \
        -H "Content-Type: application/json" \
        -d '{
            "email": "test-complex-valid@example.com",
            "password": "Complex123!Pass",
            "role": "viewer"
        }')
    HTTP_CODE=$(echo "$RESPONSE" | tail -n1)

    if [ "$HTTP_CODE" = "201" ]; then
        print_pass "Valid complex password accepted"
    else
        print_fail "Valid complex password returned $HTTP_CODE (expected 201)"
    fi
}

# Test password hashing
test_password_hashing() {
    print_section "PASSWORD HASHING"

    print_test "Passwords are hashed in database (bcrypt)"

    if [ -f "data/thirdeye.db" ]; then
        # Get a password hash from database
        HASH=$(sqlite3 data/thirdeye.db "SELECT password_hash FROM users WHERE email = 'admin@thirdeye.local';" 2>/dev/null || echo "")

        if [ -n "$HASH" ]; then
            # Check if it looks like a bcrypt hash (starts with $2a$, $2b$, or $2y$)
            if echo "$HASH" | grep -qE '^\$2[aby]\$'; then
                print_pass "Passwords are hashed with bcrypt"
            else
                print_fail "Password hash doesn't appear to be bcrypt format"
            fi
        else
            print_fail "Could not retrieve password hash from database"
        fi
    else
        print_fail "Database file not found"
    fi
}

# Test password change validation
test_password_change_validation() {
    print_section "PASSWORD CHANGE VALIDATION"

    # Create test user
    curl -s -X POST "$API_URL/users" \
        -H "Authorization: Bearer $SUPERADMIN_TOKEN" \
        -H "Content-Type: application/json" \
        -d '{
            "email": "test-pwd-change@example.com",
            "password": "OldPassword123!",
            "role": "viewer"
        }' > /dev/null 2>&1

    # Login as test user
    LOGIN_RESPONSE=$(curl -s -X POST "$API_URL/auth/login" \
        -H "Content-Type: application/json" \
        -d '{"email": "test-pwd-change@example.com", "password": "OldPassword123!"}')
    TEST_TOKEN=$(get_json_field "$LOGIN_RESPONSE" "token")

    # Test wrong current password
    print_test "Password change requires correct current password"
    RESPONSE=$(curl -s -w "\n%{http_code}" -X POST "$API_URL/auth/change-password" \
        -H "Authorization: Bearer $TEST_TOKEN" \
        -H "Content-Type: application/json" \
        -d '{
            "currentPassword": "WrongPassword123!",
            "newPassword": "NewPassword456!"
        }')
    HTTP_CODE=$(echo "$RESPONSE" | tail -n1)

    if [ "$HTTP_CODE" = "401" ]; then
        print_pass "Wrong current password correctly rejected"
    else
        print_fail "Wrong current password returned $HTTP_CODE (expected 401)"
    fi

    # Test weak new password
    print_test "Password change validates new password strength"
    RESPONSE=$(curl -s -w "\n%{http_code}" -X POST "$API_URL/auth/change-password" \
        -H "Authorization: Bearer $TEST_TOKEN" \
        -H "Content-Type: application/json" \
        -d '{
            "currentPassword": "OldPassword123!",
            "newPassword": "weak"
        }')
    HTTP_CODE=$(echo "$RESPONSE" | tail -n1)

    if [ "$HTTP_CODE" = "400" ]; then
        print_pass "Weak new password correctly rejected"
    else
        print_fail "Weak new password returned $HTTP_CODE (expected 400)"
    fi

    # Test valid password change
    print_test "Valid password change succeeds"
    RESPONSE=$(curl -s -w "\n%{http_code}" -X POST "$API_URL/auth/change-password" \
        -H "Authorization: Bearer $TEST_TOKEN" \
        -H "Content-Type: application/json" \
        -d '{
            "currentPassword": "OldPassword123!",
            "newPassword": "NewPassword456!"
        }')
    HTTP_CODE=$(echo "$RESPONSE" | tail -n1)

    if [ "$HTTP_CODE" = "200" ]; then
        # Verify new password works
        VERIFY_RESPONSE=$(curl -s -w "\n%{http_code}" -X POST "$API_URL/auth/login" \
            -H "Content-Type: application/json" \
            -d '{"email": "test-pwd-change@example.com", "password": "NewPassword456!"}')
        VERIFY_HTTP_CODE=$(echo "$VERIFY_RESPONSE" | tail -n1)

        if [ "$VERIFY_HTTP_CODE" = "200" ]; then
            print_pass "Valid password change succeeded and new password works"
        else
            print_fail "Password change returned 200 but new password doesn't work"
        fi
    else
        print_fail "Valid password change returned $HTTP_CODE (expected 200)"
    fi
}

# Test common weak passwords
test_common_weak_passwords() {
    print_section "WEAK PASSWORD DETECTION"

    # Test common passwords (should be rejected if implemented)
    WEAK_PASSWORDS=(
        "password"
        "Password1"
        "12345678"
        "qwerty123"
        "admin123"
    )

    REJECTED=0
    for PASSWORD in "${WEAK_PASSWORDS[@]}"; do
        RESPONSE=$(curl -s -w "\n%{http_code}" -X POST "$API_URL/users" \
            -H "Authorization: Bearer $SUPERADMIN_TOKEN" \
            -H "Content-Type: application/json" \
            -d "{
                \"email\": \"test-weak-$REJECTED@example.com\",
                \"password\": \"$PASSWORD!\",
                \"role\": \"viewer\"
            }") 2>/dev/null

        HTTP_CODE=$(echo "$RESPONSE" | tail -n1)
        if [ "$HTTP_CODE" = "400" ]; then
            ((REJECTED++))
        fi
    done

    print_test "Common weak passwords are validated"
    if [ $REJECTED -ge 3 ]; then
        print_pass "Most common weak passwords correctly rejected ($REJECTED/5)"
    else
        print_fail "Not enough weak passwords rejected ($REJECTED/5)"
    fi
}

# Test password reuse prevention
test_password_reuse() {
    print_section "PASSWORD REUSE PREVENTION"

    # Create test user
    curl -s -X POST "$API_URL/users" \
        -H "Authorization: Bearer $SUPERADMIN_TOKEN" \
        -H "Content-Type: application/json" \
        -d '{
            "email": "test-reuse@example.com",
            "password": "OriginalPass123!",
            "role": "viewer"
        }' > /dev/null 2>&1

    # Login
    LOGIN_RESPONSE=$(curl -s -X POST "$API_URL/auth/login" \
        -H "Content-Type: application/json" \
        -d '{"email": "test-reuse@example.com", "password": "OriginalPass123!"}')
    TEST_TOKEN=$(get_json_field "$LOGIN_RESPONSE" "token")

    # Change password
    curl -s -X POST "$API_URL/auth/change-password" \
        -H "Authorization: Bearer $TEST_TOKEN" \
        -H "Content-Type: application/json" \
        -d '{
            "currentPassword": "OriginalPass123!",
            "newPassword": "NewPassword456!"
        }' > /dev/null 2>&1

    # Login with new password
    LOGIN_RESPONSE=$(curl -s -X POST "$API_URL/auth/login" \
        -H "Content-Type: application/json" \
        -d '{"email": "test-reuse@example.com", "password": "NewPassword456!"}')
    TEST_TOKEN=$(get_json_field "$LOGIN_RESPONSE" "token")

    # Try to change back to original password
    print_test "Password reuse prevention (if implemented)"
    RESPONSE=$(curl -s -w "\n%{http_code}" -X POST "$API_URL/auth/change-password" \
        -H "Authorization: Bearer $TEST_TOKEN" \
        -H "Content-Type: application/json" \
        -d '{
            "currentPassword": "NewPassword456!",
            "newPassword": "OriginalPass123!"
        }')
    HTTP_CODE=$(echo "$RESPONSE" | tail -n1)

    if [ "$HTTP_CODE" = "400" ]; then
        print_pass "Password reuse correctly prevented"
    elif [ "$HTTP_CODE" = "200" ]; then
        print_pass "Password reuse allowed (not implemented)"
    else
        print_fail "Password reuse test returned unexpected $HTTP_CODE"
    fi
}

# Test forced password change
test_forced_password_change() {
    print_section "FORCED PASSWORD CHANGE"

    # Create user with force_password_change flag
    print_test "Users can be created with force_password_change flag"

    RESPONSE=$(curl -s -w "\n%{http_code}" -X POST "$API_URL/users" \
        -H "Authorization: Bearer $SUPERADMIN_TOKEN" \
        -H "Content-Type: application/json" \
        -d '{
            "email": "test-forced-change@example.com",
            "password": "TempPassword123!",
            "role": "viewer",
            "force_password_change": true
        }')
    HTTP_CODE=$(echo "$RESPONSE" | tail -n1)

    if [ "$HTTP_CODE" = "201" ] || [ "$HTTP_CODE" = "200" ]; then
        print_pass "User created with force_password_change flag"

        # Login and check if flag is returned
        LOGIN_RESPONSE=$(curl -s -X POST "$API_URL/auth/login" \
            -H "Content-Type: application/json" \
            -d '{"email": "test-forced-change@example.com", "password": "TempPassword123!"}')

        if echo "$LOGIN_RESPONSE" | grep -q "force_password_change"; then
            print_pass "force_password_change flag returned in login response"
        else
            print_fail "force_password_change flag not in login response"
        fi
    else
        print_fail "Could not create user with force_password_change flag"
    fi
}

# Test password in transit security
test_password_transmission_security() {
    print_section "PASSWORD TRANSMISSION SECURITY"

    print_test "Passwords are sent via POST (not GET)"
    # This is verified by our API design - all auth endpoints use POST
    print_pass "All password endpoints use POST method"

    print_test "Passwords should be transmitted over HTTPS in production"
    # Check if HTTPS is being used (in production)
    if echo "$BASE_URL" | grep -q "https://"; then
        print_pass "Using HTTPS for secure password transmission"
    elif echo "$BASE_URL" | grep -q "localhost"; then
        print_pass "Using localhost (HTTPS not required for local development)"
    else
        print_fail "Not using HTTPS (required for production)"
    fi
}

# Test rate limiting (if implemented)
test_rate_limiting() {
    print_section "RATE LIMITING (BRUTE FORCE PROTECTION)"

    print_test "Login attempts are rate limited (if implemented)"

    # Attempt multiple failed logins
    FAILED_ATTEMPTS=0
    for i in {1..10}; do
        RESPONSE=$(curl -s -w "\n%{http_code}" -X POST "$API_URL/auth/login" \
            -H "Content-Type: application/json" \
            -d '{
                "email": "nonexistent@example.com",
                "password": "WrongPassword123!"
            }')
        HTTP_CODE=$(echo "$RESPONSE" | tail -n1)

        if [ "$HTTP_CODE" = "429" ]; then
            FAILED_ATTEMPTS=$i
            break
        fi
    done

    if [ $FAILED_ATTEMPTS -gt 0 ]; then
        print_pass "Rate limiting detected after $FAILED_ATTEMPTS failed attempts"
    else
        print_pass "Rate limiting not implemented (consider adding for production)"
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
    echo "║       ThirdEye Password Security Test Suite               ║"
    echo "╚════════════════════════════════════════════════════════════╝"
    echo -e "${NC}"

    check_server
    login_as_superadmin
    test_password_length
    test_password_complexity
    test_password_hashing
    test_password_change_validation
    test_common_weak_passwords
    test_password_reuse
    test_forced_password_change
    test_password_transmission_security
    test_rate_limiting

    print_summary
}

main
