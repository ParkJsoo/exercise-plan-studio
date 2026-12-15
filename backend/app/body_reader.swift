import Foundation
import Vision
import PDFKit
import ImageIO
import CoreGraphics

// Original document bytes are read from stdin and never written to a file.
struct Line: Codable { let text: String; let page: Int; let region: [Double] }
struct Result: Codable { let lines: [Line]; let focused: [Line] }
func fail(_ message: String) -> Never {
    FileHandle.standardError.write(Data(message.utf8)); exit(1)
}
let data = FileHandle.standardInput.readDataToEndOfFile()
if data.count > 10 * 1024 * 1024 { fail("size") }
let kind = CommandLine.arguments.last ?? ""
var images: [CGImage] = []
if kind == "application/pdf" {
    guard let doc = PDFDocument(data: data), !doc.isLocked, doc.pageCount == 1,
          let page = doc.page(at: 0) else { fail("pdf") }
    let bounds = page.bounds(for: .mediaBox)
    guard bounds.width > 0, bounds.height > 0, bounds.width < 20000, bounds.height < 20000 else { fail("dimensions") }
    let scale = min(2000 / bounds.width, 2800 / bounds.height)
    let width = Int(bounds.width * scale), height = Int(bounds.height * scale)
    guard let context = CGContext(data: nil, width: width, height: height, bitsPerComponent: 8,
                                  bytesPerRow: 0, space: CGColorSpaceCreateDeviceRGB(),
                                  bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue) else { fail("render") }
    context.setFillColor(CGColor(gray: 1, alpha: 1)); context.fill(CGRect(x: 0, y: 0, width: width, height: height))
    context.scaleBy(x: scale, y: scale); context.translateBy(x: -bounds.minX, y: -bounds.minY)
    page.draw(with: .mediaBox, to: context)
    guard let image = context.makeImage() else { fail("render") }; images.append(image)
} else {
    guard let source = CGImageSourceCreateWithData(data as CFData, nil),
          let properties = CGImageSourceCopyPropertiesAtIndex(source, 0, nil) as? [CFString: Any],
          let width = properties[kCGImagePropertyPixelWidth] as? Int,
          let height = properties[kCGImagePropertyPixelHeight] as? Int,
          width > 0, height > 0, width <= 12000, height <= 12000, width * height <= 40000000 else { fail("image") }
    let options: [CFString: Any] = [kCGImageSourceCreateThumbnailFromImageAlways: true,
                                  kCGImageSourceThumbnailMaxPixelSize: 2800,
                                  kCGImageSourceCreateThumbnailWithTransform: true]
    guard let image = CGImageSourceCreateThumbnailAtIndex(source, 0, options as CFDictionary) else { fail("image") }
    images.append(image)
}
// Vision reports boxes relative to the requested region, from its lower left.
// Both passes must use the original page's top-left coordinates at the API.
func recognize(_ image: CGImage, in area: CGRect) throws -> [Line] {
    let request = VNRecognizeTextRequest()
    request.recognitionLevel = .accurate
    request.recognitionLanguages = ["ko-KR", "en-US"]
    request.usesLanguageCorrection = false
    request.regionOfInterest = area
    try VNImageRequestHandler(cgImage: image).perform([request])
    return (request.results ?? []).compactMap { observation in
        guard let text = observation.topCandidates(1).first?.string else { return nil }
        let r = observation.boundingBox
        return Line(text: text, page: 1, region: [
            area.minX + r.minX * area.width, 1 - (area.minY + r.maxY * area.height),
            r.width * area.width, r.height * area.height
        ])
    }
}

guard let image = images.first,
      let lines = try? recognize(image, in: CGRect(x: 0, y: 0, width: 1, height: 1)) else { fail("ocr") }
var focused: [Line] = []
if lines.contains(where: { $0.text.lowercased() == "[inbody270s]" }) {
    // Keep the device and timestamp in view so both passes can be checked.
    let panel = CGRect(x: 0.01, y: 0.45, width: 0.61, height: 0.54)
    focused = (try? recognize(image, in: panel)) ?? []
}
guard let result = try? JSONEncoder().encode(Result(lines: lines, focused: focused)) else { fail("encode") }
FileHandle.standardOutput.write(result)
