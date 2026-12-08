// 生成 App 图标：深色终端底 + 像素 Clawd 站在像素键盘上。
// 用法：swift scripts/make_icon.swift Resources/AppIcon.iconset && iconutil -c icns Resources/AppIcon.iconset
import AppKit

// Clawd 的象限网格（和 web/clawd.js 一致）：16 列 × 5 行，每个象限宽:高 = 1:2
let body: [(row: Int, from: Int, to: Int)] = [(0, 2, 13), (1, 2, 13), (2, 0, 15), (3, 2, 13)]
let eyes = [(1, 4), (1, 11)]
let legs = [3, 5, 10, 12]

let orange = NSColor(srgbRed: 0xD7 / 255.0, green: 0x77 / 255.0, blue: 0x57 / 255.0, alpha: 1)
let bgTop = NSColor(srgbRed: 0x33 / 255.0, green: 0x31 / 255.0, blue: 0x2E / 255.0, alpha: 1)
let bgBottom = NSColor(srgbRed: 0x1E / 255.0, green: 0x1D / 255.0, blue: 0x1B / 255.0, alpha: 1)
let keyCream = NSColor(srgbRed: 0xF3 / 255.0, green: 0xF1 / 255.0, blue: 0xEA / 255.0, alpha: 1)
let plate = NSColor(srgbRed: 0x12 / 255.0, green: 0x12 / 255.0, blue: 0x11 / 255.0, alpha: 1)

func render(_ px: Int) -> NSBitmapImageRep {
    let rep = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: px, pixelsHigh: px, bitsPerSample: 8,
                               samplesPerPixel: 4, hasAlpha: true, isPlanar: false, colorSpaceName: .deviceRGB,
                               bytesPerRow: 0, bitsPerPixel: 0)!
    NSGraphicsContext.saveGraphicsState()
    let ctx = NSGraphicsContext(bitmapImageRep: rep)!
    NSGraphicsContext.current = ctx
    ctx.imageInterpolation = .none
    let s = CGFloat(px) / 1024

    // macOS 图标网格：824×824 的圆角方块，四周留 100
    let tile = NSRect(x: 100 * s, y: 100 * s, width: 824 * s, height: 824 * s)
    let shape = NSBezierPath(roundedRect: tile, xRadius: 185 * s, yRadius: 185 * s)
    NSGradient(starting: bgTop, ending: bgBottom)!.draw(in: shape, angle: -90)

    // 像素网格：一个象限 = 34 × 68（图标坐标，原点在左下）
    let qw: CGFloat = 34 * s, qh: CGFloat = 68 * s
    let originX = 512 * s - 8 * qw
    let topY = 760 * s                      // 第 0 行的上沿
    func cell(_ r: Int, _ c: Int, _ color: NSColor, dy: CGFloat = 0) {
        color.setFill()
        NSRect(x: originX + CGFloat(c) * qw, y: topY - CGFloat(r + 1) * qh + dy, width: qw, height: qh).fill()
    }
    for b in body { for c in b.from...b.to where !eyes.contains(where: { $0 == (b.row, c) }) { cell(b.row, c, orange) } }
    for c in legs { cell(4, c, orange) }

    // 像素键盘：深色底板 + 两排米色键帽，Clawd 站在它后面
    let kbTop = topY - 5 * qh + 6 * s
    plate.setFill()
    NSBezierPath(roundedRect: NSRect(x: 220 * s, y: kbTop - 150 * s, width: 584 * s, height: 150 * s), xRadius: 26 * s, yRadius: 26 * s).fill()
    let keyW: CGFloat = 46 * s, keyH: CGFloat = 46 * s, gap: CGFloat = 12 * s
    for row in 0..<2 {
        let y = kbTop - 30 * s - CGFloat(row + 1) * keyH - CGFloat(row) * gap + 6 * s
        var x = 250 * s
        let count = row == 0 ? 9 : 8
        for k in 0..<count {
            var w = keyW
            if row == 1 && k == 3 { w = keyW * 2 + gap }   // 空格键
            ((row == 0 && k == 0) ? orange : keyCream).setFill()
            NSRect(x: x, y: y, width: w, height: keyH).fill()
            x += w + gap
        }
    }
    NSGraphicsContext.restoreGraphicsState()
    return rep
}

let out = CommandLine.arguments[1]
try? FileManager.default.createDirectory(atPath: out, withIntermediateDirectories: true)
for (name, px) in [("16x16", 16), ("16x16@2x", 32), ("32x32", 32), ("32x32@2x", 64), ("128x128", 128),
                   ("128x128@2x", 256), ("256x256", 256), ("256x256@2x", 512), ("512x512", 512), ("512x512@2x", 1024)] {
    let data = render(px).representation(using: .png, properties: [:])!
    try! data.write(to: URL(fileURLWithPath: "\(out)/icon_\(name).png"))
}
print("wrote \(out)")
