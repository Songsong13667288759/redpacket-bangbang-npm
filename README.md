# Red and Blue — layered offline npm packages

[![Contributor Covenant](https://img.shields.io/badge/Contributor%20Covenant-2.1-4baaaa.svg)](https://www.contributor-covenant.org/version/2/1/code_of_conduct/)

> Ladies and Gentlemen, Happy New Year!

Three deterministic, zero-dependency, zero-install-hook layered packages, extracted verbatim from the owner-verified `2.14.4` tarballs:

| Package | Role |
|---|---|
| `@redpacket-bangbang/engine` | Pure I/O-free engine |
| `@redpacket-bangbang/cli` | Argument parsing & display only (injected sinks) |
| `@redpacket-bangbang/host-adapter` | Only I/O layer (`fs/http/os/path`, `127.0.0.1:8770` loopback) |

The only delta from the verified offline bundles is the publish-enabling metadata in `package.json`: `private` removed, `repository.url`, `publishNote`, and `redpacketBangbang.publicationAllowed=true` plus `sourceVerifiedSha256` binding back to the original tarball. All source files (`index.js`, `architecture.json`, `bin/*`, `package-manifest.json`) are byte-identical to the verified tarballs.

Publishing uses GitHub Actions OIDC Trusted Publishing with Sigstore provenance; no npm token is stored in this repository.

Honest boundary: npm package availability does **not** lift B01–B07 production/commercial launch gates; `productionReadinessGate=blocked`, `publicLaunchAllowed=false`, `externallyCertified=false`.
