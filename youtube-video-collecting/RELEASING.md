# Releasing a new version

Installed copies of the app (installed with `Setup.exe`) check GitHub Releases at
startup and every 4 hours. They download a newer version in the background and
show **Restart to update**. They only see a release after it is **published**:
drafts and pre-releases are ignored.

## One-time setup

1. Your GitHub account needs write access to `LeeHaii/Youtube-Video-Collector`.
   Turn on two-factor authentication: anyone who can publish a release can ship
   code to every user.
2. Create a token: GitHub → Settings → Developer settings → Personal access tokens →
   **Fine-grained tokens** → Generate new token.
   - Repository access: only `LeeHaii/Youtube-Video-Collector`
     (if the repo belongs to someone else, choose that owner as *Resource owner*)
   - Permissions: **Contents → Read and write**
3. Keep the token on your PC only. Never commit it or put it in the app.

## Every release

Run these from `youtube-video-collecting/`.

1. Raise `version` in `package.json` (for example `1.0.2` → `1.0.3`).
   Squirrel only updates to a **higher** version.
2. Rebuild the tool executables (packaging refuses to run otherwise):

   ```powershell
   npm run build-exe
   ```

3. Build and upload a draft release:

   ```powershell
   $env:GITHUB_TOKEN = "<your token>"; npm run publish
   ```

   This uploads three files to a draft release named `v1.0.3`:
   `...Setup.exe` (installer for new users), a `-full.nupkg` file (the update
   package) and `RELEASES` (the list the app reads).
4. On GitHub, open **Releases**, edit the draft, write what changed, and click
   **Publish release**. From then on installed apps pick it up within 4 hours,
   or right away with **Settings → Credit → Check for updates**.

If something is wrong with a draft, delete it on GitHub and run `npm run publish` again.
If a published release is broken, publish a fixed higher version; do not reuse a version number.

## Notes

- Users on 1.0.2 or older have no updater: they install the first updater
  version from `Setup.exe` once. Every version after that updates itself.
- The app is not code signed. Windows SmartScreen warns on the first install
  (*More info → Run anyway*); background updates do not show that warning.
- Updates only run in the installed app. `npm start` and the folders under `out/`
  show "Updates only work in the installed app".
