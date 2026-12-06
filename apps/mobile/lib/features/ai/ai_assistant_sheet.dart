import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_lucide/flutter_lucide.dart';
import 'package:latlong2/latlong.dart';

import 'ai_api_service.dart';
import 'ai_cards.dart';
import 'ai_markdown_widget.dart';
import 'ai_models.dart';

/// Persistent controller so closing the AI sheet to view the map preserves
/// the active conversation and streaming state.
class AiAssistantController extends ChangeNotifier {
  final List<AiChatMessage> messages = [];
  bool streaming = false;
  AiStreamCancellation? _cancel;
  int _nextId = 1;

  String _genId() => 'ai_msg_${_nextId++}';

  void reset() {
    _cancel?.cancel();
    _cancel = null;
    streaming = false;
    messages.clear();
    notifyListeners();
  }

  void stopStreaming() {
    _cancel?.cancel();
    _cancel = null;
    if (streaming) {
      streaming = false;
      if (messages.isNotEmpty && messages.last.isStreaming) {
        final last = messages.last;
        last.isStreaming = false;
        last.statusText = null;
        if (last.content.isEmpty) {
          last.content = 'Đã dừng phản hồi theo yêu cầu.';
        }
      }
      notifyListeners();
    }
  }

  Future<void> sendMessage({
    required String text,
    required AiApiService aiApi,
    LatLng? userLocation,
    double? radiusKm,
    ValueChanged<AiStructuredPayload>? onStructuredReceived,
  }) async {
    final trimmed = text.trim();
    if (trimmed.isEmpty || streaming) return;

    final history = messages
        .where((m) => m.error == null && m.content.trim().isNotEmpty)
        .map((m) => {'role': m.role, 'content': m.content})
        .toList();

    messages.add(
      AiChatMessage(id: _genId(), role: 'user', content: trimmed),
    );
    final assistantMsg = AiChatMessage(
      id: _genId(),
      role: 'assistant',
      content: '',
      isStreaming: true,
      statusText: 'Đang kết nối Trợ lý LOCA...',
    );
    messages.add(assistantMsg);
    streaming = true;
    final cancel = AiStreamCancellation();
    _cancel = cancel;
    notifyListeners();

    try {
      await aiApi.streamChat(
        message: trimmed,
        history: history,
        userLocation: userLocation,
        radarRadiusKm: radiusKm,
        cancellation: cancel,
        onStatus: (status) {
          assistantMsg.statusText = status;
          notifyListeners();
        },
        onDelta: (delta) {
          assistantMsg.content += delta;
          assistantMsg.statusText = null;
          notifyListeners();
        },
        onStructured: (payload) {
          assistantMsg.structured = payload;
          if (payload.verifiedAnswer != null &&
              payload.verifiedAnswer!.trim().isNotEmpty) {
            assistantMsg.content = payload.verifiedAnswer!;
          }
          notifyListeners();
          onStructuredReceived?.call(payload);
        },
        onError: (err) {
          assistantMsg.isStreaming = false;
          assistantMsg.statusText = null;
          assistantMsg.error = err;
          assistantMsg.failedPrompt = trimmed;
          streaming = false;
          notifyListeners();
        },
        onDone: () {
          assistantMsg.isStreaming = false;
          assistantMsg.statusText = null;
          streaming = false;
          _cancel = null;
          notifyListeners();
        },
      );
    } finally {
      if (streaming) {
        assistantMsg.isStreaming = false;
        assistantMsg.statusText = null;
        streaming = false;
        _cancel = null;
        notifyListeners();
      }
    }
  }
}

class AiAssistantSheet extends StatefulWidget {
  final AiAssistantController controller;
  final AiApiService aiApi;
  final bool isAuthenticated;
  final LatLng? userLocation;
  final double radiusKm;
  final VoidCallback onClose;
  final VoidCallback? onOpenTours;
  final VoidCallback? onRequireAuth;
  final ValueChanged<AiStructuredPayload>? onCoordinateMap;
  final ValueChanged<AiReferenceItem>? onOpenEntityDetail;
  final ValueChanged<AiReferenceItem>? onNavigateEntity;
  final void Function(AiTourDraft draft, {int? dayNumber, String? period})?
      onPreviewTourOnMap;
  final ValueChanged<AiItineraryStop>? onNavigateStop;
  final ValueChanged<AiItineraryStop>? onOpenStopDetail;
  final Future<({LatLng point, String? address})?> Function(LatLng initial)?
      onPickLocationOnMap;
  final void Function(LatLng point, String label)? onPreviewLocation;
  final VoidCallback? onPublicRequestSubmitted;

  const AiAssistantSheet({
    super.key,
    required this.controller,
    required this.aiApi,
    required this.isAuthenticated,
    this.userLocation,
    this.radiusKm = 5,
    required this.onClose,
    this.onOpenTours,
    this.onRequireAuth,
    this.onCoordinateMap,
    this.onOpenEntityDetail,
    this.onNavigateEntity,
    this.onPreviewTourOnMap,
    this.onNavigateStop,
    this.onOpenStopDetail,
    this.onPickLocationOnMap,
    this.onPreviewLocation,
    this.onPublicRequestSubmitted,
  });

  @override
  State<AiAssistantSheet> createState() => _AiAssistantSheetState();
}

class _AiAssistantSheetState extends State<AiAssistantSheet> {
  final _inputCtrl = TextEditingController();
  final _scrollCtrl = ScrollController();
  final Map<String, String> _savedTourIds = {};
  final Set<String> _savingMessageIds = {};

  static const _quickPrompts = [
    'Gợi ý quán ăn ngon quanh tôi',
    'Lên lịch trình tham quan 1 ngày ở Cần Thơ',
    'Có tuyến xe buýt nào gần đây không?',
    'Xe mình bị hư giữa đường, cần hỗ trợ',
  ];

  @override
  void initState() {
    super.initState();
    widget.controller.addListener(_onControllerChanged);
  }

  @override
  void didUpdateWidget(covariant AiAssistantSheet oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.controller != widget.controller) {
      oldWidget.controller.removeListener(_onControllerChanged);
      widget.controller.addListener(_onControllerChanged);
    }
  }

  @override
  void dispose() {
    widget.controller.removeListener(_onControllerChanged);
    _inputCtrl.dispose();
    _scrollCtrl.dispose();
    super.dispose();
  }

  void _onControllerChanged() {
    if (!mounted) return;
    setState(() {});
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (_scrollCtrl.hasClients) {
        _scrollCtrl.animateTo(
          _scrollCtrl.position.maxScrollExtent,
          duration: const Duration(milliseconds: 200),
          curve: Curves.easeOut,
        );
      }
    });
  }

  Future<void> _send([String? overrideText]) async {
    final text = (overrideText ?? _inputCtrl.text).trim();
    if (text.isEmpty) return;
    if (overrideText == null) _inputCtrl.clear();
    await widget.controller.sendMessage(
      text: text,
      aiApi: widget.aiApi,
      userLocation: widget.userLocation,
      radiusKm: widget.radiusKm,
      onStructuredReceived: widget.onCoordinateMap,
    );
  }

  Future<void> _saveTour(String msgId, AiTourDraft draft) async {
    if (!widget.isAuthenticated) {
      widget.onRequireAuth?.call();
      return;
    }
    if (_savingMessageIds.contains(msgId)) return;
    setState(() => _savingMessageIds.add(msgId));
    try {
      final saved = await widget.aiApi.createTour(
        title: draft.title,
        areaName: draft.areaName,
        description: draft.description,
        source: 'AI',
        days: draft.days,
      );
      if (!mounted) return;
      setState(() {
        _savingMessageIds.remove(msgId);
        _savedTourIds[msgId] = saved.id;
      });
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Đã lưu vào Chuyến tham quan của bạn.')),
      );
    } catch (e) {
      if (!mounted) return;
      setState(() => _savingMessageIds.remove(msgId));
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(e.toString().replaceFirst('Exception: ', '')),
        ),
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final c = theme.colorScheme;
    final messages = widget.controller.messages;
    final isStreaming = widget.controller.streaming;

    return Column(
      children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(16, 12, 8, 8),
          child: Row(
            children: [
              Container(
                width: 36,
                height: 36,
                decoration: BoxDecoration(
                  color: c.primaryContainer,
                  borderRadius: BorderRadius.circular(12),
                ),
                child: Icon(LucideIcons.sparkles, color: c.primary, size: 19),
              ),
              const SizedBox(width: 10),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      'Trợ lý LOCA',
                      style: theme.textTheme.titleMedium?.copyWith(
                        fontWeight: FontWeight.w800,
                      ),
                    ),
                    Text(
                      'Gợi ý địa điểm, dịch vụ & lịch trình',
                      style: theme.textTheme.labelSmall?.copyWith(
                        color: c.onSurfaceVariant,
                      ),
                    ),
                  ],
                ),
              ),
              if (widget.onOpenTours != null)
                IconButton(
                  tooltip: 'Chuyến tham quan',
                  onPressed: widget.onOpenTours,
                  icon: const Icon(LucideIcons.route, size: 20),
                ),
              if (messages.isNotEmpty)
                IconButton(
                  tooltip: 'Cuộc trò chuyện mới',
                  onPressed: widget.controller.reset,
                  icon: const Icon(LucideIcons.rotate_ccw, size: 19),
                ),
              IconButton(
                tooltip: 'Đóng Trợ lý',
                onPressed: widget.onClose,
                icon: const Icon(LucideIcons.x, size: 20),
              ),
            ],
          ),
        ),
        Divider(height: 1, color: c.outlineVariant.withValues(alpha: .6)),
        Expanded(
          child: messages.isEmpty
              ? _buildEmptyState(context)
              : ListView.builder(
                  controller: _scrollCtrl,
                  padding: const EdgeInsets.fromLTRB(14, 12, 14, 16),
                  itemCount: messages.length,
                  itemBuilder: (context, idx) =>
                      _buildMessageItem(context, messages[idx], idx),
                ),
        ),
        Container(
          padding: const EdgeInsets.fromLTRB(12, 8, 12, 12),
          decoration: BoxDecoration(
            color: c.surface,
            border: Border(
              top: BorderSide(color: c.outlineVariant.withValues(alpha: .6)),
            ),
          ),
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.end,
            children: [
              Expanded(
                child: TextField(
                  controller: _inputCtrl,
                  textInputAction: TextInputAction.send,
                  minLines: 1,
                  maxLines: 3,
                  onSubmitted: (_) {
                    if (!isStreaming) unawaited(_send());
                  },
                  decoration: InputDecoration(
                    hintText: 'Hỏi địa điểm, món ngon, lịch trình...',
                    filled: true,
                    fillColor: c.surfaceContainerLow,
                    contentPadding: const EdgeInsets.symmetric(
                      horizontal: 14,
                      vertical: 10,
                    ),
                    border: OutlineInputBorder(
                      borderRadius: BorderRadius.circular(18),
                      borderSide: BorderSide.none,
                    ),
                  ),
                ),
              ),
              const SizedBox(width: 8),
              if (isStreaming)
                FilledButton.tonal(
                  onPressed: widget.controller.stopStreaming,
                  style: FilledButton.styleFrom(
                    minimumSize: const Size(44, 44),
                    padding: EdgeInsets.zero,
                    shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(16),
                    ),
                  ),
                  child: const Icon(LucideIcons.square, size: 18),
                )
              else
                FilledButton(
                  onPressed: () => unawaited(_send()),
                  style: FilledButton.styleFrom(
                    minimumSize: const Size(44, 44),
                    padding: EdgeInsets.zero,
                    shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(16),
                    ),
                  ),
                  child: const Icon(LucideIcons.arrow_up, size: 20),
                ),
            ],
          ),
        ),
      ],
    );
  }

  Widget _buildEmptyState(BuildContext context) {
    final theme = Theme.of(context);
    final c = theme.colorScheme;
    return ListView(
      padding: const EdgeInsets.fromLTRB(18, 20, 18, 18),
      children: [
        Center(
          child: Container(
            width: 56,
            height: 56,
            decoration: BoxDecoration(
              color: c.primaryContainer,
              borderRadius: BorderRadius.circular(20),
            ),
            child: Icon(LucideIcons.sparkles, color: c.primary, size: 28),
          ),
        ),
        const SizedBox(height: 12),
        Text(
          'Xin chào! Mình là Trợ lý LOCA',
          textAlign: TextAlign.center,
          style: theme.textTheme.titleMedium?.copyWith(
            fontWeight: FontWeight.w800,
          ),
        ),
        const SizedBox(height: 6),
        Text(
          'Hỏi mình về quán ăn, địa điểm du lịch, tuyến xe buýt, lập lịch trình tham quan hoặc gửi yêu cầu hỗ trợ nhanh ngay trên bản đồ.',
          textAlign: TextAlign.center,
          style: theme.textTheme.bodySmall?.copyWith(
            color: c.onSurfaceVariant,
            height: 1.45,
          ),
        ),
        const SizedBox(height: 18),
        Text(
          'Gợi ý nhanh',
          style: theme.textTheme.labelMedium?.copyWith(
            fontWeight: FontWeight.w700,
            color: c.onSurfaceVariant,
          ),
        ),
        const SizedBox(height: 8),
        for (final prompt in _quickPrompts)
          Padding(
            padding: const EdgeInsets.only(bottom: 8),
            child: InkWell(
              borderRadius: BorderRadius.circular(14),
              onTap: () => unawaited(_send(prompt)),
              child: Container(
                padding: const EdgeInsets.symmetric(
                  horizontal: 14,
                  vertical: 11,
                ),
                decoration: BoxDecoration(
                  color: c.surfaceContainerLow,
                  borderRadius: BorderRadius.circular(14),
                  border: Border.all(
                    color: c.outlineVariant.withValues(alpha: .7),
                  ),
                ),
                child: Row(
                  children: [
                    Icon(LucideIcons.message_circle, size: 16, color: c.primary),
                    const SizedBox(width: 10),
                    Expanded(
                      child: Text(
                        prompt,
                        style: theme.textTheme.bodyMedium?.copyWith(
                          fontWeight: FontWeight.w500,
                        ),
                      ),
                    ),
                    Icon(
                      LucideIcons.arrow_up_right,
                      size: 16,
                      color: c.onSurfaceVariant,
                    ),
                  ],
                ),
              ),
            ),
          ),
      ],
    );
  }

  Widget _buildMessageItem(
    BuildContext context,
    AiChatMessage msg,
    int index,
  ) {
    final theme = Theme.of(context);
    final c = theme.colorScheme;

    if (msg.isUser) {
      return Align(
        alignment: Alignment.centerRight,
        child: Container(
          margin: const EdgeInsets.only(bottom: 12, left: 48),
          padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
          decoration: BoxDecoration(
            color: c.primary,
            borderRadius: const BorderRadius.only(
              topLeft: Radius.circular(18),
              topRight: Radius.circular(18),
              bottomLeft: Radius.circular(18),
              bottomRight: Radius.circular(6),
            ),
          ),
          child: Text(
            msg.content,
            style: theme.textTheme.bodyMedium?.copyWith(color: c.onPrimary),
          ),
        ),
      );
    }

    final payload = msg.structured;
    final refs = payload?.references ?? const <AiReferenceItem>[];
    final tourDraft = payload?.tourDraft;
    final hasItinerary = tourDraft != null && tourDraft.days.isNotEmpty;
    final hasFocused = payload?.focusedEntity != null;
    final useInlineCards =
        !msg.isStreaming &&
        refs.isNotEmpty &&
        refs.length <= 3 &&
        !hasItinerary &&
        !hasFocused;

    final segments = useInlineCards
        ? interleaveMarkdownWithEntities(msg.content, refs)
        : <AiMarkdownSegment>[
            if (msg.content.trim().isNotEmpty)
              AiMarkdownTextSegment(msg.content),
          ];

    return Padding(
      padding: const EdgeInsets.only(bottom: 16),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          if (payload != null && payload.appliedConstraints.isNotEmpty) ...[
            Wrap(
              spacing: 6,
              runSpacing: 4,
              children: [
                for (final constraint in payload.appliedConstraints)
                  Container(
                    padding: const EdgeInsets.symmetric(
                      horizontal: 8,
                      vertical: 3,
                    ),
                    decoration: BoxDecoration(
                      color: c.surfaceContainerHighest,
                      borderRadius: BorderRadius.circular(999),
                    ),
                    child: Text(
                      constraint,
                      style: theme.textTheme.labelSmall?.copyWith(
                        color: c.onSurfaceVariant,
                      ),
                    ),
                  ),
              ],
            ),
            const SizedBox(height: 6),
          ],
          if (msg.isStreaming && msg.statusText != null)
            Padding(
              padding: const EdgeInsets.only(bottom: 8),
              child: Row(
                children: [
                  SizedBox(
                    width: 14,
                    height: 14,
                    child: CircularProgressIndicator(
                      strokeWidth: 2,
                      color: c.primary,
                    ),
                  ),
                  const SizedBox(width: 8),
                  Expanded(
                    child: Text(
                      msg.statusText!,
                      style: theme.textTheme.bodySmall?.copyWith(
                        color: c.primary,
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                  ),
                ],
              ),
            ),
          for (final seg in segments)
            if (seg is AiMarkdownTextSegment)
              Padding(
                padding: const EdgeInsets.only(bottom: 4),
                child: AiMarkdownText(seg.markdown),
              )
            else if (seg is AiMarkdownEntitySegment)
              AiEntityCard(
                item: seg.ref,
                aiApi: widget.aiApi,
                onOpenDetail: widget.onOpenEntityDetail != null
                    ? () => widget.onOpenEntityDetail!(seg.ref)
                    : null,
                onNavigate: widget.onNavigateEntity != null
                    ? () => widget.onNavigateEntity!(seg.ref)
                    : null,
              ),

          if (!msg.isStreaming &&
              refs.length >= 4 &&
              !hasItinerary &&
              !hasFocused)
            _PaginatedReferencesCard(
              references: refs,
              aiApi: widget.aiApi,
              onOpenDetail: widget.onOpenEntityDetail,
              onNavigate: widget.onNavigateEntity,
            ),

          if (payload?.focusedEntity != null)
            AiFocusedEntityCard(
              entity: payload!.focusedEntity!,
              aiApi: widget.aiApi,
              onOpenDetail: widget.onOpenEntityDetail != null
                  ? () => widget.onOpenEntityDetail!(
                        payload.focusedEntity!.toReference(),
                      )
                  : null,
              onNavigate: widget.onNavigateEntity != null
                  ? () => widget.onNavigateEntity!(
                        payload.focusedEntity!.toReference(),
                      )
                  : null,
            ),

          if (payload?.publicRequestDraft != null)
            AiPublicRequestDraftCard(
              draft: payload!.publicRequestDraft!,
              aiApi: widget.aiApi,
              isAuthenticated: widget.isAuthenticated,
              userLocation: widget.userLocation,
              onRequireAuth: widget.onRequireAuth,
              onPickLocationOnMap: widget.onPickLocationOnMap,
              onPreviewLocation: widget.onPreviewLocation,
              onSubmitted: widget.onPublicRequestSubmitted,
            ),

          if (hasItinerary) ...[
            const SizedBox(height: 8),
            Container(
              padding: const EdgeInsets.all(12),
              decoration: BoxDecoration(
                color: c.surfaceContainerLow,
                borderRadius: BorderRadius.circular(18),
                border: Border.all(
                  color: c.primary.withValues(alpha: .35),
                ),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      Icon(LucideIcons.route, size: 18, color: c.primary),
                      const SizedBox(width: 8),
                      Expanded(
                        child: Text(
                          tourDraft.title,
                          style: theme.textTheme.titleSmall?.copyWith(
                            fontWeight: FontWeight.w800,
                          ),
                        ),
                      ),
                    ],
                  ),
                  if (tourDraft.description != null &&
                      tourDraft.description!.isNotEmpty) ...[
                    const SizedBox(height: 4),
                    Text(
                      tourDraft.description!,
                      style: theme.textTheme.bodySmall?.copyWith(
                        color: c.onSurfaceVariant,
                      ),
                    ),
                  ],
                  const SizedBox(height: 10),
                  TourItineraryTimelineWidget(
                    days: tourDraft.days,
                    aiApi: widget.aiApi,
                    onDayChanged: (day) => widget.onPreviewTourOnMap?.call(
                      tourDraft,
                      dayNumber: day,
                    ),
                    onPeriodChanged: (period) =>
                        widget.onPreviewTourOnMap?.call(
                          tourDraft,
                          period: period,
                        ),
                    onNavigateStop: widget.onNavigateStop,
                    onOpenStopDetail: widget.onOpenStopDetail,
                  ),
                  const SizedBox(height: 10),
                  Row(
                    children: [
                      Expanded(
                        child: OutlinedButton.icon(
                          onPressed: () {
                            widget.onPreviewTourOnMap?.call(tourDraft);
                            widget.onClose();
                          },
                          style: OutlinedButton.styleFrom(
                            minimumSize: const Size(0, 38),
                            shape: RoundedRectangleBorder(
                              borderRadius: BorderRadius.circular(12),
                            ),
                          ),
                          icon: const Icon(LucideIcons.map, size: 15),
                          label: const Text(
                            'Xem bản đồ',
                            style: TextStyle(fontSize: 12),
                          ),
                        ),
                      ),
                      const SizedBox(width: 8),
                      Expanded(
                        child: _savedTourIds.containsKey(msg.id)
                            ? FilledButton.tonalIcon(
                                onPressed: widget.onOpenTours,
                                style: FilledButton.styleFrom(
                                  minimumSize: const Size(0, 38),
                                  shape: RoundedRectangleBorder(
                                    borderRadius: BorderRadius.circular(12),
                                  ),
                                ),
                                icon: const Icon(
                                  LucideIcons.circle_check,
                                  size: 15,
                                ),
                                label: const Text(
                                  'Đã lưu · Mở',
                                  style: TextStyle(fontSize: 12),
                                ),
                              )
                            : FilledButton.icon(
                                onPressed: _savingMessageIds.contains(msg.id)
                                    ? null
                                    : () => _saveTour(msg.id, tourDraft),
                                style: FilledButton.styleFrom(
                                  minimumSize: const Size(0, 38),
                                  shape: RoundedRectangleBorder(
                                    borderRadius: BorderRadius.circular(12),
                                  ),
                                ),
                                icon: _savingMessageIds.contains(msg.id)
                                    ? const SizedBox(
                                        width: 14,
                                        height: 14,
                                        child: CircularProgressIndicator(
                                          strokeWidth: 2,
                                        ),
                                      )
                                    : const Icon(
                                        LucideIcons.bookmark,
                                        size: 15,
                                      ),
                                label: const Text(
                                  'Lưu chuyến',
                                  style: TextStyle(fontSize: 12),
                                ),
                              ),
                      ),
                    ],
                  ),
                ],
              ),
            ),
          ],

          if (payload != null && payload.missingData.isNotEmpty) ...[
            const SizedBox(height: 8),
            Container(
              padding: const EdgeInsets.all(10),
              decoration: BoxDecoration(
                color: c.surfaceContainerHighest.withValues(alpha: .6),
                borderRadius: BorderRadius.circular(12),
              ),
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Icon(
                    LucideIcons.info,
                    size: 15,
                    color: c.onSurfaceVariant,
                  ),
                  const SizedBox(width: 8),
                  Expanded(
                    child: Text(
                      payload.missingData.join(' · '),
                      style: theme.textTheme.bodySmall?.copyWith(
                        color: c.onSurfaceVariant,
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ],

          if (msg.error != null) ...[
            const SizedBox(height: 8),
            Container(
              padding: const EdgeInsets.all(12),
              decoration: BoxDecoration(
                color: c.errorContainer,
                borderRadius: BorderRadius.circular(14),
              ),
              child: Row(
                children: [
                  Icon(
                    LucideIcons.circle_alert,
                    size: 18,
                    color: c.onErrorContainer,
                  ),
                  const SizedBox(width: 8),
                  Expanded(
                    child: Text(
                      msg.error!.message,
                      style: theme.textTheme.bodySmall?.copyWith(
                        color: c.onErrorContainer,
                      ),
                    ),
                  ),
                  if (msg.error!.retryable &&
                      msg.failedPrompt != null &&
                      msg.failedPrompt!.isNotEmpty)
                    TextButton(
                      onPressed: () => unawaited(_send(msg.failedPrompt)),
                      child: const Text('Thử lại'),
                    ),
                ],
              ),
            ),
          ],

          if (!msg.isStreaming &&
              index == widget.controller.messages.length - 1 &&
              payload != null &&
              payload.followUpSuggestions.isNotEmpty) ...[
            const SizedBox(height: 10),
            Wrap(
              spacing: 6,
              runSpacing: 6,
              children: [
                for (final suggestion in payload.followUpSuggestions)
                  ActionChip(
                    label: Text(
                      suggestion,
                      style: const TextStyle(fontSize: 12),
                    ),
                    onPressed: () => unawaited(_send(suggestion)),
                  ),
              ],
            ),
          ],
        ],
      ),
    );
  }
}

class _PaginatedReferencesCard extends StatefulWidget {
  final List<AiReferenceItem> references;
  final AiApiService aiApi;
  final ValueChanged<AiReferenceItem>? onOpenDetail;
  final ValueChanged<AiReferenceItem>? onNavigate;

  const _PaginatedReferencesCard({
    required this.references,
    required this.aiApi,
    this.onOpenDetail,
    this.onNavigate,
  });

  @override
  State<_PaginatedReferencesCard> createState() =>
      _PaginatedReferencesCardState();
}

class _PaginatedReferencesCardState extends State<_PaginatedReferencesCard> {
  static const _pageSize = 4;
  String _filter = 'all';
  String _query = '';
  int _page = 0;

  List<AiReferenceItem> get _filtered {
    final q = normalizeVietnameseForMatch(_query);
    return widget.references.where((r) {
      if (_filter == 'online' && r.currentlyOnline != true) return false;
      if (_filter == 'place' && r.entityType != 'tourism') return false;
      if (_filter == 'service' && r.entityType != 'service') return false;
      if (q.isNotEmpty) {
        final hay = normalizeVietnameseForMatch(
          '${r.name} ${r.categoryName ?? ''} ${r.address ?? ''}',
        );
        if (!hay.contains(q)) return false;
      }
      return true;
    }).toList();
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final c = theme.colorScheme;
    final list = _filtered;
    final totalPages = (list.length / _pageSize).ceil().clamp(1, 999);
    final safePage = _page.clamp(0, totalPages - 1);
    final start = safePage * _pageSize;
    final pageItems = list.skip(start).take(_pageSize).toList();

    return Container(
      margin: const EdgeInsets.only(top: 8),
      padding: const EdgeInsets.all(10),
      decoration: BoxDecoration(
        color: c.surfaceContainerLow,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: c.outlineVariant.withValues(alpha: .7)),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            'Danh sách kết quả (${list.length}/${widget.references.length})',
            style: theme.textTheme.labelLarge?.copyWith(
              fontWeight: FontWeight.w700,
            ),
          ),
          const SizedBox(height: 6),
          SingleChildScrollView(
            scrollDirection: Axis.horizontal,
            child: Row(
              children: [
                for (final f in const [
                  ('all', 'Tất cả'),
                  ('online', 'Trực tuyến'),
                  ('service', 'Dịch vụ'),
                  ('place', 'Du lịch'),
                ])
                  Padding(
                    padding: const EdgeInsets.only(right: 6),
                    child: ChoiceChip(
                      label: Text(f.$2, style: const TextStyle(fontSize: 11)),
                      selected: _filter == f.$1,
                      visualDensity: VisualDensity.compact,
                      onSelected: (_) => setState(() {
                        _filter = f.$1;
                        _page = 0;
                      }),
                    ),
                  ),
              ],
            ),
          ),
          if (widget.references.length >= 6) ...[
            const SizedBox(height: 6),
            TextField(
              onChanged: (v) => setState(() {
                _query = v;
                _page = 0;
              }),
              decoration: InputDecoration(
                hintText: 'Lọc nhanh theo tên...',
                prefixIcon: const Icon(LucideIcons.search, size: 15),
                isDense: true,
                filled: true,
                fillColor: c.surface,
                contentPadding: const EdgeInsets.symmetric(
                  horizontal: 10,
                  vertical: 8,
                ),
                border: OutlineInputBorder(
                  borderRadius: BorderRadius.circular(12),
                  borderSide: BorderSide.none,
                ),
              ),
            ),
          ],
          const SizedBox(height: 6),
          if (pageItems.isEmpty)
            Padding(
              padding: const EdgeInsets.symmetric(vertical: 12),
              child: Center(
                child: Text(
                  'Không có mục phù hợp bộ lọc.',
                  style: theme.textTheme.bodySmall?.copyWith(
                    color: c.onSurfaceVariant,
                  ),
                ),
              ),
            )
          else
            for (final item in pageItems)
              AiEntityCard(
                item: item,
                aiApi: widget.aiApi,
                compact: true,
                onOpenDetail: widget.onOpenDetail != null
                    ? () => widget.onOpenDetail!(item)
                    : null,
                onNavigate: widget.onNavigate != null
                    ? () => widget.onNavigate!(item)
                    : null,
              ),
          if (totalPages > 1) ...[
            const SizedBox(height: 6),
            Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                TextButton.icon(
                  onPressed: safePage > 0
                      ? () => setState(() => _page = safePage - 1)
                      : null,
                  icon: const Icon(LucideIcons.chevron_left, size: 15),
                  label: const Text('Trước', style: TextStyle(fontSize: 12)),
                ),
                Text(
                  'Trang ${safePage + 1}/$totalPages',
                  style: theme.textTheme.labelSmall?.copyWith(
                    fontWeight: FontWeight.w700,
                  ),
                ),
                TextButton.icon(
                  onPressed: safePage < totalPages - 1
                      ? () => setState(() => _page = safePage + 1)
                      : null,
                  icon: const Icon(LucideIcons.chevron_right, size: 15),
                  label: const Text('Sau', style: TextStyle(fontSize: 12)),
                ),
              ],
            ),
          ],
        ],
      ),
    );
  }
}
