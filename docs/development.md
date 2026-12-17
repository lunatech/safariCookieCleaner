---
title: Development
---

[Docs home](index.html) · [Contributing](contributing.html) · [Architecture](architecture.html) · [Publishing](publishing.html)

# Development

This covers building the extension, running it locally in Safari, and reading its debug logs. Start with [Contributing](contributing.html) if you want the project scope and the best entry points for a first change. For how the pieces fit together, see [Architecture](architecture.html). For shipping a build, see [Publishing](publishing.html).

## On this page

* TOC
{:toc}

## Local development

1. Install dependencies and build the Safari extension payload:

   ```bash
   npm install
   ./node_modules/.bin/grunt build-safari
   ```

2. Run the CLI tests for the non-UI extension core in `interface/core/`:

   ```bash
   npm run test:core
   ```

3. Configure your own Apple signing certificate. This project is not distributed by Apple, so the checked-in Xcode project has no usable signing identity for anyone but the original author: open `safari/Cookie-Editor/Safari Cookie Cleaner.xcodeproj` in Xcode, select each target (macOS App, macOS Extension, iOS App, iOS Extension), and under **Signing & Capabilities** set **Team** to your own Apple Developer account. `xcodebuild` will fail to sign the build until this is set.

4. Build the macOS app from the CLI:

   ```bash
   xcodebuild \
     -project safari/Cookie-Editor/Safari Cookie Cleaner.xcodeproj \
     -scheme "Safari Cookie Cleaner (macOS)" \
     -configuration Debug \
     build
   ```

5. Build the iOS app from the CLI without depending on a simulator:

   ```bash
   xcodebuild \
     -project safari/Cookie-Editor/Safari Cookie Cleaner.xcodeproj \
     -scheme "Safari Cookie Cleaner (iOS)" \
     -configuration Debug \
     -destination "generic/platform=iOS" \
     build
   ```

6. Re-run `./node_modules/.bin/grunt build-safari` after every extension change you want embedded in the native app.

## Install or replace the local macOS build

The app contains the Safari extension. If you already have an older local build in `/Applications`, replace the whole app. You do not need to uninstall the extension first. Keep the same signing team and bundle identifiers so macOS and Safari can recognize the replacement as the same app and extension.

### Build the app

If you already have the new `Safari Cookie Cleaner.app`, skip to [Install the app](#install-the-app). Otherwise, run these commands from the repository root:

```bash
./node_modules/.bin/grunt build-safari
xcodebuild \
  -project safari/Cookie-Editor/Safari Cookie Cleaner.xcodeproj \
  -scheme "Safari Cookie Cleaner (macOS)" \
  -configuration Debug \
  -derivedDataPath build/DerivedData-mac \
  build
```

Reveal the new app in Finder:

```bash
open -R "build/DerivedData-mac/Build/Products/Debug/Safari Cookie Cleaner.app"
```

### Install the app

1. Quit Safari with **Command–Q**. Quit Safari Cookie Cleaner too if it is open.
2. In Finder, copy the new `Safari Cookie Cleaner.app` into `/Applications`. If Finder asks, choose **Replace**, not **Keep Both**.
3. Open **Safari Cookie Cleaner** from `/Applications`. This lets macOS register the new copy of the extension.
4. Open Safari. If the **Develop** menu is missing, enable **Safari > Settings > Advanced > Show features for web developers**.
5. For a local debug build, select **Develop > Allow Unsigned Extensions**. Safari resets this setting when it quits, so enable it again after you replace the app.
6. Check **Safari > Settings > Extensions**. Turn on **Safari Cookie Cleaner** if it is off. Grant access to your test site if Safari asks.
7. Open the toolbar popup on the test site to check that the extension loads.

## Test the Web Inspector panel on macOS

1. Rebuild the Safari payload and reinstall the macOS app using the steps above. Use Safari 16 or later for the panel.
2. Open a regular website in Safari and press **Option–Command–I**. Select **Safari Cookie Cleaner** in Web Inspector’s tab bar. It isn't a separate item in the Develop menu.
3. If access is blocked, allow the extension to access the site from Safari’s toolbar, then click **Check site access** in the panel.
4. Navigate the inspected tab to a different test site. Check that the panel shows the new hostname, then try a cleanup on test cookies. The panel uses the inspected tab’s cookie store, even when another Safari tab is active.

## Debugging: reading extension logs in Safari's console

All of the instrumentation added for debugging is plain `console.log`/`console.error` output tagged with a component prefix:
- `[SafariCookieCleaner][popup]` — popup lifecycle and every button click
- `[SafariCookieCleaner][cookieCleaner]` — every cookie fetch, filter, and removal, including the startup cookie probe
- `[SafariCookieCleaner][permissions]` — permission eligibility checks, requests, and results

`cookieCleaner.js` is imported directly by both the popup and the background script, so which console shows its logs depends on what triggered the action:
- Clicking **Delete current site**, **Delete this subdomain only**, or the auto-delete buttons in the popup runs entirely in the **popup's** own script — these never message the background service worker, so they will never show up under "Web Extension Background Content."
- The background service worker only wakes up for `runtime.onInstalled`/`onStartup` (logs `starting background script`) and for `alarms.onAlarm` firing on a saved automation rule's real cadence (which is what actually calls `deleteCookiesForRule` and produces `[cookieCleaner]` logs there). Until one of those happens, Safari's Develop menu will correctly show the background content as **"(not loaded)"** — that's not a bug, the worker is just idle.

To see these logs:
1. Confirm the **Develop** menu is enabled. See [Install the app](#install-the-app).
2. **Manual button clicks and the startup cookie probe** (`[popup]`, `[cookieCleaner]`, `[permissions]` from the popup itself): click the Safari Cookie Cleaner toolbar icon to open the popup, then open the **Develop** menu and choose **Inspect Apps and Devices**. This opens a unified Web Inspector window listing every inspectable target; the popup shows up there as **"Extension Popup Page — cookie-list.html"**. Select it and use its **Console** tab. (The popup closes as soon as it loses focus, so open the popup again right before checking — the "thorondor"/device submenu and "Web Extension Background Content" submenu do **not** list the popup; only "Inspect Apps and Devices" does.)
3. **Scheduled/automation cleanup logs**: **Develop > Web Extension Background Content > Safari Cookie Cleaner**. This will show "(not loaded)" until a saved rule's alarm actually fires (or Safari restarts the extension) — save a rule with the shortest cadence and wait it out to see this fire for real.
4. **Options ("Manage automation") page logs**: open the page from the popup's **Manage automation** link, or by opening `Safari > Settings > Extensions > Safari Cookie Cleaner > Preferences…`. With that tab open, use **Develop > [page title]** to attach Web Inspector, then check its **Console** tab.
5. Reproduce the issue (for example, open the popup on a fresh tab) and watch the **popup's** console for the `Running startup cookie probe` / `Fetching cookies` / `Fetch complete` log lines to see whether Safari returned any cookies on the first request.
