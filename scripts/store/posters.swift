// macOS command line tool. Compose localized App Store pages from the full simulator captures.
import AppKit
import ImageIO
import UniformTypeIdentifiers

struct Page {
    let screen: String, pose: String
    let ru: [String], en: [String]
    let top: Int, bottom: Int
}

let pages = [
    Page(screen: "today", pose: "03-water", ru: ["Весь день", "на одном экране"], en: ["Your day", "at a glance"], top: 0xFFA432, bottom: 0xFFD990),
    Page(screen: "food", pose: "09-nutrition", ru: ["Порции", "и калории"], en: ["Portions", "and calories"], top: 0xFFD680, bottom: 0xFFB36C),
    Page(screen: "library", pose: "06-tip", ru: ["60 упражнений", "с иллюстрациями"], en: ["60 illustrated", "exercises"], top: 0xA9E3C0, bottom: 0xE2F0C0),
    Page(screen: "timer", pose: "04-workout", ru: ["Отдых между", "подходами"], en: ["Time your rest", "between sets"], top: 0xFFAE82, bottom: 0xFFD9A4),
    Page(screen: "progress", pose: "10-progress", ru: ["История", "замеров"], en: ["Track your", "measurements"], top: 0xFFC856, bottom: 0xFFE7AE),
]
func color(_ hex: Int) -> NSColor {
    NSColor(srgbRed: CGFloat(hex >> 16) / 255, green: CGFloat((hex >> 8) & 255) / 255,
            blue: CGFloat(hex & 255) / 255, alpha: 1)
}
let cocoa = color(0x392419)
func label(_ string: String, size: CGFloat, weight: NSFont.Weight) -> NSAttributedString {
    let base = NSFont.systemFont(ofSize: size, weight: weight)
    let rounded = base.fontDescriptor.withDesign(.rounded) ?? base.fontDescriptor
    return NSAttributedString(string: string, attributes: [
        .font: NSFont(descriptor: rounded, size: size) ?? base,
        .kern: -0.027 * size, .foregroundColor: cocoa,
    ])
}
func render(_ width: Int, _ height: Int, _ draw: (CGContext) -> Void) -> CGImage {
    let ctx = CGContext(data: nil, width: width, height: height, bitsPerComponent: 8, bytesPerRow: 0,
                        space: CGColorSpace(name: CGColorSpace.sRGB)!,
                        bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue)!
    ctx.interpolationQuality = .high
    NSGraphicsContext.saveGraphicsState()
    NSGraphicsContext.current = NSGraphicsContext(cgContext: ctx, flipped: false)
    draw(ctx)
    NSGraphicsContext.restoreGraphicsState()
    return ctx.makeImage()!
}
func read(_ path: URL) -> CGImage {
    guard let src = CGImageSourceCreateWithURL(path as CFURL, nil),
          let image = CGImageSourceCreateImageAtIndex(src, 0, nil) else { fatalError(path.path) }
    return image
}
func save(_ image: CGImage, at url: URL) {
    let dest = CGImageDestinationCreateWithURL(url as CFURL, UTType.png.identifier as CFString, 1, nil)!
    CGImageDestinationAddImage(dest, image, nil)
    precondition(CGImageDestinationFinalize(dest))
}
func scaled(_ image: CGImage, _ width: Int) -> CGImage {
    let height = image.height * width / image.width
    return render(width, height) { ctx in ctx.draw(image, in: CGRect(x: 0, y: 0, width: width, height: height)) }
}
func poster(_ page: Page, _ locale: String, _ pad: Bool, _ capture: CGImage, _ mascot: CGImage) -> CGImage {
    let width: CGFloat = pad ? 2064 : 1320, height: CGFloat = pad ? 2752 : 2868
    precondition(capture.width == Int(width) && capture.height == Int(height))
    return render(Int(width), Int(height)) { ctx in
        let gradient = CGGradient(colorsSpace: CGColorSpace(name: CGColorSpace.sRGB),
                                  colors: [color(page.bottom).cgColor, color(page.top).cgColor] as CFArray,
                                  locations: [0, 1])!
        ctx.drawLinearGradient(gradient, start: .zero, end: CGPoint(x: 0, y: height), options: [])
        // A single, oversized citrus silhouette behind the live screen.
        ctx.setFillColor(NSColor.white.withAlphaComponent(0.20).cgColor)
        ctx.fillEllipse(in: CGRect(x: -width * 0.41, y: -width * 0.30, width: width * 1.82, height: width * 1.82))
        let screenWidth: CGFloat = pad ? 1584 : 1028
        // The iPad system date follows the simulator region, independently of ChebuFit.
        // Keep the entire app area in frame and retain untouched captures alongside the pages.
        let header = pad ? 58 * screenWidth / width : 0
        let screen = CGRect(x: (width - screenWidth) / 2, y: pad ? 93 : 86,
                            width: screenWidth, height: screenWidth * height / width - header)
        let inset = pad ? screen.minX - 20 : 80
        let headTop = height - (pad ? 64 : 66)
        let artSize: CGFloat = pad ? 560 : 445
        let artX = pad ? screen.maxX - artSize + 48 : width - artSize - 12
        let lines = locale == "ru" ? page.ru : page.en
        var size: CGFloat = pad ? 136 : 113
        let maxWidth = artX - inset + 8
        while lines.contains(where: { label($0, size: size, weight: .heavy).size().width > maxWidth }) { size -= 1 }
        let fruit = CGRect(x: inset + 2, y: headTop - 51, width: 43, height: 43)
        ctx.setFillColor(color(0xE3570B).cgColor)
        ctx.fillEllipse(in: fruit)
        ctx.saveGState()
        ctx.translateBy(x: fruit.midX, y: fruit.maxY - 5)
        ctx.rotate(by: 0.47)
        ctx.setFillColor(color(0x226544).cgColor)
        ctx.fillEllipse(in: CGRect(x: 0, y: 0, width: 30, height: 13))
        ctx.restoreGState()
        label("ChebuFit", size: 53, weight: .bold).draw(at: CGPoint(x: inset + 59, y: headTop - 61))
        let middleY = (headTop - 68 + screen.maxY + 10) / 2
        for (i, line) in lines.enumerated() {
            let text = label(line, size: size, weight: .heavy)
            text.draw(at: CGPoint(x: inset, y: middleY + (0.5 - CGFloat(i)) * size * 1.04 - text.size().height / 2))
        }
        let scale = artSize / CGFloat(max(mascot.width, mascot.height))
        let w = CGFloat(mascot.width) * scale, h = CGFloat(mascot.height) * scale
        ctx.draw(mascot, in: CGRect(x: artX + (artSize - w) / 2, y: screen.maxY + 13, width: w, height: h))
        let radius: CGFloat = pad ? 44 : 116
        ctx.saveGState()
        ctx.setShadow(offset: CGSize(width: 0, height: -19), blur: 45, color: cocoa.withAlphaComponent(0.24).cgColor)
        cocoa.setFill()
        NSBezierPath(roundedRect: screen.insetBy(dx: -15, dy: -15), xRadius: radius + 15, yRadius: radius + 15).fill()
        ctx.restoreGState()
        NSBezierPath(roundedRect: screen, xRadius: radius, yRadius: radius).addClip()
        ctx.draw(capture, in: CGRect(x: screen.minX, y: screen.minY, width: screen.width, height: screen.height + header))
    }
}

let args = CommandLine.arguments
if args.count == 4 && args[1] == "proof" {
    save(scaled(read(URL(fileURLWithPath: args[2])), 440), at: URL(fileURLWithPath: args[3]))
    exit(0)
}
let sample = args.count == 5 && args[4] == "--sample"
precondition(args.count == 4 || sample, "posters captures mascotDirectory destination [--sample]")
let source = URL(fileURLWithPath: args[1]), art = URL(fileURLWithPath: args[2]), out = URL(fileURLWithPath: args[3])
let fm = FileManager.default
for device in ["iphone", "ipad"] {
    for locale in ["ru", "en"] {
        let folder = out.appendingPathComponent(device + "/" + locale)
        try fm.createDirectory(at: folder, withIntermediateDirectories: true)
        try fm.createDirectory(at: out.appendingPathComponent("preview"), withIntermediateDirectories: true)
        for (index, page) in pages.enumerated() {
            try autoreleasepool {
                let name = "0\(index + 1)-\(page.screen).png"
                let path = source.appendingPathComponent("\(device)/\(locale)-\(page.screen).png")
                if sample && !fm.fileExists(atPath: path.path) { return }
                let raw = read(path)
                let image = poster(page, locale, device == "ipad", raw, read(art.appendingPathComponent("CHEBU-\(page.pose).png")))
                let destination = folder.appendingPathComponent(name)
                guard !fm.fileExists(atPath: destination.path) else { throw CocoaError(.fileWriteFileExists) }
                save(image, at: destination)
                save(scaled(image, 400), at: out.appendingPathComponent("preview/\(device)-\(locale)-\(page.screen).png"))
                print(device, locale, name, image.width, image.height)
            }
        }
    }
}
