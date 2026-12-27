Unofficial Ubuntu x64 desktop build of DeepSeek Harness (`__VERSION__`), built from upstream `deepseek-ai/deepseek-harness` (MIT License).

> This is an independent community/personal Ubuntu x64 build (`__REPO__`), not an official DeepSeek release. All application UI, features, and `~/.dsh` (`$DSH_HOME`) paths match the official release (including CC Switch compatibility).

### Install / 安装

- **Ubuntu `.deb` (Recommended on Ubuntu 24.04+, includes AppArmor profile)**:
  ```bash
  sudo apt install ./deepseek-harness-__VERSION__-linux-amd64-unsigned.deb
  ```
  Or one-line install / upgrade:
  ```bash
  curl -fsSL https://github.com/__REPO__/releases/latest/download/install-ubuntu.sh | bash -s -- --format deb
  ```

- **AppImage (Supports in-app auto-update and `Manage dsh Command…`)**:
  ```bash
  curl -fsSL https://github.com/__REPO__/releases/latest/download/install-ubuntu.sh | bash
  ```

Verify downloads with `sha256sum -c SHA256SUMS.txt --ignore-missing`.
