# Windows Release And SmartScreen

Windows installers downloaded from the web can show Microsoft Defender
SmartScreen or "Unknown publisher" warnings when the installer is unsigned or
has no publisher reputation.

For production releases, Maxee Windows installers MUST be code signed before
public distribution.

## Recommended Release Path

1. Obtain a production code-signing identity:
   - Microsoft Trusted Signing / Azure Artifact Signing, or
   - a traditional code-signing certificate from a public certificate authority.
2. Sign the Windows installer and executable during the release build.
3. Name the MSI with the strict convention below and upload it to the release
   storage location.
4. Paste the Google Drive or direct HTTPS MSI link into the `maxee.app/admin`
   release manager and mark the release active.
5. Publish the signed installer from `https://maxee.app/download`.
6. Keep the same verified publisher identity across releases so reputation can
   accumulate consistently.

## Strict Version And File Naming

All public Windows releases MUST use semantic app versions and stable MSI names:

- Version: `vMAJOR.MINOR.PATCH`
- Optional prerelease version: `vMAJOR.MINOR.PATCH-beta.1`
- MSI filename: `maxee_MAJOR.MINOR.PATCH_x64_en-US.msi`
- Optional build number filename: `maxee_MAJOR.MINOR.PATCH_BUILD_x64_en-US.msi`

Example:

```text
v0.1.0
maxee_0.1.0_x64_en-US.msi
```

The admin release manager validates this convention before `/api/download`
will point users to a new installer.

## What Signing Changes

- Unsigned builds can show "Unknown publisher" and SmartScreen warnings.
- Signed builds identify the publisher and reduce trust friction.
- SmartScreen reputation still depends on Microsoft's reputation system unless
  the chosen signing/distribution path provides immediate reputation.

Do not tell users to disable SmartScreen. Treat warnings as a release-blocking
packaging issue, not a user support issue.
