package com.loca.loca_mobile

import android.app.Application
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.content.ContentResolver
import android.media.AudioAttributes
import android.net.Uri
import android.os.Build

class LocaApplication : Application() {
    override fun onCreate() {
        super.onCreate()
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return

        val audio = AudioAttributes.Builder()
            .setUsage(AudioAttributes.USAGE_NOTIFICATION)
            .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
            .build()
        val sound = Uri.Builder()
            .scheme(ContentResolver.SCHEME_ANDROID_RESOURCE)
            .authority(packageName)
            .appendPath("raw")
            .appendPath(resources.getResourceEntryName(R.raw.loca_notice))
            .build()
        val responseChannel = NotificationChannel(
            getString(R.string.response_notification_channel_id),
            getString(R.string.response_notification_channel_name),
            NotificationManager.IMPORTANCE_HIGH,
        ).apply { description = getString(R.string.response_notification_channel_description) }
        val updatesChannel = NotificationChannel(
            getString(R.string.update_notification_channel_id),
            getString(R.string.update_notification_channel_name),
            NotificationManager.IMPORTANCE_HIGH,
        ).apply { description = getString(R.string.update_notification_channel_description) }
        val channels = listOf(responseChannel, updatesChannel)
        channels.forEach {
            it.lockscreenVisibility = Notification.VISIBILITY_PRIVATE
            it.enableVibration(true)
            it.setSound(sound, audio)
        }
        getSystemService(NotificationManager::class.java).createNotificationChannels(channels)
    }
}
