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

## 1.17.0
- Anyone can sign up again, no invite code needed.
- Unused accounts (no friends, shared days or stashes) are removed after a week.
- Sharing space is now 5 MB per account.
- New, roomier server.

## 1.16.0
