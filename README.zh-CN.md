# Clawd ✻

[English](README.md) · **简体中文**

一只住在 macOS 桌面上的小桌宠：**Clawd**，就是 Claude Code 启动时那只橙色像素小怪。
它坐在一个小键盘后面，陪你一起打字。

```
 ▐▛███▜▌
▝▜█████▛▘
  ▘▘ ▝▝
```

![Clawd：待机、打字、握鼠标、被摸、着急、生气、睡觉、捂眼](docs/preview.png)

> 粉丝自制，非官方，与 Anthropic 无关联、也未经其认可。Claude 与 Clawd 形象归 Anthropic 所有。

## 它会做什么

- **陪你打字**：你在任何 app 里敲键盘，它的小手就砸向对应的键；身体随每一下左右晃、往下点
- **握鼠标**：移动光标（鼠标或触控板都行）时，它会探身去握桌上的小鼠标；点击时对应按键会亮
- **打太快会着急、再生气**：连续快速打字一两秒，它会着急地站起来（能看到小脚）、边跺脚边敲；
  再打一会儿就生气——全身变红、头顶冒出红色怒符、狠狠地砸键盘。慢下来就会消气。
  菜单「打多快会生气」可调（每秒 4 / 5 / 7 下）
- **眼睛跟着光标转**，会眨眼；打字时低头看键盘
- **摸摸**：鼠标在它身上来回蹭，会眯成 `^ ^`、脸红、冒爱心
- **戳它**：单击会跳一下、哔一声、说句话
- **打瞌睡**：75 秒没动静就睡着，一敲键盘被吓醒
- **输密码时捂眼**（macOS 安全输入）
- **跟随系统语言**：气泡和菜单支持中文 / English / Français
- 可以拖到任意位置；右键它（或菜单栏里的像素 Clawd）可以调大小、音效、置顶、鼠标穿透

## 安装

需要 **macOS 13 Ventura 或更新版本**。Apple 芯片和 Intel Mac 都原生支持。

### 方法一：下载安装包

1. 在 [最新 Release](../../releases/latest) 下载 `Clawd.zip` 并解压。
2. 把 **Clawd.app** 拖进「应用程序」文件夹。
3. 打开它。因为没有经过 Apple 公证，第一次打开会被系统拦下：
   - **macOS 15 Sequoia 及以后**：打开「系统设置 → 隐私与安全性」，往下拉，在提示 Clawd 被阻止的地方点「仍要打开」，再确认一次。
   - **macOS 13–14**：右键 **Clawd.app** →「打开」→「打开」。

   也可以在终端里去掉下载隔离标记：
   ```bash
   xattr -dr com.apple.quarantine /Applications/Clawd.app
   ```

### 方法二：从源码编译

只需要 Apple 的 Command Line Tools（不用装完整 Xcode）：

```bash
xcode-select --install            # 已经装过可以跳过
git clone https://github.com/kev-ye/clawd.git
cd clawd
./scripts/setup-signing.sh        # 可选，只需一次：见下方提示
./scripts/build.sh                # 生成 build/Clawd.app（通用二进制）
cp -R build/Clawd.app /Applications/
open /Applications/Clawd.app
```

> **小技巧：只授权一次。** 默认每次编译用的是临时签名，macOS 会把每次重新编译出来的 app 当成新 app，
> 得重新授权辅助功能。运行 `./scripts/setup-signing.sh` 会在登录钥匙串里生成一个自签名的代码签名证书
>（「Clawd Local Signing」），之后 `build.sh` 都用它签名，签名身份不变，授权一次就一直有效。
> 只影响你自己的 Mac，不需要 Apple 开发者账号。

### 授权键盘监听（两种方法都要）

Clawd 需要 **辅助功能** 权限才能看到你的按键——这是 macOS 上让 app 跟随其他 app 里打字的唯一方式。

1. 第一次启动时它会请求权限，点「打开系统设置」
   （或者手动进入「系统设置 → 隐私与安全性 → 辅助功能」）。
2. 打开 **Clawd** 的开关。
3. 不用重启——Clawd 会说「权限到位，开工！」，然后就开始跟着你打字了。

> **更新之后，或者没按上面的小技巧设置签名就重新编译之后**，macOS 会把新版本当成另一个 app。
> 如果 Clawd 不再跟着你打字，在辅助功能列表里用「–」删掉 Clawd，再用「+」重新添加 `/Applications/Clawd.app`。

### 开机自启（可选）

「系统设置 → 通用 → 登录项 → 登录时打开 → +」，选择 Clawd。

### 卸载

从菜单退出 Clawd，删除 `/Applications/Clawd.app`，在辅助功能列表里删掉它；如果想连设置一起清掉：

```bash
defaults delete local.clawd
```

## 隐私

- 只读取每个按键的 **keyCode** 来决定手落在哪个键上；鼠标点击只区分 **左键 / 右键**。
- 不记录、不保存、不上传任何内容，也不联网。
- 本地只保存「今天敲了多少下」这一个数字（菜单里能看到）。

## 实现

| 路径 | 内容 |
| --- | --- |
| `Sources/Clawd/main.swift` | 原生外壳：透明置顶窗口、全局按键/鼠标/点击监听、菜单、菜单栏图标、语言、设置 |
| `web/clawd.js` | Clawd 的一切：像素造型、表情、动作、粒子、台词、8-bit 音效 |
| `web/index.html`、`web/style.css` | 场景、键盘、鼠标、气泡 |
| `scripts/build.sh` | 编译并打包 `build/Clawd.app` |
| `scripts/make_icon.swift` | 生成 App 图标（`Resources/AppIcon.icns`） |

Clawd 的造型直接从上面的终端方块字符解出来：每个字符是 2×2 个「象限」，一共 16 列 × 5 行；
每个象限画成 2×4 个像素（宽高比 1:2，和终端字符一样），所有动作都按这个像素网格对齐。

**在浏览器里调试**：直接打开 `web/index.html`，页面内敲键盘、移动鼠标、点击都能驱动 Clawd。

**截某个状态的图**：

```bash
build/Clawd.app/Contents/MacOS/Clawd --snapshot out.png --demo angry --lang zh --scale 2
# --demo: idle | happy | sleep | cover | surprised | hurry | angry | mouse | type | burst | fast
# --delay 秒：截图前等多久（配合 burst / fast 用）
```

## 许可证

[MIT](LICENSE)
