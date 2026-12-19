# ScanIQ · Scan. Extract. Understand.

## Deploy from GitHub to Render

In Render choose New → Blueprint, select the full ScanIQ repository and use render.yaml at the repository root. Review the free plan and enter GROQ_API_KEY, SUPABASE_URL and SUPABASE_SECRET_KEY from the local server/.env. In the created service open Environment → Secret Files and add service-account.json containing the Firebase Admin JSON. Save and redeploy. The file must match the mobile Firebase project. Never commit this file. For manual Web Service setup use Docker, root directory server, Dockerfile ./Dockerfile and the same environment variables listed in render.yaml.

Check GET /health for HTTP 200. This checks process availability only. Verify sign-in, backup, restore and Ask with synthetic documents. Monitor memory during the first semantic search. The Docker build downloads FastEmbed weights and the free instance may be resource constrained.

Set EXPO_PUBLIC_API_URL to the deployed HTTPS origin without a trailing slash and EXPO_PUBLIC_FIREBASE_API_KEY to the client key in the Expo preview environment before building the APK. Local development reads both from the root .env. Do not put server credentials in Expo.

Android project for com.scaniq.documentintelligence. The mobile root is this folder. This is development source. No signed APK is included.

## Standalone APK on Windows

Use Node 22.19 or compatible, npm, Git and an Expo account. Start in a clean extraction. The local cache used for source tests contains extra packages from a different Expo SDK 54 installation. Reinstall from package.json before building. No lockfile was generated offline.

```powershell
npm install
npx expo install --check
npx expo-doctor
npm run check
npm test
npx eas-cli login
npx eas-cli init
npx eas-cli build:configure -p android
npx eas-cli build -p android --profile preview
```

Select the intended Expo account and allow EAS to manage the Android signing key for a new app. Keep that key for future updates. Use the finished build's APK download on an Android phone. Allow installation from that browser for this install and turn that permission off afterwards. Close Metro, open ScanIQ, then test in airplane mode. The production profile builds an AAB. The development profile needs Metro. Expo Go lacks ScanKit.

For local debugging install JDK 17, Android Studio, Android SDK 36 and platform tools, configure JAVA_HOME and ANDROID_HOME and use a short project path. Enable USB debugging for your test device. Run npm run android. For a release build run npx expo prebuild --platform android, enter android, then run .\\gradlew.bat assembleRelease. Inspect app/build/outputs/apk/release and verify signing with apksigner. Configure a private release key before distribution. Generated debug signing is unsuitable for publishing.

## Demonstration guide

1. Continue as guest. Scan uses the Google scanner UI for corner adjustment, capture and enhancement. It may need Play Services and internet for first use. Camera opens the manual picker with cropping. Images imports multiple photos. Crop imports a single photo with trimming. PDF rasterizes up to 20 pages.
2. Capture the sample invoice. Inspect the page, try Mono or Enhance, hold for the original, and use Reset if needed. The saved original is the scanner or picker output. Add pages and move later pages earlier. Image edits run OCR again. Complete edits before correcting text or verifying fields.
3. Open Text, compare each page, correct errors and copy. Fields shows candidate label/value pairs. Check evidence and mark reviewed fields. Changes save locally. Editing any page rebuilds fields across the document.
4. Enter a folder name and tags under Pages. Star the document. Search for a term from the second page in Library. Export a PDF, selected JPG, full text or structured JSON/CSV through Android sharing.
5. For online features configure the services below before building. Register, verify the email and scan into the separate account library. Ask a question such as “What is the total?” and check the citation against the image. Back up in Settings. Restore replaces the current account library. Test with synthetic files first.

## Optional services

Create a dedicated Firebase project with email/password auth and Firestore on Spark. Apply firestore.rules to that dedicated project only. These rules deny all client operations. The backend uses Admin credentials, verifies tokens and derives paths from the authenticated user. Never bundle Admin credentials. Set the mobile .env from .env.example or set matching public variables in the EAS build environment. Supply the Firebase web API key and HTTPS service URL without trailing slash. Rebuild after changes.

Create a free Supabase project. In Storage create a private bucket named scaniq-documents, with no public policies. Allow application/json up to 21 MB. Put the project URL (https://PROJECTREF.supabase.co) in SUPABASE_URL and the backend-only secret key from Settings > API Keys in SUPABASE_SECRET_KEY in server/.env. Keep SUPABASE_BUCKET=scaniq-documents. Never use the secret in Expo. Firebase Storage and storage.rules are unused. Place the Firebase service account file at server/service-account.json.

From server, use a Python 3.12 virtual environment, pip install -r requirements.txt, create .env from .env.example if absent, fill in the Supabase settings, service credentials path and GROQ_API_KEY from https://console.groq.com/keys. Keep GROQ_MODEL=openai/gpt-oss-120b or select openai/gpt-oss-20b. The OpenAI SDK targets Groq exclusively. Keep the key on the backend. FastEmbed downloads BAAI/bge-small-en-v1.5 on first search or question, or during the Docker build. Preload locally with python -c "from retrieval import encoder; encoder()". Run python -m uvicorn main:app --env-file .env --port 8080. For Docker build with docker build -t scaniq-api . and deploy the container on port 8080 behind TLS. Mount credentials read-only at the configured path or use application default credentials. Keep secrets in hosting environment variables. Verify GET /health, then authenticated requests via /docs. Enforce rate and spending limits and a 21 MB request limit at the gateway before public use. Disable request body logging.

POST /backup and /restore operate on one snapshot per UID. /delete removes the live snapshot, metadata and Auth user. Configure bucket retention separately. /ask, /summary, /extract and /search process supplied OCR text on request. All POST routes require a verified Firebase bearer token. Search embeds the library on each call. Limit input to 100 documents, 150 chunks and 60k characters including overlap. Manual snapshots allow 14 MB of images. Credentials and hosting were unavailable for integration tests.

## Limitations

Use synthetic documents. Local SQLite and JPEGs are app-private but lack application-level encryption or biometric lock. Clipboard contents, temporary exported files and copies shared outside the app can remain after deletion. A failed import can leave unreferenced files. Clear Android app data to remove local residuals after testing. There is no automatic sync, conflict resolution, cross-account migration, trash, automatic privacy redaction or guaranteed secure erasure. Manual crop is rectangular. Automatic perspective tools depend on Google scanner availability. PDF import loses selectable text. Exports are image PDFs. OCR targets Latin print. AI responses require review.

The app uses React state and a small screen switcher, native SQLite and Android PDF APIs. It omits dedicated navigation/state libraries, full registration profile forms, advanced preferences and several requested design refinements. Android compilation, device behavior and screenshots remain pending. See PROJECT.md for evaluation.

