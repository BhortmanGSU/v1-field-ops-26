# V1 Field Ops — Protected Broadcast Engineering PWA

Offline-capable Progressive Web App (PWA) for remote broadcast video engineering operations.

- **Security:** All production survey data, contacts, routing details, and technical manifests are encrypted at rest with **AES-256-GCM** (PBKDF2-HMAC-SHA256, 300,000 iterations) in `payload.enc.json` and decrypted locally in the browser using the Web Crypto API after entering the crew passcode.
- **Offline Support:** Installable to iOS, Android, and desktop home screens via Service Worker (`sw.js`) for reliable use inside mobile production units with limited cell reception.
