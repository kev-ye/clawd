// Clawd —— macOS 原生外壳：桌面上那只 Claude Code 的像素小怪。
// 只做四件事：透明置顶窗口、把全局按键/鼠标喂给网页里的猫、右键菜单、保存设置。
// Clawd 的长相和行为全部在 web/clawd.js 里。
import AppKit
import Carbon
import WebKit

let viewBox = NSSize(width: 320, height: 340)
// 界面语言跟随系统：中文 / English / Français，其余语言用英文
let lang: String = {
    if let i = CommandLine.arguments.firstIndex(of: "--lang"), i + 1 < CommandLine.arguments.count { return CommandLine.arguments[i + 1] }
    let p = Locale.preferredLanguages.first ?? "en"
    return p.hasPrefix("zh") ? "zh" : (p.hasPrefix("fr") ? "fr" : "en")
}()
func L(_ zh: String, _ en: String, _ fr: String) -> String { lang == "zh" ? zh : (lang == "fr" ? fr : en) }

let sizes: [(title: String, scale: Double)] = [(L("小", "Small", "Petit"), 0.6), (L("中", "Medium", "Moyen"), 0.85), (L("大", "Large", "Grand"), 1.15), (L("特大", "Extra large", "Très grand"), 1.5)]

final class AppDelegate: NSObject, NSApplicationDelegate, WKNavigationDelegate, WKScriptMessageHandler {
    var panel: NSPanel!
    var webView: WKWebView!
    var statusItem: NSStatusItem!
    let defaults = UserDefaults.standard

    // 从改名前的 MochiCat 搬过来位置、大小等设置（只搬一次）
    func migrateOldSettings() {
        guard !defaults.bool(forKey: "migrated"), let old = UserDefaults(suiteName: "local.mochicat") else { return }
        for key in ["x", "y", "scale", "sound", "onTop", "clickThrough"] {
            if let v = old.object(forKey: key) { defaults.set(v, forKey: key) }
        }
        defaults.set(true, forKey: "migrated")
    }

    // 菜单栏图标：一只 16×10 点的像素 Clawd（模板图，自动适配深浅色菜单栏）
    func menuBarIcon() -> NSImage {
        let img = NSImage(size: NSSize(width: 16, height: 11), flipped: true) { _ in
            NSColor.black.setFill()
            let rows: [(Int, Int, Int)] = [(0, 2, 13), (1, 2, 13), (2, 0, 15), (3, 2, 13)]
            for (r, a, b) in rows {
                for c in a...b where !(r == 1 && (c == 4 || c == 11)) {
                    NSRect(x: CGFloat(c), y: CGFloat(r * 2), width: 1, height: 2).fill()
                }
            }
            for c in [3, 5, 10, 12] { NSRect(x: CGFloat(c), y: 8, width: 1, height: 2).fill() }
            return true
        }
        img.isTemplate = true
        return img
    }

    var keyMonitor: Any?
    var clickMonitor: Any?
    var trusted = false
    var ready = false
    var lastMouse = NSPoint(x: -1, y: -1)
    var lastSecure = false

    var dragStartMouse: NSPoint?
    var dragStartOrigin = NSPoint.zero
    var didDrag = false

    // 截图模式：--snapshot <out.png> [--demo <state>] [--lang zh|en|fr] [--scale n] [--delay 秒]
    var snapshotPath: String?
    var demoState: String?
    var scaleOverride: Double?

    // MARK: 设置

    // 生气灵敏度：每秒按几下算「太快」
    var temper: Int {
        get { let t = defaults.integer(forKey: "temper"); return t > 0 ? t : 5 }
        set { defaults.set(newValue, forKey: "temper") }
    }
    var scale: Double {
        get { if let o = scaleOverride { return o }; let s = defaults.double(forKey: "scale"); return s > 0 ? s : 0.85 }
        set { defaults.set(newValue, forKey: "scale") }
    }
    var soundOn: Bool {
        get { defaults.object(forKey: "sound") == nil ? true : defaults.bool(forKey: "sound") }
        set { defaults.set(newValue, forKey: "sound") }
    }
    var onTop: Bool {
        get { defaults.object(forKey: "onTop") == nil ? true : defaults.bool(forKey: "onTop") }
        set { defaults.set(newValue, forKey: "onTop") }
    }
    var clickThrough: Bool {
        get { defaults.bool(forKey: "clickThrough") }
        set { defaults.set(newValue, forKey: "clickThrough") }
    }

    var countKey: String {
        let f = DateFormatter()
        f.dateFormat = "yyyy-MM-dd"
        return "count-" + f.string(from: Date())
    }
    var todayCount: Int { defaults.integer(forKey: countKey) }

    // MARK: 启动

    func applicationDidFinishLaunching(_ note: Notification) {
        migrateOldSettings()
        let args = CommandLine.arguments
        func arg(_ name: String) -> String? {
            guard let i = args.firstIndex(of: name), i + 1 < args.count else { return nil }
            return args[i + 1]
        }
        snapshotPath = arg("--snapshot")
        demoState = arg("--demo")
        scaleOverride = arg("--scale").flatMap(Double.init)

        buildWindow()
        guard snapshotPath == nil else { return }

        buildStatusItem()
        installMouseHandling()
        installKeyMonitor()

        trusted = AXIsProcessTrusted()
        if !trusted {
            // 弹出系统的授权引导（只有授权了「辅助功能」才能收到全局按键）
            let opts = [kAXTrustedCheckOptionPrompt.takeUnretainedValue() as String: true] as CFDictionary
            _ = AXIsProcessTrustedWithOptions(opts)
        }

        let fast = Timer(timeInterval: 1.0 / 30.0, repeats: true) { [weak self] _ in self?.tickMouse() }
        RunLoop.main.add(fast, forMode: .common)
        let slow = Timer(timeInterval: 0.7, repeats: true) { [weak self] _ in self?.tickSlow() }
        RunLoop.main.add(slow, forMode: .common)
    }

    func webDirectory() -> URL {
        let fm = FileManager.default
        if let env = ProcessInfo.processInfo.environment["MOCHI_WEB"] { return URL(fileURLWithPath: env) }
        if let res = Bundle.main.resourceURL?.appendingPathComponent("web"),
           fm.fileExists(atPath: res.appendingPathComponent("index.html").path) { return res }
        return URL(fileURLWithPath: fm.currentDirectoryPath).appendingPathComponent("web")
    }

    func buildWindow() {
        let size = NSSize(width: viewBox.width * scale, height: viewBox.height * scale)
        panel = NSPanel(contentRect: NSRect(origin: .zero, size: size),
                        styleMask: [.borderless, .nonactivatingPanel],
                        backing: .buffered, defer: false)
        panel.isOpaque = false
        panel.backgroundColor = .clear
        panel.hasShadow = false
        panel.isFloatingPanel = true
        panel.hidesOnDeactivate = false
        panel.collectionBehavior = [.canJoinAllSpaces, .fullScreenAuxiliary, .stationary]
        panel.level = onTop ? .floating : .normal
        panel.ignoresMouseEvents = clickThrough

        let config = WKWebViewConfiguration()
        config.mediaTypesRequiringUserActionForPlayback = []
        config.userContentController.add(self, name: "native")
        webView = WKWebView(frame: NSRect(origin: .zero, size: size), configuration: config)
        webView.autoresizingMask = [.width, .height]
        webView.setValue(false, forKey: "drawsBackground")
        webView.navigationDelegate = self
        panel.contentView = webView

        let dir = webDirectory()
        webView.loadFileURL(dir.appendingPathComponent("index.html"), allowingReadAccessTo: dir)

        // 位置：上次的位置，否则屏幕右下角
        var origin: NSPoint
        let visible = NSScreen.main?.visibleFrame ?? NSRect(x: 0, y: 0, width: 1440, height: 900)
        if defaults.object(forKey: "x") != nil {
            origin = NSPoint(x: defaults.double(forKey: "x"), y: defaults.double(forKey: "y"))
            let frame = NSRect(origin: origin, size: size)
            if !NSScreen.screens.contains(where: { $0.visibleFrame.intersects(frame) }) {
                origin = NSPoint(x: visible.maxX - size.width - 40, y: visible.minY + 20)
            }
        } else {
            origin = NSPoint(x: visible.maxX - size.width - 40, y: visible.minY + 20)
        }
        panel.setFrameOrigin(origin)
        panel.orderFrontRegardless()
    }

    func js(_ code: String) {
        guard ready else { return }
        webView.evaluateJavaScript(code, completionHandler: nil)
    }

    func userContentController(_ c: WKUserContentController, didReceive message: WKScriptMessage) {}

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        ready = true
        js("cat.setLang('\(lang)'); cat.setTemper(\(temper)); cat.setSound(\(soundOn && snapshotPath == nil));")

        if let path = snapshotPath {
            if let demo = demoState { js("cat.demo('\(demo)')") }
            DispatchQueue.main.asyncAfter(deadline: .now() + (Double(CommandLine.arguments.firstIndex(of: "--delay").map { CommandLine.arguments[$0 + 1] } ?? "") ?? 1.6)) { self.takeSnapshot(to: path) }
            return
        }

        DispatchQueue.main.asyncAfter(deadline: .now() + 0.6) {
            if self.trusted {
                self.js("cat.sayKey('\(self.todayCount > 0 ? "back" : "hello")')")
            } else {
                self.js("cat.sayKey('needPerm', 7000)")
            }
        }
    }

    func say(_ text: String, ms: Int = 2600) {
        guard let data = try? JSONSerialization.data(withJSONObject: [text]),
              let json = String(data: data, encoding: .utf8) else { return }
        js("cat.say(\(json)[0], \(ms))")
    }

    func takeSnapshot(to path: String) {
        webView.takeSnapshot(with: nil) { image, _ in
            if let tiff = image?.tiffRepresentation, let rep = NSBitmapImageRep(data: tiff),
               let png = rep.representation(using: .png, properties: [:]) {
                try? png.write(to: URL(fileURLWithPath: path))
            } else {
                FileHandle.standardError.write("snapshot failed\n".data(using: .utf8)!)
            }
            NSApp.terminate(nil)
        }
    }

    // MARK: 键盘

    func installKeyMonitor() {
        if let m = keyMonitor { NSEvent.removeMonitor(m) }
        if let m = clickMonitor { NSEvent.removeMonitor(m) }
        // 全局鼠标 / 触控板点击：只告诉猫「左键还是右键」，不记录点在哪里
        clickMonitor = NSEvent.addGlobalMonitorForEvents(matching: [.leftMouseDown, .rightMouseDown]) { [weak self] event in
            self?.js("cat.mouseButton(\(event.type == .rightMouseDown ? 1 : 0))")
        }
        // 只读取 keyCode 来决定哪只爪子按下去；不记录、不保存、不上传任何按键内容。
        keyMonitor = NSEvent.addGlobalMonitorForEvents(matching: [.keyDown]) { [weak self] event in
            guard let self, !event.isARepeat else { return }
            let key = self.countKey
            let count = self.defaults.integer(forKey: key) + 1
            self.defaults.set(count, forKey: key)
            self.js("cat.key(\(event.keyCode), \(count))")
        }
    }

    // MARK: 鼠标

    func viewPoint(_ p: NSPoint) -> NSPoint {
        let f = panel.frame
        return NSPoint(x: (p.x - f.minX) / f.width * viewBox.width,
                       y: (f.maxY - p.y) / f.height * viewBox.height)
    }

    func tickMouse() {
        let m = NSEvent.mouseLocation
        guard m != lastMouse else { return }
        lastMouse = m
        let v = viewPoint(m)
        js("cat.mouse(\(Int(v.x)), \(Int(v.y)))")
    }

    func tickSlow() {
        let secure = IsSecureEventInputEnabled()
        if secure != lastSecure {
            lastSecure = secure
            js("cat.setSecure(\(secure))")
        }
        let now = AXIsProcessTrusted()
        if now != trusted {
            trusted = now
            if now {
                installKeyMonitor()
                js("cat.sayKey('permOk')")
            }
        }
    }

    func installMouseHandling() {
        let mask: NSEvent.EventTypeMask = [.leftMouseDown, .leftMouseDragged, .leftMouseUp, .rightMouseDown]
        NSEvent.addLocalMonitorForEvents(matching: mask) { [weak self] event in
            guard let self, event.window === self.panel else { return event }
            switch event.type {
            case .leftMouseDown:
                self.dragStartMouse = NSEvent.mouseLocation
                self.dragStartOrigin = self.panel.frame.origin
                self.didDrag = false
            case .leftMouseDragged:
                guard let start = self.dragStartMouse else { break }
                let m = NSEvent.mouseLocation
                let dx = m.x - start.x, dy = m.y - start.y
                if !self.didDrag && hypot(dx, dy) < 4 { break }
                self.didDrag = true
                self.panel.setFrameOrigin(NSPoint(x: self.dragStartOrigin.x + dx, y: self.dragStartOrigin.y + dy))
            case .leftMouseUp:
                if self.didDrag {
                    self.defaults.set(Double(self.panel.frame.origin.x), forKey: "x")
                    self.defaults.set(Double(self.panel.frame.origin.y), forKey: "y")
                } else if self.dragStartMouse != nil {
                    let v = self.viewPoint(NSEvent.mouseLocation)
                    self.js("cat.click(\(Int(v.x)), \(Int(v.y)))")
                }
                self.dragStartMouse = nil
            case .rightMouseDown:
                NSMenu.popUpContextMenu(self.buildMenu(), with: event, for: self.webView)
            default: break
            }
            return nil // 网页本身不需要处理鼠标事件
        }
    }

    // MARK: 菜单

    func buildStatusItem() {
        statusItem = NSStatusBar.system.statusItem(withLength: NSStatusItem.variableLength)
        statusItem.button?.image = menuBarIcon()
        statusItem.button?.toolTip = "Clawd"
        let menu = NSMenu()
        menu.delegate = menuRefresher
        menuRefresher.owner = self
        statusItem.menu = menu
    }
    let menuRefresher = MenuRefresher()

    func buildMenu() -> NSMenu {
        let menu = NSMenu()
        fill(menu)
        return menu
    }

    func fill(_ menu: NSMenu) {
        menu.removeAllItems()
        let info = NSMenuItem(title: L("今天敲了 \(todayCount) 下", "\(todayCount) keys today", "\(todayCount) touches aujourd’hui"), action: nil, keyEquivalent: "")
        info.isEnabled = false
        menu.addItem(info)
        menu.addItem(.separator())


        let temperMenu = NSMenu()
        for (n, title) in [(4, L("容易（每秒 4 下）", "Easy (4 keys/s)", "Facile (4 touches/s)")),
                           (5, L("普通（每秒 5 下）", "Normal (5 keys/s)", "Normal (5 touches/s)")),
                           (7, L("很难（每秒 7 下）", "Hard (7 keys/s)", "Difficile (7 touches/s)"))] {
            let item = NSMenuItem(title: title, action: #selector(pickTemper(_:)), keyEquivalent: "")
            item.target = self
            item.tag = n
            item.state = n == temper ? .on : .off
            temperMenu.addItem(item)
        }
        let temperItem = NSMenuItem(title: L("打多快会生气", "Gets angry at", "Se fâche à partir de"), action: nil, keyEquivalent: "")
        temperItem.submenu = temperMenu
        menu.addItem(temperItem)

        let sizeMenu = NSMenu()
        for s in sizes {
            let item = NSMenuItem(title: s.title, action: #selector(pickSize(_:)), keyEquivalent: "")
            item.target = self
            item.representedObject = s.scale
            item.state = abs(s.scale - scale) < 0.01 ? .on : .off
            sizeMenu.addItem(item)
        }
        let sizeItem = NSMenuItem(title: L("大小", "Size", "Taille"), action: nil, keyEquivalent: "")
        sizeItem.submenu = sizeMenu
        menu.addItem(sizeItem)

        menu.addItem(toggle(L("音效", "Sound", "Son"), soundOn, #selector(toggleSound)))
        menu.addItem(toggle(L("总在最前", "Always on top", "Toujours au premier plan"), onTop, #selector(toggleOnTop)))
        menu.addItem(toggle(L("鼠标穿透（从菜单栏 ✻ 关闭）", "Click-through (turn off from ✻ in the menu bar)", "Clic traversant (désactiver via ✻ dans la barre des menus)"), clickThrough, #selector(toggleClickThrough)))

        if !trusted {
            menu.addItem(.separator())
            let item = NSMenuItem(title: L("授权键盘监听…", "Allow keyboard access…", "Autoriser l’accès au clavier…"), action: #selector(openAccessibility), keyEquivalent: "")
            item.target = self
            menu.addItem(item)
        }
        menu.addItem(.separator())
        let quit = NSMenuItem(title: L("退出 Clawd", "Quit Clawd", "Quitter Clawd"), action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
        menu.addItem(quit)
    }

    func toggle(_ title: String, _ on: Bool, _ action: Selector) -> NSMenuItem {
        let item = NSMenuItem(title: title, action: action, keyEquivalent: "")
        item.target = self
        item.state = on ? .on : .off
        return item
    }

    @objc func pickTemper(_ sender: NSMenuItem) {
        temper = sender.tag
        js("cat.setTemper(\(temper))")
    }

    @objc func pickSize(_ sender: NSMenuItem) {
        guard let s = sender.representedObject as? Double else { return }
        scale = s
        let old = panel.frame
        let size = NSSize(width: viewBox.width * s, height: viewBox.height * s)
        // 保持猫的底边中点不动
        let origin = NSPoint(x: old.midX - size.width / 2, y: old.minY)
        panel.setFrame(NSRect(origin: origin, size: size), display: true)
        defaults.set(Double(origin.x), forKey: "x")
        defaults.set(Double(origin.y), forKey: "y")
    }

    @objc func toggleSound() {
        soundOn.toggle()
        js("cat.setSound(\(soundOn))")
    }

    @objc func toggleOnTop() {
        onTop.toggle()
        panel.level = onTop ? .floating : .normal
    }

    @objc func toggleClickThrough() {
        clickThrough.toggle()
        panel.ignoresMouseEvents = clickThrough
    }

    @objc func openAccessibility() {
        let url = URL(string: "x-apple.systempreferences:com.apple.preference.security?Privacy_Accessibility")!
        NSWorkspace.shared.open(url)
    }
}

final class MenuRefresher: NSObject, NSMenuDelegate {
    weak var owner: AppDelegate?
    func menuNeedsUpdate(_ menu: NSMenu) { owner?.fill(menu) }
}

let app = NSApplication.shared
let delegate = AppDelegate()
app.delegate = delegate
app.setActivationPolicy(.accessory)
app.run()
