import 'package:flutter/material.dart';

class AppLayout {
  AppLayout._();
  static const double xs = 4, sm = 8, md = 12, lg = 16, xl = 24, xxl = 32;
  static const double control = 48,
      thumbnail = 64,
      cover = 128,
      panelWidth = 480;
  static const double nearbyCardWidth = 280, nearbyCardHeight = 144;
  // Mobile map composition: compact services and comfortable touch targets.
  static const double serviceAvatar = 40,
      icon = 20,
      iconSmall = 16,
      sheetRadius = 28,
      cardRadius = 20;
  static const double categoryArtHeight = 48, authArtHeight = 80;
  static const double sheetMaxFraction = .55, controlsTopFraction = .24;
  static const double mapMarkerScale = 1.70,
      selectedMapMarkerScale = 2.10,
      mapLabelScale = 1.75;
  // Native icon offsets are logical pixels; PNG dimensions are image pixels.
  static const double mobilePopoverOffset = -10, fixedPopoverOffset = -26;
  static const Duration fast = Duration(milliseconds: 180);
  static const Duration motion = Duration(milliseconds: 280);
  static Duration duration(BuildContext context) =>
      MediaQuery.disableAnimationsOf(context) ? Duration.zero : motion;
}
