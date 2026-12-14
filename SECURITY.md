# Reporting a security issue

Email [hello@loopbox.party](mailto:hello@loopbox.party) with a short description, the affected version and steps to reproduce locally. Use a new sample song for reproduction. Leave credentials, private song links and personal data out of public issues and pull requests.

## Working safely

- Treat a share link like the song file itself. The address contains the song data.
- Test file and link handling with your own local checkout. Keep size limits and validation in place for inputs from other people.
- A static site cannot hide credentials. Only use public values in `web/.env.local`. Vite includes referenced `VITE_` values in the browser bundle.
- Serve the contents of `dist/` from a dedicated origin. Keep the project directory and your local configuration outside the site root.
