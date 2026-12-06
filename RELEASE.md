# SpaceDesign Windows 发布检查单

当前只发 Windows。macOS 原生版不在这次发布范围内。

## 0. 发布前

- [ ] `package.json` 的 `version` 与 `CHANGELOG.md` 的 `## v版本号` 一致。
- [ ] `git status` 干净（提交前问作者）。
- [ ] 以下全绿：

```bash
npm ci
npm run typecheck
npm run build
node scripts/regression.mjs
node scripts/mcp-test.mjs
node scripts/plugin-test.mjs
node scripts/smoke.mjs
```

## 1. 打 Windows 包

```bash
npm run pack:win:msi        # release/SpaceDesign-<版本>.msi（正式安装包）
npm run pack:win:portable   # release/SpaceDesign-<版本>-portable.exe（免安装，内测用）
npm run pack:win            # release/SpaceDesign-<版本>-setup.exe（NSIS，需要无 WDAC 的机器）
```

- 本机如果启用了 WDAC，NSIS 会在生成阶段被系统拦截，用 MSI 作为正式包即可。
- `build.msi.additionalLightArgs` 里带了 `-sval`，因为本机策略不允许 WiX 做 ICE 校验。
  在没有策略限制的机器上可以删掉这一项，让 ICE 校验正常跑。
- MSI 产物必须包含 `resources/seed` 与 `resources/extension`，打包后检查：

```bash
ls release/win-unpacked/resources/seed release/win-unpacked/resources/extension/manifest.json
```

## 2. 签名（建议，未签也能装）

准备 Authenticode 证书后设置：

```powershell
$env:CSC_LINK = "C:\path\cert.pfx"       # 或 base64
$env:CSC_KEY_PASSWORD = "..."
npm run pack:win:msi
Get-AuthenticodeSignature release\SpaceDesign-<版本>.msi
```

- [ ] 状态为 `Valid`，带 RFC 3161 时间戳。
- [ ] 未签名时接受 SmartScreen 提示，发布说明里写清楚。

更新签名（App 内更新用）需要 `dev.space.SpaceDesign.license-signing` 私钥，
Windows 上目前没有钥匙串，所以 MSI 版本先不做 App 内更新；用户手动下载新 MSI 覆盖安装。

## 3. 校验与整理

```bash
node scripts/verify-release.mjs     # 检查 MSI 元数据、体积、便携包
npm run stage:release               # 生成 release/SpaceDesign-<版本>-windows/
```

- [ ] `SHA256SUMS.txt` 有 MSI、portable、zip 三行。
- [ ] `RELEASE-NOTES.md` 带版本说明和安装步骤。
- [ ] 手动装一次 MSI：默认目录与自定义目录各一次，开始菜单与桌面快捷方式正常。
- [ ] 卸载后 `%USERPROFILE%\Documents\SpaceDesign` 数据保留，重装能读。
- [ ] 浏览器插件：设置页「登记到浏览器」后，Chrome/Edge 加载 `<数据目录>\浏览器插件`，能提取风格和复刻页面。
- [ ] MCP：`claude mcp add spacedesign -- "<安装目录>\SpaceDesign.exe" --mcp` 能连上，`list_styles` 有返回。

## 4. 上传发布

产物目录：`release/SpaceDesign-<版本>-windows/`。

- [ ] 上传 MSI 和 portable 到 GitHub Releases（或官网下载页）。
- [ ] 附上 `SHA256SUMS.txt` 与 `RELEASE-NOTES.md`。
- [ ] 官网下载按钮指向最新 MSI。
- [ ] 后台确认能看到新版本的启动事件（设置里统计默认开）。

## 5. 回滚

- 保留上一个版本的 MSI 与 SHA256。
- 新版本有阻断问题时，把旧 MSI 放回下载页，并在更新说明里写明。
- 数据目录格式向后兼容；旧版本能读新版本写的数据，前提是 meta.json 字段没有破坏性变化。

## 已知限制

- MSI 未签名时 Windows SmartScreen 会提示；企业环境可能直接拦截，需要 Authenticode。
- App 内更新只认 NSIS `-setup.exe` 与 SDU1 签名；当前用 MSI 分发时不启用，用户手动升级。
- 本机 WDAC 策略会拦截 NSIS 生成和 MSI 安装；换一台没有策略的 Windows 机器或 CI 做最终安装验收。
