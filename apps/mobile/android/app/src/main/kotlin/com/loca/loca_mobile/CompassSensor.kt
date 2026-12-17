package com.loca.loca_mobile

import android.app.Activity
import android.hardware.GeomagneticField
import android.hardware.Sensor
import android.hardware.SensorEvent
import android.hardware.SensorEventListener
import android.hardware.SensorManager
import android.os.SystemClock
import android.view.Surface
import io.flutter.plugin.common.EventChannel
import kotlin.math.abs
import kotlin.math.atan2
import kotlin.math.sqrt

/** Screen-relative true-north heading. No GPS course is substituted for device orientation. */
class CompassSensor(private val activity: Activity) : EventChannel.StreamHandler, SensorEventListener {
    private val manager = activity.getSystemService(Activity.SENSOR_SERVICE) as SensorManager
    private val sensor = manager.getDefaultSensor(Sensor.TYPE_ROTATION_VECTOR)
    private var sink: EventChannel.EventSink? = null
    private var declination = 0f
    private var lastSent = 0L
    private var accuracy = SensorManager.SENSOR_STATUS_UNRELIABLE
    private val rotation = FloatArray(9)
    private val screen = FloatArray(9)

    override fun onListen(arguments: Any?, events: EventChannel.EventSink) {
        sink = events
        val point = arguments as? Map<*, *>
        val lat = (point?.get("lat") as? Number)?.toFloat()
        val lng = (point?.get("lng") as? Number)?.toFloat()
        if (lat == null || lng == null || !lat.isFinite() || !lng.isFinite() || abs(lat) > 90 || abs(lng) > 180) {
            events.error("position", "Chưa có vị trí để hiệu chỉnh la bàn", null)
            return
        }
        declination = GeomagneticField(lat, lng, 0f, System.currentTimeMillis()).declination
        resume()
    }

    fun resume() {
        accuracy = SensorManager.SENSOR_STATUS_UNRELIABLE
        lastSent = 0
        if (sink == null) return
        if (sensor == null || !manager.registerListener(this, sensor, SensorManager.SENSOR_DELAY_UI)) {
            sink?.error("unavailable", "Thiết bị chưa có dữ liệu la bàn", null)
        }
    }

    fun pause() { manager.unregisterListener(this) }

    override fun onCancel(arguments: Any?) {
        pause()
        sink = null
    }

    override fun onAccuracyChanged(sensor: Sensor?, value: Int) { accuracy = value }

    @Suppress("DEPRECATION")
    override fun onSensorChanged(event: SensorEvent) {
        val now = SystemClock.elapsedRealtime()
        if (event.accuracy != SensorManager.SENSOR_STATUS_NO_CONTACT) {
            accuracy = event.accuracy
        }
        if (now - lastSent < 100) return
        lastSent = now
        SensorManager.getRotationMatrixFromVector(rotation, event.values)
        val axes = when (activity.windowManager.defaultDisplay.rotation) {
            Surface.ROTATION_90 -> SensorManager.AXIS_Y to SensorManager.AXIS_MINUS_X
            Surface.ROTATION_180 -> SensorManager.AXIS_MINUS_X to SensorManager.AXIS_MINUS_Y
            Surface.ROTATION_270 -> SensorManager.AXIS_MINUS_Y to SensorManager.AXIS_X
            else -> SensorManager.AXIS_X to SensorManager.AXIS_Y
        }
        SensorManager.remapCoordinateSystem(rotation, axes.first, axes.second, screen)
        // The top edge projected onto the ground becomes undefined when the phone is vertical.
        val projection = sqrt(screen[1] * screen[1] + screen[4] * screen[4])
        val estimatedError = if (event.values.size >= 5 && event.values[4] >= 0)
            Math.toDegrees(event.values[4].toDouble()) else 15.0
        val error = if (accuracy >= SensorManager.SENSOR_STATUS_ACCURACY_MEDIUM && projection > .3f)
            estimatedError else 180.0
        val magnetic = Math.toDegrees(atan2(screen[1].toDouble(), screen[4].toDouble()))
        sink?.success(mapOf(
            "heading" to ((magnetic + declination + 360) % 360),
            "accuracy" to error,
            "capturedAt" to System.currentTimeMillis()
        ))
    }
}
