#!/bin/bash

# ThirdEye Master Test Runner
# Runs all test suites and provides summary

set +e  # Don't exit on first failure

# Colors
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
CYAN='\033[0;36m'
NC='\033[0m'

# Configuration
BASE_URL="http://localhost:3030"

echo -e "${CYAN}"
echo "╔════════════════════════════════════════════════════════════╗"
echo "║          ThirdEye Complete Test Suite Runner              ║"
echo "╚════════════════════════════════════════════════════════════╝"
echo -e "${NC}"

# Check if server is running
echo -e "${BLUE}Checking if backend server is running...${NC}"
if ! curl -s "$BASE_URL" > /dev/null 2>&1; then
    echo -e "${RED}✗ Backend server is NOT running at $BASE_URL${NC}"
    echo -e "${YELLOW}Please start the server with: npm start${NC}"
    exit 1
fi
echo -e "${GREEN}✓ Backend server is running${NC}"
echo ""

# Test suites
declare -a TEST_SUITES=(
    "backend-auth-tests.sh:Authentication API Tests"
    "backend-user-tests.sh:User Management Tests"
    "backend-rbac-tests.sh:RBAC Permission Tests"
    "jit-provisioning-tests.sh:JIT Provisioning Tests"
    "password-security-tests.sh:Password Security Tests"
    "session-management-tests.sh:Session Management Tests"
)

# Results tracking
TOTAL_SUITES=0
PASSED_SUITES=0
FAILED_SUITES=0
declare -a FAILED_SUITE_NAMES

# Get script directory
SCRIPT_DIR="$( cd "$( dirname "${BASH_SOURCE[0]}" )" && pwd )"
cd "$SCRIPT_DIR"

# Run each test suite
for suite_info in "${TEST_SUITES[@]}"; do
    SUITE_FILE=$(echo "$suite_info" | cut -d':' -f1)
    SUITE_NAME=$(echo "$suite_info" | cut -d':' -f2)

    echo -e "${YELLOW}═══════════════════════════════════════════════════${NC}"
    echo -e "${YELLOW}Running: $SUITE_NAME${NC}"
    echo -e "${YELLOW}File: $SUITE_FILE${NC}"
    echo -e "${YELLOW}═══════════════════════════════════════════════════${NC}"
    echo ""

    ((TOTAL_SUITES++))

    # Run test suite
    if ./"$SUITE_FILE"; then
        echo -e "${GREEN}✓ $SUITE_NAME PASSED${NC}"
        ((PASSED_SUITES++))
    else
        echo -e "${RED}✗ $SUITE_NAME FAILED${NC}"
        ((FAILED_SUITES++))
        FAILED_SUITE_NAMES+=("$SUITE_NAME")
    fi

    echo ""
    echo ""
done

# Print final summary
echo -e "${CYAN}"
echo "╔════════════════════════════════════════════════════════════╗"
echo "║                    FINAL SUMMARY                           ║"
echo "╚════════════════════════════════════════════════════════════╝"
echo -e "${NC}"
echo ""
echo -e "Total Test Suites: $TOTAL_SUITES"
echo -e "${GREEN}Passed: $PASSED_SUITES${NC}"
echo -e "${RED}Failed: $FAILED_SUITES${NC}"
echo ""

if [ $FAILED_SUITES -eq 0 ]; then
    echo -e "${GREEN}╔════════════════════════════════════════════════════════════╗${NC}"
    echo -e "${GREEN}║              ALL TEST SUITES PASSED! ✓                     ║${NC}"
    echo -e "${GREEN}╚════════════════════════════════════════════════════════════╝${NC}"
    echo ""
    exit 0
else
    echo -e "${RED}╔════════════════════════════════════════════════════════════╗${NC}"
    echo -e "${RED}║              SOME TEST SUITES FAILED ✗                     ║${NC}"
    echo -e "${RED}╚════════════════════════════════════════════════════════════╝${NC}"
    echo ""
    echo -e "${RED}Failed Test Suites:${NC}"
    for suite_name in "${FAILED_SUITE_NAMES[@]}"; do
        echo -e "${RED}  ✗ $suite_name${NC}"
    done
    echo ""
    echo -e "${YELLOW}Tip: Run individual test suites to see detailed error messages${NC}"
    echo -e "${YELLOW}Example: ./backend-auth-tests.sh${NC}"
    echo ""
    exit 1
fi
