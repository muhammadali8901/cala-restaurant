# Cala Restaurant

Two page demo website: homepage `/` and booking page `/booking`.
Bookings save to Firebase Firestore collection `reservations` when the
`VITE_FIREBASE_*` variables are set in Vercel. Without them the demo
saves bookings on the visitor device so the flow still works.

## Vercel environment variables

- VITE_FIREBASE_API_KEY
- VITE_FIREBASE_AUTH_DOMAIN
- VITE_FIREBASE_PROJECT_ID
- VITE_FIREBASE_STORAGE_BUCKET
- VITE_FIREBASE_MESSAGING_SENDER_ID
- VITE_FIREBASE_APP_ID

Firestore rules for the demo must allow creating a reservation document
in the `reservations` collection.
