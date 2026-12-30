# LOCK-IN

LOCK-IN is an installable workout planner for gym partners. Squads can schedule sessions, agree on times, and track their week together. Each person has a workout notebook and progress views.

## Try it locally

1. Install Node.js 22.12 or later and npm.
2. Run `npm ci`.
3. Run `npm run dev` and open the local address it prints.
4. Choose **Explore demo** to explore the app with sample workouts. Demo changes are stored in the browser.

## Set up shared workouts

1. Create a Firebase project for your installation, register a web app, and create a Firestore database.
2. Copy `.env.example` to `.env.local` and fill in the web app configuration.
3. Enable Google sign-in in Firebase Authentication and add your local and deployed domains to its authorized domains.
4. Test the supplied rules in the Firestore emulator. Use the Firebase CLI with an explicit project ID to deploy the reviewed rules to your own project.
5. Restart the dev server. Use `npm run build` for a deployable static build in `dist/`.

Web Push is off by default. The sender service must be provided separately. If you enable it, use an HTTPS endpoint that you control, verify the Firebase ID token, enforce squad membership, validate recipients and rate-limit requests. Review the current client-side handling of device tokens before enabling it for real users.

## Checks

Run `npm run lint`, `npm run lint:rules`, `npm test`, and `npm run build`.

See [CONTRIBUTING.md](CONTRIBUTING.md) to contribute and [SECURITY.md](SECURITY.md) for private vulnerability reporting.

## License

MIT. See [LICENSE](LICENSE). The app icons in this edition can be regenerated with Inkscape and `node scripts/generate-icons.mjs`.
