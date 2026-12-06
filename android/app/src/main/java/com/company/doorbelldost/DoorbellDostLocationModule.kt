package com.company.doorbelldost

import android.Manifest
import android.annotation.SuppressLint
import android.content.Context
import android.content.pm.PackageManager
import android.location.Location
import android.location.LocationListener
import android.location.LocationManager
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import androidx.core.content.ContextCompat
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import java.util.concurrent.atomic.AtomicBoolean

class DoorbellDostLocationModule(reactContext: ReactApplicationContext) :
  ReactContextBaseJavaModule(reactContext) {

  override fun getName(): String = "DoorbellDostLocation"

  private fun hasLocationPermission(): Boolean {
    val fine = ContextCompat.checkSelfPermission(
      reactApplicationContext,
      Manifest.permission.ACCESS_FINE_LOCATION
    ) == PackageManager.PERMISSION_GRANTED
    val coarse = ContextCompat.checkSelfPermission(
      reactApplicationContext,
      Manifest.permission.ACCESS_COARSE_LOCATION
    ) == PackageManager.PERMISSION_GRANTED
    return fine || coarse
  }

  private fun resolveLocation(promise: Promise, settled: AtomicBoolean, loc: Location) {
    if (settled.compareAndSet(false, true)) {
      val map = Arguments.createMap()
      map.putDouble("lat", loc.latitude)
      map.putDouble("lng", loc.longitude)
      promise.resolve(map)
    }
  }

  @SuppressLint("MissingPermission")
  @ReactMethod
  fun getCurrentLocation(promise: Promise) {
    if (!hasLocationPermission()) {
      promise.reject("E_PERMISSION", "Location permission not granted")
      return
    }

    val manager = reactApplicationContext.getSystemService(Context.LOCATION_SERVICE) as? LocationManager
    if (manager == null) {
      promise.reject("E_NO_MANAGER", "LocationManager unavailable")
      return
    }

    val settled = AtomicBoolean(false)
    val mainHandler = Handler(Looper.getMainLooper())

    val gpsLast = runCatching { manager.getLastKnownLocation(LocationManager.GPS_PROVIDER) }.getOrNull()
    val netLast = runCatching { manager.getLastKnownLocation(LocationManager.NETWORK_PROVIDER) }.getOrNull()
    val passiveLast = runCatching { manager.getLastKnownLocation(LocationManager.PASSIVE_PROVIDER) }.getOrNull()

    val bestCached = listOfNotNull(gpsLast, netLast, passiveLast).maxByOrNull { it.time }
    if (bestCached != null && System.currentTimeMillis() - bestCached.time < 90_000L) {
      resolveLocation(promise, settled, bestCached)
      return
    }

    val provider = when {
      manager.isProviderEnabled(LocationManager.GPS_PROVIDER) -> LocationManager.GPS_PROVIDER
      manager.isProviderEnabled(LocationManager.NETWORK_PROVIDER) -> LocationManager.NETWORK_PROVIDER
      else -> null
    }

    if (provider == null) {
      if (bestCached != null) {
        resolveLocation(promise, settled, bestCached)
      } else {
        promise.reject("E_DISABLED", "Location providers are disabled")
      }
      return
    }

    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
      mainHandler.post {
        try {
          manager.getCurrentLocation(
            provider,
            null,
            reactApplicationContext.mainExecutor
          ) { location ->
            if (location != null) {
              resolveLocation(promise, settled, location)
            } else if (bestCached != null) {
              resolveLocation(promise, settled, bestCached)
            } else if (settled.compareAndSet(false, true)) {
              promise.reject("E_UNAVAILABLE", "Unable to get current location")
            }
          }
        } catch (err: Exception) {
          if (bestCached != null) {
            resolveLocation(promise, settled, bestCached)
          } else if (settled.compareAndSet(false, true)) {
            promise.reject("E_LOCATION", err.message)
          }
        }
      }
    } else {
      val listener = object : LocationListener {
        override fun onLocationChanged(location: Location) {
          resolveLocation(promise, settled, location)
          runCatching { manager.removeUpdates(this) }
        }
        override fun onStatusChanged(p: String?, s: Int, e: Bundle?) {}
        override fun onProviderEnabled(p: String) {}
        override fun onProviderDisabled(p: String) {}
      }

      mainHandler.post {
        try {
          @Suppress("DEPRECATION")
          manager.requestSingleUpdate(provider, listener, Looper.getMainLooper())
        } catch (err: Exception) {
          if (bestCached != null) {
            resolveLocation(promise, settled, bestCached)
          } else if (settled.compareAndSet(false, true)) {
            promise.reject("E_LOCATION", err.message)
          }
        }
      }
    }

    mainHandler.postDelayed({
      if (!settled.get()) {
        if (bestCached != null) {
          resolveLocation(promise, settled, bestCached)
        } else if (settled.compareAndSet(false, true)) {
          promise.reject("E_TIMEOUT", "Location request timed out")
        }
      }
    }, 5500L)
  }
}
