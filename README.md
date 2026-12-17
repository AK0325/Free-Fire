# Inferno Arena Tournaments — Free Fire Tournament Registration

Full-stack Free Fire & Free Fire MAX tournament registration platform with live slot tracking, UPI payment verification, organizer console, brackets/schedule, and WhatsApp custom room delivery.

[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/AK0325/Free-Fire)

## Tech Stack

- **Frontend:** React 19, Vite 8, Tailwind CSS v4, Motion, Lucide Icons
- **Backend:** Express (`server.ts`, bundled to `server.js` for production)
- **Auth & Database:** Firebase Auth (Google Sign-In) + Cloud Firestore
- **Notifications:** WhatsApp Business Cloud API / Twilio WhatsApp (optional, falls back to organizer `wa.me` links)

## Local Development

```bash
npm install
npm run dev
```

App runs at `http://localhost:3000`.

## Production Build & Run

```bash
npm run build
npm start
```

## Deploying to Render

1. Click the **Deploy to Render** button above (or go to **Render Dashboard → New → Blueprint** and select `AK0325/Free-Fire`).
2. Render automatically reads `render.yaml`, builds the React client + Express server (`npm install --include=dev && npm run build`), and starts the app with `npm start`.
3. Optional: add WhatsApp Business Cloud API (`WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`) or Twilio (`TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_WHATSAPP_FROM`) secrets in Render Environment Variables.
4. **Important — Enable Google Sign-In on your live domain:**
   - Open [Firebase Console](https://console.firebase.google.com/) → select project `gen-lang-client-0113477882`.
   - Go to **Authentication → Settings → Authorized domains → Add domain**.
   - Add your live Render hostname (e.g., `booyah-circuit-free-fire.onrender.com`).
