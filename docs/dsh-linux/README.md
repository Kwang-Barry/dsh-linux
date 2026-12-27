# DSH Linux (Ubuntu x64 非官方社区构建)

> **免责声明 / Disclaimer**：本仓库（`dsh-linux`）是基于 MIT 开源项目 [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) 的**非官方社区/个人 Ubuntu x64 打包仓库**，与深度求索（DeepSeek）官方无关联，不代表官方背书或授权。遵循上游 `MIT` 许可证及《DeepSeek Harness 品牌素材使用规范》使用缩写 `DSH` 命名。

---

## 核心特性

- **与官方 Windows / macOS 版保持一致**：
  - 零侵入上游业务逻辑与 UI（全仓仅在打包配置层改动 2 个文件，启用官方 `build:official` 客户端界面）；
  - 保留官方标准数据目录 `~/.dsh`（`$DSH_HOME`）、`profiles/desktop/cordis.patch.yml`、`.credentials.yaml`、`sessions/`、`skills/` 和 `AGENTS.md`，**原生兼容 [CC Switch](https://github.com/farion1231/cc-switch)** 等外部 API/供应商接管工具，检测和配置路径与官方 Windows/macOS 版一致；
  - 保留官方原生的 `deepseek-harness.desktop`、托盘、自定义无边框标题栏、`dsh://` 协议及 AppImage 菜单内 **Manage dsh Command…**（安装 `~/.local/bin/dsh`）。
- **同时产出 Ubuntu x64 `.deb` 与 `AppImage`**：
  - **`.deb`（推荐给 Ubuntu 24.04 / 26.04+ 日常安装）**：声明 Ubuntu 24.04/26.04 `t64` 与 22.04 兼容依赖，内置全套 freedesktop 标准 `16x16`–`512x512` `hicolor` 图标（适配 GNOME 菜单与 Wayland Dock），安装时由 `electron-builder` 自动部署 Ubuntu 24+ AppArmor 配置文件（`/etc/apparmor.d/deepseek-harness`），无需 `--no-sandbox` 即可安全启动；
  - **`AppImage`（支持应用内自动更新 + 菜单内管理 `dsh` 终端命令）**：使用上游静态 AppImage 运行时（无需 `libfuse2`），内置基于官方 `DesktopUpdateProvider`（`provider: generic`）指向本仓库 Releases 的自动更新源。
- **稳健的自动同步与发布 CI**：
  - 使用严格 **SemVer 2.0.0** 比较（修复了 GNU `sort -V` 把 `0.4.0-rc.1` 排在正式版 `0.4.0` 之后的 Bug）；
  - 合并上游时禁用静默覆盖（不使用 `-X ours`），无冲突自动跑通 `typecheck` 与 Linux 打包测试后发版，有冲突立即在 Issues 告警；
  - 发布前在 Ubuntu Runner 上真实执行 `.deb` 安装与 `hicolor` 图标校验和 `AppImage` `xvfb` 启动冒烟测试，全部通过后才原子更新 GitHub Release。

---

## 安装与更新（Ubuntu x64）

### 方式一：安装 `.deb`（Ubuntu 24.04 / 26.04+ 首选，自动配置 AppArmor 与标准图标）

从 [Releases](https://github.com/Kwang-Barry/dsh-linux/releases/latest) 下载 `deepseek-harness-*-linux-amd64-unsigned.deb` 与 `SHA256SUMS.txt`：

```bash
sha256sum -c SHA256SUMS.txt --ignore-missing
sudo apt install ./deepseek-harness-*-linux-amd64-unsigned.deb
```

或使用一键安装 / 升级脚本：

```bash
curl -fsSL https://github.com/Kwang-Barry/dsh-linux/releases/latest/download/install-ubuntu.sh | bash -s -- --format deb
```

> **提示**：`.deb` 同样内置了 `dsh` CLI 启动器，如需在终端里直接使用 `dsh` 命令，执行一次即可：
> ```bash
> mkdir -p ~/.local/bin && ln -sf "/opt/DeepSeek Harness/resources/runtime/cli/bin/dsh" ~/.local/bin/dsh
> ```

### 方式二：安装 `AppImage`（支持应用内自动更新与菜单内 `Manage dsh Command…`）

一键安装到 `~/.local/bin/deepseek-harness`：

```bash
curl -fsSL https://github.com/Kwang-Barry/dsh-linux/releases/latest/download/install-ubuntu.sh | bash
```

- 首次启动后，应用会自动注册桌面快捷方式与 `dsh://` 协议；
- 应用内菜单点击 **检查更新** 即可自动从本仓库 Releases 检测并更新；
- 终端内也可以运行 `dsh-ubuntu-update --check` 或 `dsh-ubuntu-update` 更新。

> **Ubuntu 24.04 运行 AppImage 的沙箱提示**：Ubuntu 24.04 默认开启 `kernel.apparmor_restrict_unprivileged_userns=1`。如果直接启动 AppImage 报 Chromium 沙箱错误，最省心的办法是直接改用上面的 `.deb` 安装包（已内置 AppArmor 规则）；如果坚持使用 AppImage，也可为 `~/.local/bin/deepseek-harness` 添加一条用户命名空间 AppArmor 规则或临时加 `--no-sandbox` 测试。

---

## CC Switch 兼容性说明

本打包未修改任何业务数据目录或配置结构：

- 数据根目录：`$DSH_HOME`（默认 `~/.dsh`）
- Desktop 配置文件：`~/.dsh/profiles/desktop/cordis.patch.yml`
- API Key 与 DeepSeek 账号凭据：`~/.dsh/.credentials.yaml`
- Skills / 全局指令 / 会话：`~/.dsh/skills/`、`~/.dsh/AGENTS.md`、`~/.dsh/sessions/`

与官方 Windows/macOS 客户端完全一致。只要先启动一次客户端初始化 `~/.dsh/profiles/desktop`，CC Switch 即可自动识别并接管供应商、API Key、MCP 与会话用量。

---

## 仓库维护者一次性配置（启用全自动同步）

1. 在仓库页面打开 **Actions** 标签页，点击启用工作流；确认 `Settings → Actions → General` 允许 GitHub 官方 actions 且工作流有读写权限。
2. 新建一个 Fine-grained Personal Access Token（仅授权本仓库，权限勾选 `Contents: Read and write` 和 `Workflows: Read and write`），保存到仓库 `Settings → Secrets and variables → Actions → New repository secret`，名称填 **`SYNC_TOKEN`**。
   - 配置后，即使上游升级修改了 `.github/workflows/*`，每小时定时运行的 `DSH Linux upstream sync` 也能全自动合并、测试并发布新版本。
3. 首次推送后，可以到 **Actions → DSH Linux upstream sync → Run workflow** 手动触发一次，它会自动禁用多余的上游专用工作流并启动首次 Ubuntu x64 发布构建。

---

## 许可证

遵循上游 [MIT License](../../LICENSE)。
