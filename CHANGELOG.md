<!--
READ THIS BEFORE PUSHING. This file controls the app version and the release.

To release a change to the app:
  1. git pull (the build edits this file after each release).
  2. Change the version heading below: patch (x.y.Z) for fixes, minor (x.Y.0) for features.
  3. Under it, write short "- " bullets in plain language. Users read them in the update prompt.
  4. Push to main.

The build takes versionName from the first heading, publishes these bullets as the
release notes, then deletes the bullets and leaves the heading as the current version.
Bullets under an already released version fail the build: raise the number.
Old notes live on the GitHub releases page. Do not add them back here.
Website-only and server-only changes need no entry.
New on-screen text also needs a row in app/src/main/assets/i18n.js (English|German|Italian).
-->

## 1.23.0
- New button on the map switches the map style. Pistes and lifts stay on all of them.
- The map opens where you left it.
- Top speed no longer cuts your turns short, so it reads higher on new recordings.

## 1.22.0
