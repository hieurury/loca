import 'package:flutter/services.dart';

const _channel = MethodChannel('loca/feedback-files');

Future<(String, Uint8List)?> pickFeedbackFile() async {
  final file = await _channel.invokeMapMethod<String, dynamic>('pick');
  return file == null
      ? null
      : (file['name'] as String, file['bytes'] as Uint8List);
}
