# KaamWala Store Compliance

Updated: 22 October 2026

Package / bundle ID: `com.emergent.authportal.jkp8gx`
Support: `kaamwala.online@gmail.com`
Developer: `prxem-stack`

## Public URLs

- Legal center: https://kaamwala.biharigram.in/legal
- Privacy policy: https://kaamwala.biharigram.in/privacy
- Terms of Use: https://kaamwala.biharigram.in/terms
- Account deletion: https://kaamwala.biharigram.in/delete-account
- Support: https://kaamwala.biharigram.in/support
- Community Guidelines: https://kaamwala.biharigram.in/community-guidelines
- GitHub mirror: https://prxem-stack.github.io/kaamwala/

Use the official `kaamwala.biharigram.in` URLs in Play Console and App Store Connect.

## Google Play declarations

### App access

Login is required for marketplace features. Supply a working customer review account and a working worker review account. Do not use or share the administrator account. The reviewer instructions must mention that phone numbers are login identifiers and are not SMS verified.

### Account deletion

- In-app path: Profile > Delete account.
- External web path: https://kaamwala.biharigram.in/delete-account
- Deletion removes the account and associated active data, not merely disables it.

### Ads

Declare that the app contains ads. The current release uses Google AdMob banner, interstitial and rewarded ads. A completed rewarded ad can unlock a temporary ad-free period; it is not a purchase or subscription.

### Data Safety mapping

Recheck this mapping against the exact submitted build and every included SDK before submission.

Data collected by KaamWala:

- Name: account management and app functionality; linked to the user.
- Phone number: authentication, account management and contact preference; linked to the user.
- Approximate location / city / area: nearby jobs and service discovery; linked when saved to an account or listing.
- Precise location: only when the user grants location permission and uses a location feature; app functionality; linked when attached to a job.
- Photos: profile, portfolio, service/job images and optional certificates selected by the user; app functionality; linked to the user.
- User-generated text: profiles, jobs, services, bids, messages, reports and reviews; app functionality and safety; linked to the user.
- App interactions and diagnostics: ad delivery, measurement, fraud prevention and reliability through AdMob and platform services.
- Device or advertising identifiers and IP-derived approximate location: processed by Google AdMob for ads, measurement, diagnostics and fraud prevention.

Security and controls:

- Data is encrypted in transit with HTTPS.
- Passwords are stored as salted hashes.
- Session tokens are stored in secure native storage.
- Users can request deletion in-app and on the web.
- Do not declare that all collected data is optional when account/login information is required.
- Do not claim that AdMob data is never shared; declare applicable advertising/analytics SDK handling accurately.

### User-generated content

- Terms and Community Guidelines are shown and linked before users continue with account creation.
- Report and Block controls must remain separate and clearly labelled.
- Reports must be reviewed and acted on promptly.
- Store listing should disclose chat, jobs/services, reviews and user-uploaded images.

### Target audience and content rating

- Intended audience: adults 18+.
- App is not designed for children.
- Complete IARC using the actual chat, UGC, location sharing, advertising and marketplace features.
- Do not market the app to children or use child-directed store artwork.

### Permissions

- Location: explain nearby work and job-location functionality.
- Photos/media: use the platform picker for user-selected profile, portfolio and listing images.
- Do not request unrelated permissions.

## App Store declarations

- Privacy Policy URL: https://kaamwala.biharigram.in/privacy
- Support URL: https://kaamwala.biharigram.in/support
- Account deletion is available inside the app.
- App Privacy answers must cover contact info, location, photos, user content, identifiers, usage data and diagnostics used by the app or AdMob.
- Review notes must include working customer and worker credentials and explain the recovery-code flow.
- Declare user-generated content, messaging and advertising accurately in age-rating and review questions.

## Release checks

- Verify every public URL returns HTTP 200 without login.
- Test sign-up, sign-in, recovery and account deletion against the live backend.
- Test Report and Block from a real account and review reports in the admin panel.
- Verify AdMob consent/privacy choices and all ad placements on physical Android and iPhone devices.
- Confirm the submitted build contains the live backend URL and production AdMob unit IDs.
- Keep store screenshots current and free of debug/local-server content.
- Complete Play Console Data Safety and account-deletion forms before submitting.
- Confirm support email remains monitored.


## Release readiness

Store descriptions and the seven-screen screenshot storyboard are in `STORE-LISTING-DRAFT.md`. Current build/package identities conflict with retained archive metadata; see `outputs/store-release/RELEASE-READINESS.md`. Do not submit a binary until its bundle/package ID matches the existing store record and the exact release build has passed device QA.
