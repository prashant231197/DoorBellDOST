package com.doorbelldost.dynamicappicon

import android.app.ActivityManager
import android.app.Service
import android.content.ComponentName
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.os.SystemClock

/**
 * Safely applies launcher alias swaps only after DoorbellDost leaves foreground
 * so Android does not abruptly kill the active task during icon transition.
 */
class DoorbellDostDynamicAppIconChangeService : Service() {
    companion object {
        const val EXTRA_ICON_NAME = "icon_name"
        private const val POLL_INTERVAL_MS = 500L
        private const val MAX_WAIT_MS = 120_000L
    }

    private val handler = Handler(Looper.getMainLooper())
    private var pendingIconName: String? = null
    private var waitStartedAtMs: Long = 0L

    private val applyWhenSafe = object : Runnable {
        override fun run() {
            val iconName = pendingIconName ?: return
            if (!isAppInForeground()) {
                applyAlias(iconName)
                pendingIconName = null
                stopSelf()
            } else if (SystemClock.elapsedRealtime() - waitStartedAtMs < MAX_WAIT_MS) {
                handler.postDelayed(this, POLL_INTERVAL_MS)
            } else {
                pendingIconName = null
                stopSelf()
            }
        }
    }

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        val prefs = getSharedPreferences(DoorbellDostDynamicAppIconModule.PREFS_NAME, MODE_PRIVATE)
        val iconName = intent?.getStringExtra(EXTRA_ICON_NAME)
            ?: prefs.getString(DoorbellDostDynamicAppIconModule.KEY_PENDING_ICON, null)
            ?: return START_NOT_STICKY

        pendingIconName = iconName
        waitStartedAtMs = SystemClock.elapsedRealtime()
        handler.removeCallbacks(applyWhenSafe)
        handler.post(applyWhenSafe)
        return START_NOT_STICKY
    }

    override fun onDestroy() {
        handler.removeCallbacks(applyWhenSafe)
        super.onDestroy()
    }

    private fun isAppInForeground(): Boolean {
        val manager = getSystemService(ACTIVITY_SERVICE) as? ActivityManager ?: return false
        val current = manager.runningAppProcesses?.firstOrNull { it.processName == packageName }
        return current != null && current.importance <= ActivityManager.RunningAppProcessInfo.IMPORTANCE_VISIBLE
    }

    private fun applyAlias(iconName: String) {
        val appInfo = packageManager.getApplicationInfo(packageName, PackageManager.GET_META_DATA)
        val raw = appInfo.metaData?.getString(DoorbellDostDynamicAppIconModule.META_AVAILABLE_ICONS).orEmpty()
        val aliases = raw.split(',').map { it.trim() }.filter { it.isNotEmpty() }
            .associateWith { ComponentName(packageName, "$packageName.MainActivityIcon_$it") }

        val target = aliases[iconName] ?: return
        packageManager.setComponentEnabledSetting(
            ComponentName(packageName, "com.company.doorbelldost.MainActivity"),
            PackageManager.COMPONENT_ENABLED_STATE_ENABLED,
            PackageManager.DONT_KILL_APP
        )
        packageManager.setComponentEnabledSetting(
            target,
            PackageManager.COMPONENT_ENABLED_STATE_ENABLED,
            PackageManager.DONT_KILL_APP
        )
        aliases.forEach { (key, component) ->
            if (key != iconName) {
                packageManager.setComponentEnabledSetting(
                    component,
                    PackageManager.COMPONENT_ENABLED_STATE_DISABLED,
                    PackageManager.DONT_KILL_APP
                )
            }
        }
        getSharedPreferences(DoorbellDostDynamicAppIconModule.PREFS_NAME, MODE_PRIVATE)
            .edit()
            .remove(DoorbellDostDynamicAppIconModule.KEY_PENDING_ICON)
            .apply()
    }
}
