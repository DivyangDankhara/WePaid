# WePaid for Android and iOS

The Expo app. How to run it, what it does, and how it plugs into the repo: [docs/mobile.md](../../docs/mobile.md).

```bash
npm install
npx expo start                 # with `npm run dev` running at the repo root; scan the QR code with Expo Go
npm run check                  # lint + types
```

On an iPhone, Expo Go needs you signed in: `npx expo login` here, and the same account in Expo Go.

Shared money, date and validation code comes from `packages/core` (`@wepaid/core`); the server contract is in [docs/api.md](../../docs/api.md).
