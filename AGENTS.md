PALO has two faces over the same data (`src/lib/`):

- **Desktop**: an Expo + Expo Router web app (react-native-web) that runs in the browser and, wrapped in WebKit, as a Mac app (`desktop/mac/`). Build it for a wide window with a sidebar, mouse and keyboard.
- **Phone**: a native iPhone and Android app in `src/phone/`, with its own look and components: one hand, touch targets of at least 44, always dark. It does not use `src/ui/` or `src/components/`. There is no tablet version.

Phone routes are one-line `src/app/**/X.native.tsx` files that re-export a screen from `src/phone/screens/`; each needs a plain `X.tsx` beside it. The four screens of the bar live in `src/app/(app)/(tabs)/` and must be listed in `src/phone/TabsLayout.tsx` or they render blank; everything else opens on top of them in the stack of `src/phone/Layout.tsx`. Between bar screens use `router.navigate`; from a pushed screen back to one, `router.dismissTo`. `npm run web:phone` shows the phone screens in a browser (routes in `src/phone/preview/`).

## Expo has changed — do not trust your training data

Expo ships breaking changes every SDK release. APIs you remember are likely renamed, moved, or removed. Before writing any code that touches an Expo, EAS, or React Native API:

1. Read the major version of the `expo` package in `package.json`.
2. Fetch the matching versioned docs: `https://docs.expo.dev/versions/v<major>.0.0/`
3. For anything else, fetch https://docs.expo.dev/llms.txt — an index of all Expo docs with corrections to common LLM misconceptions. Follow its links to the specific page you need; never answer from memory.

## Commands

Use `bunx` instead of `npx` if the project uses bun (`bun.lock` present).

```bash
npx expo install <package>  # ALWAYS use instead of npm/yarn/pnpm/bun add — resolves SDK-compatible versions
npx expo start --web        # start the dev server
npx expo lint               # lint
npx tsc --noEmit            # typecheck
npx expo-doctor             # diagnose dependency and config issues
npx expo install --fix      # fix incompatible package versions
```

Run lint and typecheck before declaring any task done.

## Navigation & Routing

- Use **Expo Router** for all navigation. Routes live in `src/app/` — every file there is a screen, `_layout.tsx` files define navigators. Keep non-route code (components, hooks, utils) outside `src/app/`.
- Import `Link`, `router`, and `useLocalSearchParams` from `expo-router`.
- Docs: https://docs.expo.dev/router/introduction.md
