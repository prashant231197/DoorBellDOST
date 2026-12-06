package com.doorbelldost.fleetconsumer

import android.graphics.Color

/**
 * Styling and geometry guards for DoorbellDost's Fleet Consumer live arrival circle.
 * Uses DoorbellDost brand orange (#F97316).
 */
object DoorbellDostFleetArrivalStyle {
    val ARRIVAL_FILL_COLOR: Int = Color.argb(26, 249, 115, 22)
    val ARRIVAL_STROKE_COLOR: Int = Color.argb(77, 249, 115, 22)
    const val ARRIVAL_STROKE_WIDTH_PX = 2.0f
    const val DEFAULT_RADIUS_METERS = 150.0

    fun positiveMeters(value: Any?): Double {
        val num = (value as? Number)?.toDouble() ?: return DEFAULT_RADIUS_METERS
        return if (num.isFinite() && num > 0.0) num else DEFAULT_RADIUS_METERS
    }

    fun isValidCoordinate(lat: Double, lng: Double): Boolean {
        return lat.isFinite() && lng.isFinite() && lat in -90.0..90.0 && lng in -180.0..180.0
    }
}
