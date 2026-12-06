import 'package:flutter/material.dart';

import 'ai_models.dart';

/// Normalize Vietnamese text to lowercase ASCII-ish form for entity matching.
String normalizeVietnameseForMatch(String input) {
  const from =
      'àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ'
      'ÀÁẠẢÃÂẦẤẬẨẪĂẰẮẶẲẴÈÉẸẺẼÊỀẾỆỂỄÌÍỊỈĨÒÓỌỎÕÔỒỐỘỔỖƠỜỚỢỞỠÙÚỤỦŨƯỪỨỰỬỮỲÝỴỶỸĐ';
  const to =
      'aaaaaaaaaaaaaaaaaeeeeeeeeeeeiiiiiooooooooooooooooouuuuuuuuuuuyyyyyd'
      'aaaaaaaaaaaaaaaaaeeeeeeeeeeeiiiiiooooooooooooooooouuuuuuuuuuuyyyyyd';
  final buf = StringBuffer();
  for (var i = 0; i < input.length; i++) {
    final idx = from.indexOf(input[i]);
    buf.write(idx >= 0 ? to[idx] : input[i].toLowerCase());
  }
  return buf
      .toString()
      .replaceAll(RegExp(r'[^a-z0-9\s]'), ' ')
      .replaceAll(RegExp(r'\s+'), ' ')
      .trim();
}

final _exclusionCueRegex = RegExp(
  r'(?:^|\s)(?:ngoai tru|ngoai|tru|loai tru|bo qua|khong tinh|khong lay|thay vi|khac voi|khac)\s*$',
);

final _negativeNoteRegex = RegExp(
  r'\b(?:khong ban|khong phuc vu|khong chuyen|khong co mon|chua phuc vu|khong phai)\b',
);

/// Returns true if [entityName] is positively mentioned in [text] (not solely
/// inside an exclusion clause like "Ngoài X..." or a negative note).
bool hasPositiveEntityMention(String text, String entityName) {
  final normText = normalizeVietnameseForMatch(text);
  final normName = normalizeVietnameseForMatch(entityName);
  if (normText.isEmpty || normName.length < 2) return false;

  var offset = 0;
  while (offset < normText.length) {
    final idx = normText.indexOf(normName, offset);
    if (idx < 0) break;
    final prefixStart = (idx - 28).clamp(0, idx);
    final prefix = normText.substring(prefixStart, idx);
    final suffixEnd = (idx + normName.length + 48).clamp(0, normText.length);
    final suffix = normText.substring(idx + normName.length, suffixEnd);

    final excludedByPrefix = _exclusionCueRegex.hasMatch(prefix);
    final negatedInSuffix = _negativeNoteRegex.hasMatch(suffix);
    if (!excludedByPrefix && !negatedInSuffix) {
      return true;
    }
    offset = idx + normName.length;
  }
  return false;
}

sealed class AiMarkdownSegment {
  const AiMarkdownSegment();
}

class AiMarkdownTextSegment extends AiMarkdownSegment {
  final String markdown;
  const AiMarkdownTextSegment(this.markdown);
}

class AiMarkdownEntitySegment extends AiMarkdownSegment {
  final AiReferenceItem ref;
  const AiMarkdownEntitySegment(this.ref);
}

bool _isBulletBlock(String block) {
  final lines = block
      .split('\n')
      .map((l) => l.trim())
      .where((l) => l.isNotEmpty)
      .toList();
  if (lines.isEmpty) return false;
  return lines.every(
    (l) =>
        l.startsWith('- ') ||
        l.startsWith('* ') ||
        l.startsWith('• '),
  );
}

bool _isOrderedHeader(String line) =>
    RegExp(r'^\d+\.\s+').hasMatch(line.trim());

/// Splits [markdown] into logical blocks and interleaves matching [refs]
/// immediately after their intro + detail bullets (matching Web behavior).
List<AiMarkdownSegment> interleaveMarkdownWithEntities(
  String markdown,
  List<AiReferenceItem> refs,
) {
  final trimmed = markdown.trim();
  if (trimmed.isEmpty) return const [];
  if (refs.isEmpty) return [AiMarkdownTextSegment(trimmed)];

  // Split into paragraph/list blocks, also separating numbered list items so
  // each numbered entry can hold its own inline entity card.
  final rawBlocks = <String>[];
  final lines = trimmed.split('\n');
  final current = <String>[];

  void flush() {
    if (current.isEmpty) return;
    final joined = current.join('\n').trim();
    if (joined.isNotEmpty) rawBlocks.add(joined);
    current.clear();
  }

  for (final line in lines) {
    final t = line.trim();
    if (t.isEmpty) {
      flush();
      continue;
    }
    if (_isOrderedHeader(t) && current.isNotEmpty) {
      flush();
    }
    current.add(line);
  }
  flush();

  // Track which refs are placed and suppress refs only mentioned negatively.
  final eligibleRefs = <AiReferenceItem>[
    for (final ref in refs)
      if (hasPositiveEntityMention(trimmed, ref.name)) ref,
  ];
  final placedIds = <String>{};
  final segments = <AiMarkdownSegment>[];

  // Sort longest name first to avoid substring collisions.
  final sortedRefs = [...eligibleRefs]
    ..sort((a, b) => b.name.length.compareTo(a.name.length));

  var i = 0;
  while (i < rawBlocks.length) {
    final block = rawBlocks[i];
    final matchedInBlock = <AiReferenceItem>[];
    for (final ref in sortedRefs) {
      if (placedIds.contains(ref.id)) continue;
      if (hasPositiveEntityMention(block, ref.name)) {
        matchedInBlock.add(ref);
      }
    }

    // If this block introduces an entity and the next block is a detail bullet
    // list that doesn't introduce another entity, keep the bullets above card.
    final combinedBlocks = <String>[block];
    if (matchedInBlock.isNotEmpty &&
        i + 1 < rawBlocks.length &&
        _isBulletBlock(rawBlocks[i + 1])) {
      final nextBlock = rawBlocks[i + 1];
      final nextHasOtherEntity = sortedRefs.any(
        (ref) =>
            !placedIds.contains(ref.id) &&
            !matchedInBlock.any((m) => m.id == ref.id) &&
            hasPositiveEntityMention(nextBlock, ref.name),
      );
      if (!nextHasOtherEntity) {
        combinedBlocks.add(nextBlock);
        i++;
      }
    }

    segments.add(AiMarkdownTextSegment(combinedBlocks.join('\n\n')));
    for (final ref in matchedInBlock) {
      placedIds.add(ref.id);
      segments.add(AiMarkdownEntitySegment(ref));
    }
    i++;
  }

  // Merge adjacent text segments for clean layout.
  final merged = <AiMarkdownSegment>[];
  for (final seg in segments) {
    if (seg is AiMarkdownTextSegment &&
        merged.isNotEmpty &&
        merged.last is AiMarkdownTextSegment) {
      final prev = merged.removeLast() as AiMarkdownTextSegment;
      merged.add(AiMarkdownTextSegment('${prev.markdown}\n\n${seg.markdown}'));
    } else {
      merged.add(seg);
    }
  }

  return merged;
}

/// Lightweight, dependency-free Flutter Markdown renderer for AI responses.
class AiMarkdownText extends StatelessWidget {
  final String data;
  final TextStyle? baseStyle;

  const AiMarkdownText(
    this.data, {
    super.key,
    this.baseStyle,
  });

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final style = baseStyle ??
        theme.textTheme.bodyMedium?.copyWith(
          height: 1.48,
          color: theme.colorScheme.onSurface,
        ) ??
        const TextStyle(fontSize: 14, height: 1.48);

    final blocks = _parseBlocks(data);
    if (blocks.isEmpty) return const SizedBox.shrink();

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      mainAxisSize: MainAxisSize.min,
      children: [
        for (var i = 0; i < blocks.length; i++) ...[
          if (i > 0) const SizedBox(height: 6),
          _buildBlock(context, blocks[i], style),
        ],
      ],
    );
  }

  Widget _buildBlock(
    BuildContext context,
    _MdBlock block,
    TextStyle baseStyle,
  ) {
    final c = Theme.of(context).colorScheme;
    switch (block.kind) {
      case _MdBlockKind.heading:
        final scale = block.level <= 2 ? 1.12 : 1.04;
        return Padding(
          padding: const EdgeInsets.only(top: 4, bottom: 2),
          child: Text.rich(
            _parseInline(
              block.text,
              baseStyle.copyWith(
                fontWeight: FontWeight.w700,
                fontSize: (baseStyle.fontSize ?? 14) * scale,
                color: c.onSurface,
              ),
              c,
            ),
          ),
        );
      case _MdBlockKind.bullet:
        return Padding(
          padding: const EdgeInsets.only(left: 4),
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Padding(
                padding: const EdgeInsets.only(top: 7, right: 8),
                child: Container(
                  width: 5,
                  height: 5,
                  decoration: BoxDecoration(
                    color: c.primary.withValues(alpha: .75),
                    shape: BoxShape.circle,
                  ),
                ),
              ),
              Expanded(
                child: Text.rich(_parseInline(block.text, baseStyle, c)),
              ),
            ],
          ),
        );
      case _MdBlockKind.ordered:
        return Padding(
          padding: const EdgeInsets.only(left: 2),
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              SizedBox(
                width: 22,
                child: Text(
                  '${block.orderNumber}.',
                  style: baseStyle.copyWith(
                    fontWeight: FontWeight.w700,
                    color: c.primary,
                  ),
                ),
              ),
              Expanded(
                child: Text.rich(_parseInline(block.text, baseStyle, c)),
              ),
            ],
          ),
        );
      case _MdBlockKind.paragraph:
        return Text.rich(_parseInline(block.text, baseStyle, c));
    }
  }

  List<_MdBlock> _parseBlocks(String raw) {
    final result = <_MdBlock>[];
    final lines = raw.replaceAll('\r\n', '\n').split('\n');
    final paraBuf = <String>[];

    void flushPara() {
      if (paraBuf.isEmpty) return;
      final text = paraBuf.join('\n').trim();
      if (text.isNotEmpty) {
        result.add(_MdBlock(_MdBlockKind.paragraph, text));
      }
      paraBuf.clear();
    }

    for (final line in lines) {
      final t = line.trim();
      if (t.isEmpty) {
        flushPara();
        continue;
      }
      final headingMatch = RegExp(r'^(#{1,4})\s+(.+)$').firstMatch(t);
      if (headingMatch != null) {
        flushPara();
        result.add(
          _MdBlock(
            _MdBlockKind.heading,
            headingMatch.group(2)!.trim(),
            level: headingMatch.group(1)!.length,
          ),
        );
        continue;
      }
      final bulletMatch = RegExp(r'^(?:[-*•])\s+(.+)$').firstMatch(t);
      if (bulletMatch != null) {
        flushPara();
        result.add(_MdBlock(_MdBlockKind.bullet, bulletMatch.group(1)!.trim()));
        continue;
      }
      final orderedMatch = RegExp(r'^(\d+)\.\s+(.+)$').firstMatch(t);
      if (orderedMatch != null) {
        flushPara();
        result.add(
          _MdBlock(
            _MdBlockKind.ordered,
            orderedMatch.group(2)!.trim(),
            orderNumber: int.tryParse(orderedMatch.group(1)!) ?? 1,
          ),
        );
        continue;
      }
      paraBuf.add(t);
    }
    flushPara();
    return result;
  }

  TextSpan _parseInline(String text, TextStyle base, ColorScheme c) {
    final spans = <InlineSpan>[];
    final pattern = RegExp(r'(\*\*[^*]+\*\*|`[^`]+`|\*[^*\n]+\*)');
    var last = 0;
    for (final match in pattern.allMatches(text)) {
      if (match.start > last) {
        spans.add(TextSpan(text: text.substring(last, match.start)));
      }
      final token = match.group(0)!;
      if (token.startsWith('**') && token.endsWith('**')) {
        spans.add(
          TextSpan(
            text: token.substring(2, token.length - 2),
            style: const TextStyle(fontWeight: FontWeight.w700),
          ),
        );
      } else if (token.startsWith('`') && token.endsWith('`')) {
        spans.add(
          TextSpan(
            text: token.substring(1, token.length - 1),
            style: TextStyle(
              fontFamily: 'monospace',
              fontSize: (base.fontSize ?? 14) - 1,
              backgroundColor: c.surfaceContainerHighest,
              color: c.primary,
            ),
          ),
        );
      } else if (token.startsWith('*') && token.endsWith('*')) {
        spans.add(
          TextSpan(
            text: token.substring(1, token.length - 1),
            style: const TextStyle(fontStyle: FontStyle.italic),
          ),
        );
      }
      last = match.end;
    }
    if (last < text.length) {
      spans.add(TextSpan(text: text.substring(last)));
    }
    return TextSpan(style: base, children: spans);
  }
}

enum _MdBlockKind { heading, paragraph, bullet, ordered }

class _MdBlock {
  final _MdBlockKind kind;
  final String text;
  final int level;
  final int orderNumber;

  const _MdBlock(
    this.kind,
    this.text, {
    this.level = 3,
    this.orderNumber = 1,
  });
}
