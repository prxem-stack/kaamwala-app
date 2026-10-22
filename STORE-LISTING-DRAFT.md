# KaamWala store listing draft

Draft for review only. This copy must be matched to the exact build and submitted product record before upload. Listing text describes the currently implemented customer/worker marketplace; no payment service is represented as available.

## App identity

- Display name: KaamWala
- Current source IDs: Android `com.emergent.authportal.jkp8gx`; iOS `com.emergent.authportal.jkp8gx`
- Release records also contain legacy IDs `com.premharsh.kaamwala`; verify the actual existing Play and App Store records before creating/updating anything. Do not upload a binary with the wrong identity.
- Support email: kaamwala.online@gmail.com
- Website: https://kaamwala.biharigram.in
- Privacy: https://kaamwala.biharigram.in/privacy
- Account deletion: https://kaamwala.biharigram.in/delete-account
- Support: https://kaamwala.biharigram.in/support

## Google Play (English, draft)

Short description (<=80 characters):
Find local work, post a job, compare worker bids and chat in one app.

Full description:
KaamWala helps customers find local workers and helps workers discover nearby jobs.

CUSTOMERS
• Browse work and service listings by category and location.
• Post a job with details, budget and location.
• Compare worker bids and discuss the work in chat.
• Review job progress and rate completed work.

WORKERS
• Create a skills and experience profile.
• Find jobs and submit bids.
• List services and share work photos.
• Chat with customers about job details.

BUILT FOR LOCAL WORK
• Save selected actions while offline and sync when the connection returns. Some features still need internet.
• Use Report and Block tools and manage blocked accounts from Safety settings.
• Choose whether to share device location for nearby work; you can enter a city manually.
• Banner, interstitial and rewarded ads may appear. Rewarded ads can unlock a temporary ad-free period.

KaamWala is a marketplace that connects customers with independent workers. Agree directly on work scope, schedule, price and payment. KaamWala does not process payments or guarantee a worker’s identity, qualifications or work quality.

For adults 18 and older. Account sign-in is required for marketplace features. Delete your account in Profile > Delete account or visit https://kaamwala.biharigram.in/delete-account.

Privacy: https://kaamwala.biharigram.in/privacy
Support: kaamwala.online@gmail.com

## Apple App Store (English, draft)

Subtitle (<=30 characters):
Local jobs and services

Promotional text (optional):
Find local jobs, compare bids and connect with customers and workers.

Description:
KaamWala brings customers and local workers together to find and discuss work.

Customers can browse local listings, post a job with its details and location, compare bids, chat with workers and review completed work. Workers can create a skills profile, discover nearby jobs, send bids and list their services.

Use location permission for nearby work, or enter a city manually. Selected offline actions can be saved on your device and synced when internet returns; some features require a connection. Report and Block controls and account deletion are available in the app.

KaamWala is a marketplace connecting customers with independent workers. Customers and workers agree directly on scope, schedule, price and payment. The app does not process payments or guarantee a worker’s identity, qualifications or work quality. Ads may appear, including optional rewarded ads that unlock a temporary ad-free period.

For adults 18 and older. Sign-in is required for marketplace features.

Privacy: https://kaamwala.biharigram.in/privacy
Support: https://kaamwala.biharigram.in/support

## Review / declarations to complete against the submitted build

- App access: supply working non-admin customer and worker test accounts; verify credentials, phone-login instructions and recovery-code steps immediately before submission. Current credentials are private and must not be placed in this public draft.
- Ads: yes; verify ad SDK consent and actual placements in the submitted build.
- UGC and messaging: jobs, services, bids, messages, photos, reviews, Report and Block; make sure moderation/report response works operationally.
- Data safety / App Privacy: name, phone, user profile, location, photos, user content, identifiers, interactions and diagnostics; confirm data linked/shared and purposes with the exact included SDK manifests.
- Account deletion: in-app and web paths; test server deletion and local cache/queue purge on a clean release build.
- Age: adults 18+; finish Play IARC and Apple age rating based on current features.
- No paid checkout, subscription, or purchase is offered in the current listing copy.

## Seven screenshot storyboard per store

Capture seven distinct, genuine app screens from the exact release build; no fabricated UI, overlays implying unavailable features, personal user data, debug content or misleading ad examples. Use seeded demo accounts and consented sample content.

1. Discover local jobs and services — “Find work and local help”.
2. Browse categories and nearby listings — “Explore work by category”.
3. View a job’s scope and budget — “See the details before you decide”.
4. Worker skills and experience profile — “Showcase your skills”.
5. Compare bids / send a bid — “Connect through clear offers”.
6. Chat about a job — “Discuss the work in one place”.
7. Manage profile, safety and account — “Stay in control of your account”.

Store-specific screenshot exports must be captured separately from real device/simulator builds and checked for each console’s current accepted dimensions. Existing checked assets are only 1 iPhone 6.5-inch, 1 iPad 13-inch, and 2 distinct Android views; they do not satisfy the requested seven per store.

## Release blockers

- Resolve the bundle/package ID mismatch against the actual store records.
- Rebuild and test current source with a new monotonically increasing version/build number for both platforms.
- Verify device flows end-to-end: both account roles, offline cache and queued writes/sync, deletion, image/location permission, ads/consent, reports/blocks, support and recovery.
- Capture and review seven final screenshots per store from the verified build.
- Confirm active store login, app listing ownership, reviewer credentials and any Play testing gates.
