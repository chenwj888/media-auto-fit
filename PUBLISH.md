# 发布到 GitHub

本目录已经是**一个可以直接推上去的完整仓库**，不需要再整理文件。两种发布方式，选一种即可。

---

## 方式 A：一条命令自动发布（推荐）

不需要安装 git。脚本走 GitHub REST API，建仓库、传文件、建 7 个 Release、挂上每个版本的 zip。

### 1. 准备 Token

**Classic token**（简单）：GitHub → Settings → Developer settings → Personal access tokens → Tokens (classic) → Generate new token
- 勾 `repo`（公开仓库可只勾 `public_repo`）

**Fine-grained token**（更安全）：Repository access 选 All repositories 或指定仓库
- Contents → Read and write
- Administration → Read and write

### 2. 运行

```powershell
cd "D:\AiTool\dobao\my softwave\github\media-auto-fit"
.\publish.ps1 -Token ghp_你的token
```

可选参数：

| 参数 | 说明 | 默认 |
| --- | --- | --- |
| `-Name` | 仓库名 | `media-auto-fit` |
| `-Visibility` | `public` / `private` | `public` |
| `-Owner` | 账号或组织名 | token 所属账号 |
| `-Description` | 仓库简介 | 已填好 |

例：私有仓库、换名字

```powershell
.\publish.ps1 -Token ghp_xxx -Name media-autofit -Visibility private
```

### 3. 发完

脚本会打印仓库地址和 Releases 地址。第一次运行可能因网络稍慢，脚本对 403/429/5xx 做了退避重试。

> 说明：这种方式每个文件是一次 commit，历史比较碎。之后想整理成一次提交，可以装了 git 再 `git clone` 后用 squash 合并，功能不影响。

---

## 方式 B：网页端手动上传

1. GitHub 右上角 **New repository** → 名字填 `media-auto-fit` → 选 Public/Private → **不要**勾 “Add a README file” → Create
2. 进入仓库 → **Add file → Upload files**
3. 把本目录下的 `README.md`、`CHANGELOG.md`、`publish.ps1` 以及 `src/`、`docs/`、`releases/` 三个文件夹整体拖进去（文件夹可以直接拖，网页会保留层级）→ Commit
4. 建 Release：仓库右侧 **Releases → Create a new release**
   - Tag 填 `v1.6.0`，Title 填 `媒体自适应缩放 v1.6.0`
   - 描述复制 `docs/release-notes/v1.6.0.md` 的内容
   - 附件拖 `releases/media-auto-fit-v1.6.0.zip`
   - Publish release
5. 其他 6 个版本重复第 4 步（v1.0.0 → v1.5.0），描述都从 `docs/release-notes/` 里对应的文件复制

手动方式比较费手，建议只用它发布最新版，旧版本用方式 A 一次性补齐。

---

## 仓库内容说明

| 路径 | 作用 |
| --- | --- |
| `README.md` | 仓库首页：功能、安装、已知边界 |
| `CHANGELOG.md` | 完整版本记录 |
| `src/` | 扩展本体（v1.6.0），加载这个目录 |
| `docs/release-notes/vX.Y.Z.md` | 每个版本的发版说明，直接当 Release 正文用 |
| `docs/screenshots/` | 界面截图 |
| `releases/media-auto-fit-vX.Y.Z.zip` | 各版本安装包，也作为 Release 附件 |
| `publish.ps1` | 自动发布脚本 |

## 关于 tag

用方式 A 时，7 个 tag 都指向同一个提交（仓库里只保存了 v1.6.0 的源码），tag 的作用是标记发版时间和挂附件，不是源码快照。想保留每个版本的源码，可以把 `D:\AiTool\dobao\my softwave\media-autofit-v1.0.0` 等目录也放进仓库（例如 `versions/v1.0.0/`），需要的话我可以补。

## 发布后建议

- 仓库 Settings → 填 Topics：`chrome-extension` `edge-extension` `manifest-v3` `media` `accessibility`
- 想加开源许可证：Settings → 底部 License → Choose a license template（MIT 最省事），再把 README 末尾“许可”一节改成对应内容