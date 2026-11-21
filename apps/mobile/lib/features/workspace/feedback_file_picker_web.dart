import 'dart:async';
import 'dart:js_interop';
import 'dart:typed_data';

// web is already resolved through the map stack.
// ignore: depend_on_referenced_packages
import 'package:web/web.dart' as web;

Future<(String, Uint8List)?> pickFeedbackFile() async {
  final input = web.HTMLInputElement()
    ..type = 'file'
    ..accept = 'image/jpeg,image/png,image/webp,video/mp4';
  final result = Completer<web.File?>();
  input.addEventListener(
    'change',
    ((web.Event _) {
      result.complete(input.files?.item(0));
    }).toJS,
  );
  input.addEventListener(
    'cancel',
    ((web.Event _) {
      result.complete(null);
    }).toJS,
  );
  input.click();
  final file = await result.future;
  if (file == null) return null;
  if (file.size > 15 * 1024 * 1024) {
    throw const FormatException('Tệp vượt quá 15 MB');
  }
  return (file.name, (await file.arrayBuffer().toDart).toDart.asUint8List());
}
