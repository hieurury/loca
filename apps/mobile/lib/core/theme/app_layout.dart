import 'package:flutter/material.dart';

class AppLayout {
  AppLayout._();
  static const double xs = 4, sm = 8, md = 12, lg = 16, xl = 24, xxl = 32;
  static const double control = 48,
      thumbnail = 64,
      cover = 128,
      panelWidth = 480;
  static const Duration fast = Duration(milliseconds: 180);
  static const Duration motion = Duration(milliseconds: 280);
  static Duration duration(BuildContext context) =>
      MediaQuery.disableAnimationsOf(context) ? Duration.zero : motion;
}
