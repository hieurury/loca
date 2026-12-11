package com.loca.loca_mobile

import android.app.Notification
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import com.google.firebase.messaging.RemoteMessage
import io.flutter.plugins.firebase.messaging.FlutterFirebaseMessagingService

class BookingMessagingService : FlutterFirebaseMessagingService() {
    override fun onMessageReceived(message: RemoteMessage) {
        val data = message.data
        if (data["locaType"] != "booking_response") return
        val recipient = data["recipient"] ?: return
        val alertId = data["alertId"]?.takeIf(BookingAlerts::isId) ?: return
        val expiresAt = data["expiresAt"]?.toLongOrNull() ?: return
        if (!BookingAlerts.isForAccount(this, recipient)) return
        when (data["action"]) {
            "stop" -> BookingAlerts.dismiss(this, recipient, alertId, expiresAt)
            "raise" -> {
                val requestId = data["requestId"]?.takeIf(BookingAlerts::isId) ?: return
                val destination = data["destination"] ?: "booking"
                if (!BookingAlerts.isDestination(destination)) return
                val notice = data["notice"]?.takeIf { it.isNotBlank() && it.length <= 140 }
                val title = if (notice != null) "LOCA · $notice" else when (data["kind"]) {
                    "request" -> getString(R.string.booking_alert_request)
                    "offer" -> getString(R.string.booking_alert_offer)
                    else -> return
                }
                BookingAlerts.show(this, alertId, requestId, recipient, expiresAt, title, destination, data["ring"] != "false")
            }
        }
    }
}

internal object BookingAlerts {
    const val requestExtra = "loca.booking.request"
    const val accountExtra = "loca.booking.account"
    const val destinationExtra = "loca.booking.destination"
    const val changedAction = "com.loca.loca_mobile.NOTICES_CHANGED"
    private const val alertExtra = "loca.booking.alert"
    private const val expiryExtra = "loca.booking.expiry"
    private const val noticeId = 1001
    private const val accountKey = "account"
    private val idPattern = Regex("[a-fA-F0-9]{8}(-[a-fA-F0-9]{4}){3}-[a-fA-F0-9]{12}")

    fun isId(value: String): Boolean = idPattern.matches(value)
    fun isDestination(value: String): Boolean =
        value in setOf("booking", "preorder", "delivery", "delivery_chat", "feedback_request", "feedback_connection")

    private fun prefs(context: Context) =
        context.getSharedPreferences("loca_booking_alerts", Context.MODE_PRIVATE)

    fun isForAccount(context: Context, actor: String): Boolean =
        prefs(context).getString(accountKey, null) == actor

    @Synchronized
    fun setAccount(context: Context, actor: String?) {
        if (prefs(context).getString(accountKey, null) == actor) return
        manager(context).activeNotifications
            .filter { it.id == noticeId }
            .forEach { manager(context).cancel(it.tag, it.id) }
        prefs(context).edit().clear().putString(accountKey, actor).commit()
        notifyChanged(context)
    }

    @Synchronized
    fun dismiss(context: Context, actor: String, alertId: String, expiresAt: Long) {
        if (!isForAccount(context, actor)) return
        prefs(context).edit().putLong(alertId, expiresAt).commit()
        manager(context).cancel(alertId, noticeId)
        notifyChanged(context)
    }

    @Synchronized
    fun dismissAnswered(context: Context, actor: String, alertId: String, expiresAt: Long) {
        val previousExpiry = prefs(context).getLong(alertId, 0)
        dismiss(context, actor, alertId, maxOf(previousExpiry, expiresAt))
    }

    @Synchronized
    fun markViewed(context: Context, actor: String, destination: String, requestId: String) {
        if (!isForAccount(context, actor)) return
        manager(context).activeNotifications.filter {
            it.id == noticeId && it.notification.extras.getString(requestExtra) == requestId &&
                it.notification.extras.getString(destinationExtra) == destination
        }.forEach { manager(context).cancel(it.tag, it.id) }
        notifyChanged(context)
    }

    fun active(context: Context): List<Map<String, String>> =
        manager(context).activeNotifications.filter { it.id == noticeId }.sortedByDescending { it.postTime }.mapNotNull {
            val extras = it.notification.extras
            val tag = it.tag ?: return@mapNotNull null
            val target = extras.getString(requestExtra) ?: return@mapNotNull null
            val destination = extras.getString(destinationExtra) ?: return@mapNotNull null
            val actor = extras.getString(accountExtra) ?: return@mapNotNull null
            if (!isForAccount(context, actor)) return@mapNotNull null
            val title = extras.getCharSequence(Notification.EXTRA_TITLE)?.toString() ?: return@mapNotNull null
            mapOf("alertId" to tag, "id" to target, "destination" to destination, "actor" to actor, "title" to title)
        }

    @Synchronized
    fun show(context: Context, alertId: String, requestId: String, actor: String, expiresAt: Long, title: String, destination: String, ring: Boolean) {
        val now = System.currentTimeMillis()
        val timeLeft = expiresAt - now
        val manager = manager(context)
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O ||
            timeLeft <= 0L || !manager.areNotificationsEnabled() ||
            !isForAccount(context, actor) || prefs(context).contains(alertId)) return

        val open = Intent(context, MainActivity::class.java)
            .setData(Uri.parse("loca://booking/$alertId"))
            .addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP)
            .putExtra(alertExtra, alertId)
            .putExtra(requestExtra, requestId)
            .putExtra(accountExtra, actor)
            .putExtra(destinationExtra, destination)
        val dismiss = Intent(context, DismissBookingAlertReceiver::class.java)
            .setData(Uri.parse("loca://booking-dismiss/$alertId"))
            .putExtra(alertExtra, alertId)
            .putExtra(expiryExtra, expiresAt)
            .putExtra(accountExtra, actor)
        val openAction = PendingIntent.getActivity(context, 0, open, PendingIntent.FLAG_IMMUTABLE)
        val dismissAction = PendingIntent.getBroadcast(context, 0, dismiss, PendingIntent.FLAG_IMMUTABLE)

        // Also remember displayed events after Android removes the notification at expiry.
        val editor = prefs(context).edit()
        prefs(context).all.forEach { (key, value) -> if (value is Long && value <= now) editor.remove(key) }
        editor.putLong(alertId, expiresAt).commit()

        val metadata = android.os.Bundle().apply {
            putString(requestExtra, requestId)
            putString(accountExtra, actor)
            putString(destinationExtra, destination)
        }
        val openLabel = when (destination) {
            "delivery_chat" -> "Mở chat"
            "feedback_request", "feedback_connection" -> "Xem báo cáo"
            "preorder", "delivery" -> "Xem đơn"
            else -> context.getString(R.string.booking_alert_open)
        }
        val channel = if (ring) R.string.response_notification_channel_id else R.string.update_notification_channel_id
        val builder = Notification.Builder(context, context.getString(channel))
            .setSmallIcon(R.drawable.ic_notification_loca)
            .setContentTitle(title)
            .setContentText(context.getString(if (ring) R.string.booking_alert_response else R.string.loca_notice_body))
            .setVisibility(Notification.VISIBILITY_PRIVATE)
            .setCategory(Notification.CATEGORY_EVENT)
            .setContentIntent(openAction)
            .setDeleteIntent(dismissAction)
            .setExtras(metadata)
            .setAutoCancel(true)
            .addAction(Notification.Action.Builder(null, openLabel, openAction).build())
            .addAction(Notification.Action.Builder(null, context.getString(R.string.booking_alert_ignore), dismissAction).build())
        if (ring) builder.setTimeoutAfter(timeLeft)
        val notification = builder.build()
        if (ring) notification.flags = notification.flags or Notification.FLAG_INSISTENT
        manager.notify(alertId, noticeId, notification)
        notifyChanged(context)
    }

    private fun manager(context: Context): NotificationManager =
        context.getSystemService(NotificationManager::class.java)

    private fun notifyChanged(context: Context) {
        context.sendBroadcast(Intent(changedAction).setPackage(context.packageName))
    }
    fun receiveDismiss(context: Context, intent: Intent) {
        val actor = intent.getStringExtra(accountExtra) ?: return
        val alertId = intent.getStringExtra(alertExtra)?.takeIf(::isId) ?: return
        dismiss(context, actor, alertId, intent.getLongExtra(expiryExtra, 0))
    }
}

class DismissBookingAlertReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) = BookingAlerts.receiveDismiss(context, intent)
}
