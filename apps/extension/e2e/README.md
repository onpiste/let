# E2E Tests - Jest + Puppeteer Chrome Extension Tests

## Quick Start

```bash
# Build extension
pnpm build

# Run all tests
cd e2e && pnpm test

# Or from root directory
pnpm e2e
```

## Running Tests

```bash
cd e2e

# Run all tests
pnpm test

# Run specific tests
pnpm test:sidepanel    # Sidepanel basic test
pnpm test:auth         # Authentication state test
pnpm test:screenshot   # Screenshot test
pnpm test:ask          # Ask feature test
pnpm test:options      # Options page test
pnpm test:history      # History drawer test
pnpm test:mode         # Mode switching test
pnpm test:newchat      # New chat test
pnpm test:keyboard     # Keyboard shortcuts test
pnpm test:settings     # Settings persistence test
pnpm test:ui           # UI components test
pnpm test:errors       # Error handling test
pnpm test:scraper      # Scraper mode test
pnpm test:share        # Share/export test
pnpm test:feedback     # Feedback dialog test
pnpm test:firewall     # Firewall settings test
pnpm test:commands     # Custom commands test
pnpm test:suggestions  # Tab suggestions test
pnpm test:integrations # Integrations test

# Watch mode
pnpm test:watch
```

## Directory Structure

```
e2e/
├── fixtures/
│   ├── browser.js      # Browser singleton management
│   └── extension.js    # Extension page tools
├── utils/
│   └── auth-utils.js   # Authentication test tools
├── tests/
│   ├── sidepanel.test.js         # Sidepanel basic test
│   ├── auth.test.js              # Authentication state test
│   ├── screenshot.test.js        # Screenshot test
│   ├── ask-question.test.js      # Ask feature test
│   ├── options.test.js           # Options page test
│   ├── history.test.js           # History drawer test
│   ├── mode-switching.test.js    # Mode switching test
│   ├── new-chat.test.js          # New chat test
│   ├── keyboard-shortcuts.test.js # Keyboard shortcuts test
│   ├── settings-persistence.test.js # Settings persistence test
│   ├── ui-components.test.js     # UI components test
│   ├── error-handling.test.js    # Error handling test
│   ├── scraper-mode.test.js      # Scraper mode test
│   ├── share-export.test.js      # Share/export test
│   ├── feedback-dialog.test.js   # Feedback dialog test
│   ├── firewall-settings.test.js # Firewall settings test
│   ├── custom-commands.test.js   # Custom commands test
│   ├── tab-suggestions.test.js   # Tab suggestions test
│   └── integrations.test.js      # Integrations test
├── screenshots/        # Screenshot output directory
├── jest.config.js      # Jest configuration
├── jest.setup.js       # Global setup
└── jest.teardown.js    # Global teardown
```

## Writing New Tests

Adding new tests only takes a few lines of code:

```javascript
const { openSidepanel, waitForReactApp } = require('../fixtures/extension');
const { injectAuthData, testScenarios } = require('../utils/auth-utils');

describe('My New Test', () => {
  let page;

  afterEach(async () => {
    if (page) await page.close();
  });

  test('should do something', async () => {
    page = await openSidepanel();
    await waitForReactApp(page);
    
    // Optional: Inject authentication data
    await injectAuthData(page, testScenarios.premiumUser());
    await page.reload();
    
    // Your test logic
    expect(true).toBe(true);
  });
});
```

## Available Fixtures

### `fixtures/browser.js`
- `launchBrowser()` - Launch browser (singleton)
- `getExtensionId()` - Get extension ID
- `getBrowser()` - Get browser instance
- `closeBrowser()` - Close browser

### `fixtures/extension.js`
- `openSidepanel()` - Open sidepanel page
- `openOptionsPage()` - Open options page
- `openWebPage(url)` - Open regular webpage
- `waitForReactApp(page)` - Wait for React app to load

### `utils/auth-utils.js`
- `injectAuthData(page, authData)` - Inject authentication data
- `validateAuthState(page)` - Verify authentication state
- `testScenarios.premiumUser()` - Premium user data
- `testScenarios.freeUser()` - Free user data
- `testScenarios.enterpriseUser()` - Enterprise user data
- `testScenarios.expiredUser()` - Expired user data

## Notes

- Tests will open real Chrome browser windows (headless: false)
- Need to run `pnpm build` first to generate extension files
- Test timeout is set to 60 seconds
- Browser is shared across all tests, tests run sequentially

## Debugging

If tests fail:
1. Ensure `dist/` directory exists and contains extension files
2. Check Chrome version compatibility
3. View Extension ID in console output
4. Run individual test files to locate issues: `pnpm test:sidepanel`