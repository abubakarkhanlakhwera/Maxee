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
3. Publish the signed installer from `https://maxee.app/download`.
4. Keep the same verified publisher identity across releases so reputation can
   accumulate consistently.

## What Signing Changes

- Unsigned builds can show "Unknown publisher" and SmartScreen warnings.
- Signed builds identify the publisher and reduce trust friction.
- SmartScreen reputation still depends on Microsoft's reputation system unless
  the chosen signing/distribution path provides immediate reputation.

Do not tell users to disable SmartScreen. Treat warnings as a release-blocking
packaging issue, not a user support issue.
