# Git Repository Setup Guide

Quick guide for initializing and pushing ThirdEye to a Git repository.

## Initial Setup

### 1. Initialize Git Repository

```bash
cd /Users/sgary/Documents/ThirdEye
git init
```

### 2. Verify .gitignore

The `.gitignore` file is already configured to exclude:
- ✅ `node_modules/` - Dependencies
- ✅ `.env` - Environment variables with secrets
- ✅ `data/` - Database files with user data
- ✅ `*.log` - Log files
- ✅ `.DS_Store` - macOS system files
- ✅ IDE files (`.vscode/`, `.idea/`)

**Important files that WILL be committed**:
- ✅ `.env.example` - Template for environment variables (safe, no secrets)
- ✅ All source code (`src/`, `frontend/src/`)
- ✅ Test scripts (`tests/*.sh`)
- ✅ Documentation (`*.md`)
- ✅ Configuration files (`package.json`, etc.)

### 3. Stage Files

```bash
# Add all files (respects .gitignore)
git add .

# Verify what will be committed
git status
```

**Expected output should NOT include**:
- `node_modules/`
- `.env` (actual file)
- `data/thirdeye.db`
- `*.log` files

**Expected output SHOULD include**:
- `.env.example`
- `src/` files
- `frontend/` files
- `tests/` files
- Documentation files

### 4. Create Initial Commit

```bash
git commit -m "Initial commit: ThirdEye monitoring platform

Features:
- Dual authentication (Local + Okta SSO)
- JIT user provisioning for Okta
- Role-based access control (Viewer, Editor, Admin, Superadmin)
- User management with CRUD operations
- Password security with complexity requirements
- Session management with expiration
- Comprehensive test suite (~100+ tests)
- Full documentation"
```

## Pushing to Remote Repository

### Option 1: GitHub

```bash
# Create repository on GitHub first, then:
git remote add origin https://github.com/YOUR_USERNAME/thirdeye.git
git branch -M main
git push -u origin main
```

### Option 2: GitLab

```bash
# Create repository on GitLab first, then:
git remote add origin https://gitlab.com/YOUR_USERNAME/thirdeye.git
git branch -M main
git push -u origin main
```

### Option 3: Bitbucket

```bash
# Create repository on Bitbucket first, then:
git remote add origin https://bitbucket.org/YOUR_USERNAME/thirdeye.git
git branch -M main
git push -u origin main
```

## Verify Repository Setup

### Check what's ignored

```bash
# Should show node_modules, .env, data/ are ignored
git status --ignored
```

### Check what's tracked

```bash
# Should NOT show sensitive files
git ls-files | grep -E "(\.env$|node_modules|thirdeye\.db)"
```

Expected: **No output** (these files should not be tracked)

### Check file count

```bash
# Count tracked files
git ls-files | wc -l
```

Expected: ~50-100 files (source code, tests, docs, config)

## Security Checklist

Before pushing to any remote repository:

- [ ] `.env` file is NOT tracked (contains real secrets)
- [ ] `.env.example` IS tracked (no secrets, just template)
- [ ] `data/` directory is NOT tracked (contains user database)
- [ ] `node_modules/` is NOT tracked (large dependencies)
- [ ] `.gitignore` file IS tracked
- [ ] Review `git status` - no sensitive files listed
- [ ] Test with: `git log --all --full-history -- .env` (should be empty)

## Post-Push Setup for Team Members

### 1. Clone Repository

```bash
git clone https://github.com/YOUR_USERNAME/thirdeye.git
cd thirdeye
```

### 2. Install Dependencies

```bash
npm install
cd frontend && npm install && cd ..
```

### 3. Configure Environment

```bash
# Copy template
cp .env.example .env

# Edit with real values
nano .env
```

### 4. Initialize Database

```bash
# Start server (creates database automatically)
npm start
```

### 5. Verify Setup

```bash
# Run tests
cd tests
./run-all-tests.sh
```

## Common Git Operations

### Add new files

```bash
git add <file>
git commit -m "Description of changes"
git push
```

### Check for accidentally staged secrets

```bash
# Before committing, check staged files
git diff --staged

# Look for .env or secrets
git diff --staged | grep -i "secret\|password\|token"
```

### Remove accidentally committed secrets

```bash
# If you accidentally committed .env:
git rm --cached .env
git commit -m "Remove .env from tracking"
git push

# If already pushed, need to remove from history:
git filter-branch --force --index-filter \
  "git rm --cached --ignore-unmatch .env" \
  --prune-empty --tag-name-filter cat -- --all

# Force push (WARNING: Rewrites history)
git push origin --force --all
```

## Branch Strategy (Recommended)

### Development workflow

```bash
# Create feature branch
git checkout -b feature/new-authentication

# Make changes and commit
git add .
git commit -m "Add two-factor authentication"

# Push feature branch
git push -u origin feature/new-authentication

# Create pull request on GitHub/GitLab/Bitbucket
# After review and merge, delete branch:
git checkout main
git pull
git branch -d feature/new-authentication
```

### Branch naming conventions

- `feature/description` - New features
- `fix/description` - Bug fixes
- `test/description` - Test additions
- `docs/description` - Documentation updates
- `refactor/description` - Code refactoring

## .gitignore Verification

### Test .gitignore is working

```bash
# This should show .env is ignored
git check-ignore -v .env

# This should show node_modules is ignored
git check-ignore -v node_modules

# This should show data directory is ignored
git check-ignore -v data
```

Expected output: File path with reason it's ignored

## CI/CD Integration (Future)

### GitHub Actions example

Create `.github/workflows/test.yml`:

```yaml
name: Tests

on: [push, pull_request]

jobs:
  test:
    runs-on: ubuntu-latest

    steps:
      - uses: actions/checkout@v3

      - name: Setup Node.js
        uses: actions/setup-node@v3
        with:
          node-version: '18'

      - name: Install dependencies
        run: |
          npm install
          cd frontend && npm install

      - name: Create test .env
        run: cp .env.example .env

      - name: Run backend tests
        run: |
          npm start &
          sleep 5
          cd tests && ./run-all-tests.sh
```

## Troubleshooting

### "node_modules still being tracked"

```bash
git rm -r --cached node_modules
git commit -m "Remove node_modules from tracking"
```

### ".env was accidentally committed"

```bash
# Remove from tracking
git rm --cached .env

# Add to .gitignore (if not already there)
echo ".env" >> .gitignore

# Commit the change
git commit -m "Remove .env from tracking and add to .gitignore"
```

### "Want to see what's ignored"

```bash
git status --ignored
```

### "Check if sensitive file is in history"

```bash
# Search entire git history for a file
git log --all --full-history -- .env

# Search for a string in git history
git log -S "password" --source --all
```

## Repository Checklist

Before making repository public:

- [ ] All secrets removed from code and git history
- [ ] `.env.example` has placeholder values only
- [ ] README.md updated with setup instructions
- [ ] LICENSE file added (if applicable)
- [ ] CONTRIBUTING.md added (for open source)
- [ ] Security contact information added
- [ ] Dependencies reviewed for vulnerabilities (`npm audit`)
- [ ] Test suite passes
- [ ] Documentation is complete

## Additional Security

### Add pre-commit hook to prevent .env commits

Create `.git/hooks/pre-commit`:

```bash
#!/bin/bash

# Check if .env is being committed
if git diff --cached --name-only | grep -q "^\.env$"; then
    echo "ERROR: Attempting to commit .env file!"
    echo "This file contains secrets and should not be committed."
    echo ""
    echo "To fix:"
    echo "  git reset HEAD .env"
    echo ""
    exit 1
fi

# Check for common secret patterns
if git diff --cached | grep -iE "(password|secret|api_key|token).*=.*['\"]?[a-zA-Z0-9]{20,}"; then
    echo "WARNING: Potential secrets detected in staged changes!"
    echo "Please review your changes carefully."
    echo ""
    read -p "Continue with commit? (y/N) " -n 1 -r
    echo
    if [[ ! $REPLY =~ ^[Yy]$ ]]; then
        exit 1
    fi
fi
```

Make it executable:

```bash
chmod +x .git/hooks/pre-commit
```

---

**Ready to push!** Your repository is now properly configured with `.gitignore` and `.env.example` to safely share your code without exposing secrets.
