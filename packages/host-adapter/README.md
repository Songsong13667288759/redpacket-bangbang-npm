# @redpacket-bangbang/host-adapter (2.14.4)

**离线准备包 / offline preparation package only** — 宿主环境适配（唯一 I/O 层） / only host I/O layer.

由 `npm_packages.py` 从 `npm_src/` 确定性重建，`private: true`、零依赖、零安装钩子、零外联；`publicLaunchAllowed=false`、`productionReadinessGate=blocked`、`externallyCertified=false`、`unlocksNoGate=true`。B01–B07 全部有效，不得提交或发布到任何包注册表。

架构职责由 `architecture.json` 声明；逐文件 SHA-256 见 `package-manifest.json`。

This package is deterministically prepared offline from `npm_src/`. It is private, dependency-free, hook-free and never contacts a registry. It is not a published package, not a certification and unlocks no release gate.

> Ladies and Gentlemen, Happy New Year!
