import Flutter
import UIKit
import UniformTypeIdentifiers

@main
@objc class AppDelegate: FlutterAppDelegate, FlutterImplicitEngineDelegate, UIDocumentPickerDelegate {
  private var pendingFile: FlutterResult?
  private let fileLimit = 15 * 1024 * 1024
  override func application(
    _ application: UIApplication,
    didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]?
  ) -> Bool {
    return super.application(application, didFinishLaunchingWithOptions: launchOptions)
  }

  func didInitializeImplicitFlutterEngine(_ engineBridge: FlutterImplicitEngineBridge) {
    GeneratedPluginRegistrant.register(with: engineBridge.pluginRegistry)
    guard let registrar = engineBridge.pluginRegistry.registrar(forPlugin: "LocaFeedbackFiles") else { return }
    let channel = FlutterMethodChannel(name: "loca/feedback-files", binaryMessenger: registrar.messenger())
    channel.setMethodCallHandler { [weak self] call, result in
      guard call.method == "pick" else { result(FlutterMethodNotImplemented); return }
      guard let self, self.pendingFile == nil,
            let scene = UIApplication.shared.connectedScenes.compactMap({ $0 as? UIWindowScene })
              .first(where: { $0.activationState == .foregroundActive }),
            var controller = scene.windows.first(where: { $0.isKeyWindow })?.rootViewController
      else { result(FlutterError(code: "unavailable", message: "Không mở được trình chọn tệp", details: nil)); return }
      while let presented = controller.presentedViewController { controller = presented }
      let types: [UTType] = [.jpeg, .png, .webP, .mpeg4Movie]
      let picker = UIDocumentPickerViewController(forOpeningContentTypes: types, asCopy: true)
      picker.delegate = self
      self.pendingFile = result
      controller.present(picker, animated: true)
    }
  }

  func documentPickerWasCancelled(_ controller: UIDocumentPickerViewController) {
    pendingFile?(nil)
    pendingFile = nil
  }

  func documentPicker(_ controller: UIDocumentPickerViewController, didPickDocumentsAt urls: [URL]) {
    guard let reply = pendingFile else { return }
    pendingFile = nil
    guard let url = urls.first else { reply(nil); return }
    DispatchQueue.global(qos: .userInitiated).async {
      do {
        let handle = try FileHandle(forReadingFrom: url)
        defer { try? handle.close() }
        guard let bytes = try handle.read(upToCount: self.fileLimit + 1),
              !bytes.isEmpty, bytes.count <= self.fileLimit
        else { throw CocoaError(.fileReadTooLarge) }
        DispatchQueue.main.async {
          reply(["name": url.lastPathComponent, "bytes": FlutterStandardTypedData(bytes: bytes)])
        }
      } catch {
        DispatchQueue.main.async {
          reply(FlutterError(code: "invalid-file", message: "Không đọc được tệp hoặc tệp vượt quá 15 MB", details: nil))
        }
      }
    }
  }
}
