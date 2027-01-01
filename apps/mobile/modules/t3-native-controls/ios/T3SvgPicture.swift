import UIKit

/// CoreSVG is private, so its C functions are looked up at runtime, as SDWebImageSVGCoder does.
enum T3SvgPicture {
  private typealias CreateDocument = @convention(c) (CFData, CFDictionary?) -> OpaquePointer?
  private typealias ReleaseDocument = @convention(c) (OpaquePointer) -> Void
  private typealias CanvasSize = @convention(c) (OpaquePointer) -> CGSize
  private typealias DrawDocument = @convention(c) (CGContext, OpaquePointer) -> Void

  private struct CoreSVG {
    let create: CreateDocument
    let release: ReleaseDocument
    let canvasSize: CanvasSize
    let draw: DrawDocument
  }

  private enum Failure: LocalizedError {
    case unavailable
    case unreadable

    var errorDescription: String? {
      switch self {
      case .unavailable: "CoreSVG is unavailable."
      case .unreadable: "Could not read the SVG."
      }
    }
  }

  private static let coreSVG: CoreSVG? = {
    let handle = UnsafeMutableRawPointer(bitPattern: -2)  // RTLD_DEFAULT
    guard let create = dlsym(handle, "CGSVGDocumentCreateFromData"),
      let release = dlsym(handle, "CGSVGDocumentRelease"),
      let canvasSize = dlsym(handle, "CGSVGDocumentGetCanvasSize"),
      let draw = dlsym(handle, "CGContextDrawSVGDocument")
    else { return nil }
    return CoreSVG(
      create: unsafeBitCast(create, to: CreateDocument.self),
      release: unsafeBitCast(release, to: ReleaseDocument.self),
      canvasSize: unsafeBitCast(canvasSize, to: CanvasSize.self),
      draw: unsafeBitCast(draw, to: DrawDocument.self))
  }()

  /// The bitmap is freed before this returns, so a long run of pictures needs the memory of one.
  static func draw(_ svg: String, width: Double, to file: URL) throws {
    try autoreleasepool {
      try png(Data(svg.utf8), width: width).write(to: file, options: .atomic)
    }
  }

  private static func png(_ svg: Data, width: Double) throws -> Data {
    guard let coreSVG else { throw Failure.unavailable }
    guard let document = coreSVG.create(svg as CFData, nil) else { throw Failure.unreadable }
    defer { coreSVG.release(document) }
    let canvas = coreSVG.canvasSize(document)
    guard canvas.width > 0, canvas.height > 0, width > 0 else { throw Failure.unreadable }
    let scale = width / canvas.width
    let size = CGSize(width: width, height: (canvas.height * scale).rounded())
    let format = UIGraphicsImageRendererFormat()
    format.scale = 1
    format.opaque = false
    // Extended range would double the size of every bitmap.
    format.preferredRange = .standard
    return UIGraphicsImageRenderer(size: size, format: format).pngData { context in
      let cg = context.cgContext
      // CoreSVG draws from the bottom left; the renderer starts at the top left.
      cg.translateBy(x: 0, y: size.height)
      cg.scaleBy(x: scale, y: -scale)
      coreSVG.draw(cg, document)
    }
  }
}
