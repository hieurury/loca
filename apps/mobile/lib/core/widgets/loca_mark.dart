import 'package:flutter/material.dart';

class LocaMark extends StatelessWidget {
  const LocaMark({super.key, required this.size});

  final double size;

  @override
  Widget build(BuildContext context) {
    return ClipRRect(
      borderRadius: BorderRadius.circular(size * .25),
      child: Image.asset(
        'assets/brand/loca_icon.png',
        width: size,
        height: size,
        excludeFromSemantics: true,
      ),
    );
  }
}
