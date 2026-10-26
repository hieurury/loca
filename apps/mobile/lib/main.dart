import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import 'core/theme/app_theme.dart';
import 'features/workspace/mobile_workspace.dart';

void main() {
  WidgetsFlutterBinding.ensureInitialized();

  // Đặt thanh trạng thái trong suốt mượt mà
  SystemChrome.setSystemUIOverlayStyle(
    const SystemUiOverlayStyle(
      statusBarColor: Colors.transparent,
      statusBarIconBrightness: Brightness.dark,
    ),
  );

  runApp(const LocaApp());
}

class LocaApp extends StatefulWidget {
  final WidgetBuilder? mapBuilder;

  const LocaApp({super.key, this.mapBuilder});

  @override
  State<LocaApp> createState() => _LocaAppState();
}

class _LocaAppState extends State<LocaApp> {
  ThemeMode _themeMode = ThemeMode.light;

  void _toggleTheme() {
    setState(() {
      _themeMode = _themeMode == ThemeMode.light
          ? ThemeMode.dark
          : ThemeMode.light;
    });
  }

  @override
  Widget build(BuildContext context) {
    final isDark = _themeMode == ThemeMode.dark;

    return AnnotatedRegion<SystemUiOverlayStyle>(
      value: SystemUiOverlayStyle(
        statusBarColor: Colors.transparent,
        statusBarIconBrightness: isDark ? Brightness.light : Brightness.dark,
        systemNavigationBarColor: isDark
            ? AppTheme.darkTheme.colorScheme.surface
            : AppTheme.lightTheme.colorScheme.surface,
        systemNavigationBarIconBrightness: isDark
            ? Brightness.light
            : Brightness.dark,
      ),
      child: MaterialApp(
        title: 'LOCA',
        debugShowCheckedModeBanner: false,
        theme: AppTheme.lightTheme,
        darkTheme: AppTheme.darkTheme,
        themeMode: _themeMode,
        home: MobileWorkspace(
          onToggleTheme: _toggleTheme,
          isDark: isDark,
          mapBuilder: widget.mapBuilder,
        ),
      ),
    );
  }
}
