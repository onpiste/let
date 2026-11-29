---
title: Installation
description: How to install the OnPiste Chrome extension
---

# Installing OnPiste

OnPiste can be installed from the Chrome Web Store or manually from GitHub releases.

## Install from Chrome Web Store (Recommended)

The easiest way to install OnPiste:

1. Visit the [OnPiste Chrome Web Store page](https://chromewebstore.google.com/detail/onpiste/hmojfgaobpbggbfcaijjghjimbbjfnei)
2. Click **"Add to Chrome"**
3. Confirm the installation when prompted
4. The OnPiste icon will appear in your browser toolbar

> **Note**: The Chrome Web Store version may be slightly behind the latest release due to the review process.

## Install Manually from GitHub

For the latest features and updates:

### Step 1: Download

1. Go to the [OnPiste GitHub releases page](https://github.com/onpiste/onpiste/releases)
2. Download the latest `onpiste.zip` file
3. Unzip the file to a location on your computer

### Step 2: Load Extension

1. Open Chrome and navigate to `chrome://extensions/`
2. Enable **Developer mode** (toggle in the top right)
3. Click **"Load unpacked"** (top left)
4. Select the unzipped `onpiste` folder

The extension is now installed!

## Initial Configuration

After installation:

1. Click the OnPiste icon in your toolbar to open the side panel
2. Click the **Settings** icon (gear icon in the top right)
3. Add your LLM API keys (see [LLM Configuration](/docs/getting-started/llm-configuration))
4. Choose which models to use for different agents

## Upgrading

### Chrome Web Store Version

Updates are automatic. Chrome will update the extension in the background.

### Manual Installation

1. Download the latest `onpiste.zip` from GitHub
2. Unzip and replace your existing OnPiste files
3. Go to `chrome://extensions/`
4. Click the refresh icon on the OnPiste card

## Troubleshooting

### Extension doesn't appear

- Make sure you're using Chrome or Edge
- Check that the extension is enabled in `chrome://extensions/`
- Try restarting your browser

### Side panel not opening

- Click the OnPiste toolbar icon
- Right-click the icon and select "Open Side Panel"
- Check browser permissions

### API keys not saving

- Make sure you have a stable internet connection
- Try disabling and re-enabling the extension
- Check browser console for errors

## Next Steps

- [Configure your LLM providers](/docs/getting-started/llm-configuration)
- [Learn about the multi-agent system](/docs/features/multi-agent-system)
- [Try your first automation task](/docs/getting-started/quick-start-guide)
