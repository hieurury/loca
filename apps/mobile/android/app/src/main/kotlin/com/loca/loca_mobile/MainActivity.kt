package com.loca.loca_mobile

import android.app.Activity
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.net.Uri
import android.os.Build
import android.provider.OpenableColumns
import io.flutter.embedding.android.FlutterActivity
import io.flutter.embedding.engine.FlutterEngine
import io.flutter.plugin.common.MethodChannel
import io.flutter.plugin.common.EventChannel
import java.io.ByteArrayOutputStream

class MainActivity : FlutterActivity() {
    private var pendingFile: MethodChannel.Result? = null
    private var bookingChannel: MethodChannel? = null
    private var compass: CompassSensor? = null
    private val noticeReceiver = object : BroadcastReceiver() {
        override fun onReceive(context: Context, intent: Intent) {
            bookingChannel?.invokeMethod("noticesChanged", null)
        }
    }
    private val fileRequest = 407
    private val fileLimit = 15 * 1024 * 1024

    override fun configureFlutterEngine(flutterEngine: FlutterEngine) {
        super.configureFlutterEngine(flutterEngine)
        compass = CompassSensor(this)
        EventChannel(flutterEngine.dartExecutor.binaryMessenger, "loca/compass")
            .setStreamHandler(compass)
        bookingChannel = MethodChannel(flutterEngine.dartExecutor.binaryMessenger, "loca/booking-alerts").apply {
            setMethodCallHandler { call, result ->
                when (call.method) {
                    "setAccount" -> {
                        val actor = call.argument<String>("actor")?.takeIf(BookingAlerts::isId)
                        BookingAlerts.setAccount(this@MainActivity, actor)
                        result.success(null)
                    }
                    "takeRequest" -> {
                        val alertId = intent.getStringExtra(BookingAlerts.alertExtra)
                        val id = intent.getStringExtra(BookingAlerts.requestExtra)
                        val actor = intent.getStringExtra(BookingAlerts.accountExtra)
                        val destination = intent.getStringExtra(BookingAlerts.destinationExtra) ?: "booking"
                        intent.removeExtra(BookingAlerts.alertExtra)
                        intent.removeExtra(BookingAlerts.requestExtra)
                        intent.removeExtra(BookingAlerts.accountExtra)
                        intent.removeExtra(BookingAlerts.destinationExtra)
                        if (alertId != null && actor != null) {
                            BookingAlerts.stop(this@MainActivity, alertId, actor)
                        } else if (id != null && actor != null) {
                            BookingAlerts.markViewed(this@MainActivity, actor, destination, id)
                        }
                        result.success(if (id != null && actor != null) mapOf("id" to id, "actor" to actor, "destination" to destination) else null)
                    }
                    "activeNotices" -> result.success(BookingAlerts.active(this@MainActivity))
                    "markViewed" -> {
                        val id = call.argument<String>("id")?.takeIf(BookingAlerts::isId)
                        val actor = call.argument<String>("actor")
                        val destination = call.argument<String>("destination")?.takeIf(BookingAlerts::isDestination)
                        if (id != null && actor != null && destination != null) {
                            BookingAlerts.markViewed(this@MainActivity, actor, destination, id)
                        }
                        result.success(null)
                    }
                    "dismissAnswered" -> {
                        val actor = call.argument<String>("actor")
                        val id = call.argument<String>("id")?.takeIf(BookingAlerts::isId)
                        val expiresAt = call.argument<Number>("expiresAt")?.toLong() ?: 0L
                        if (actor != null && id != null) BookingAlerts.dismissAnswered(this@MainActivity, actor, id, expiresAt)
                        result.success(null)
                    }
                    else -> result.notImplemented()
                }
            }
        }
        MethodChannel(flutterEngine.dartExecutor.binaryMessenger, "loca/external-links")
            .setMethodCallHandler { call, result ->
                if (call.method != "openUrl") {
                    result.notImplemented()
                    return@setMethodCallHandler
                }
                val raw = call.argument<String>("url")?.trim() ?: ""
                if (!raw.startsWith("https://") && !raw.startsWith("http://")) {
                    result.success(false)
                    return@setMethodCallHandler
                }
                try {
                    val intent = Intent(Intent.ACTION_VIEW, Uri.parse(raw)).apply {
                        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                    }
                    startActivity(intent)
                    result.success(true)
                } catch (_: Exception) {
                    result.success(false)
                }
            }
        MethodChannel(flutterEngine.dartExecutor.binaryMessenger, "loca/feedback-files")
            .setMethodCallHandler { call, result ->
                if (call.method != "pick") {
                    result.notImplemented()
                } else if (pendingFile != null) {
                    result.error("busy", "Đang chọn tệp", null)
                } else {
                    val picker = Intent(Intent.ACTION_OPEN_DOCUMENT).apply {
                        addCategory(Intent.CATEGORY_OPENABLE)
                        type = "*/*"
                        putExtra(Intent.EXTRA_MIME_TYPES, arrayOf("image/jpeg", "image/png", "image/webp", "video/mp4"))
                    }
                    pendingFile = result
                    try {
                        startActivityForResult(picker, fileRequest)
                    } catch (_: Exception) {
                        pendingFile = null
                        result.error("unavailable", "Không mở được trình chọn tệp", null)
                    }
                }
            }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        if (intent.hasExtra(BookingAlerts.requestExtra)) bookingChannel?.invokeMethod("opened", null)
    }

    override fun onStart() {
        super.onStart()
        compass?.resume()
        val filter = IntentFilter(BookingAlerts.changedAction)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            registerReceiver(noticeReceiver, filter, Context.RECEIVER_NOT_EXPORTED)
        } else {
            registerReceiver(noticeReceiver, filter)
        }
    }

    override fun onStop() {
        compass?.pause()
        unregisterReceiver(noticeReceiver)
        super.onStop()
    }

    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        super.onActivityResult(requestCode, resultCode, data)
        if (requestCode != fileRequest) return
        val reply = pendingFile ?: return
        pendingFile = null
        val uri = data?.data
        if (resultCode != Activity.RESULT_OK || uri == null) {
            reply.success(null)
            return
        }
        Thread {
            try {
                val name = contentResolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)
                    ?.use { cursor -> if (cursor.moveToFirst()) cursor.getString(0) else null } ?: "media"
                val bytes = contentResolver.openInputStream(uri)?.use { input ->
                    val output = ByteArrayOutputStream()
                    val buffer = ByteArray(8192)
                    var count = input.read(buffer)
                    while (count != -1) {
                        if (output.size() + count > fileLimit) throw IllegalArgumentException("Tệp vượt quá 15 MB")
                        output.write(buffer, 0, count)
                        count = input.read(buffer)
                    }
                    output.toByteArray()
                } ?: throw IllegalArgumentException("Không mở được tệp")
                runOnUiThread { reply.success(mapOf("name" to name, "bytes" to bytes)) }
            } catch (_: Exception) {
                runOnUiThread { reply.error("invalid-file", "Không đọc được tệp hoặc tệp vượt quá 15 MB", null) }
            }
        }.start()
    }
}
