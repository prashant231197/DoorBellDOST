package com.doorbelldost.dynamicappicon

import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.SharedPreferences
import android.content.pm.PackageManager
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class NoManagedAliasesException :
    CodedException("No DoorbellDost-managed launcher aliases were found")

class UnknownIconAliasException(name: String) :
    CodedException("Unknown DoorbellDost launcher icon alias: $name")

class DoorbellDostDynamicAppIconModule : Module() {
    companion object {
        const val PREFS_NAME = "doorbelldost_dynamic_app_icon"
        const val KEY_PENDING_ICON = "pending_icon"
        const val META_AVAILABLE_ICONS = "com.doorbelldost.dynamicappicon.AVAILABLE_ICONS"
        const val DEFAULT_ALIAS = "default"
    }

    private val context: Context
        get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

    private val prefs: SharedPreferences
        get() = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)

    override fun definition() = ModuleDefinition {
        Name("DoorbellDostDynamicAppIcon")

        Function("getAvailableIcons") {
            loadAliases().keys.sortedWith(
                compareBy<String> { it != DEFAULT_ALIAS }.thenBy { it }
            )
        }

        Function("getAppIcon") {
            resolveActiveAlias(loadAliases())
        }

        Function("setAppIcon") { name: String ->
            val normalized = if (name == "doorbelldost") DEFAULT_ALIAS else name
            val aliases = loadAliases()
            if (!aliases.containsKey(normalized)) {
                throw UnknownIconAliasException(name)
            }
            if (resolveActiveAlias(aliases) == normalized) {
                prefs.edit().remove(KEY_PENDING_ICON).apply()
            } else {
                scheduleIconChange(normalized)
            }
        }

        OnCreate {
            val pending = prefs.getString(KEY_PENDING_ICON, null) ?: return@OnCreate
            val aliases = runCatching { loadAliases() }.getOrNull() ?: return@OnCreate
            if (!aliases.containsKey(pending) || resolveActiveAlias(aliases) == pending) {
                prefs.edit().remove(KEY_PENDING_ICON).apply()
            } else {
                scheduleIconChange(pending)
            }
        }
    }

    private fun loadAliases(): Map<String, ComponentName> {
        val packageName = context.packageName
        val appInfo = context.packageManager.getApplicationInfo(packageName, PackageManager.GET_META_DATA)
        val raw = appInfo.metaData?.getString(META_AVAILABLE_ICONS).orEmpty()
        val names = raw.split(',').map { it.trim() }.filter { it.isNotEmpty() }
        if (names.isEmpty()) throw NoManagedAliasesException()
        return names.associateWith { iconName ->
            ComponentName(packageName, "$packageName.MainActivityIcon_$iconName")
        }
    }

    private fun resolveActiveAlias(aliases: Map<String, ComponentName>): String {
        val pm = context.packageManager
        val active = aliases.entries.firstOrNull { (key, component) ->
            when (pm.getComponentEnabledSetting(component)) {
                PackageManager.COMPONENT_ENABLED_STATE_ENABLED -> true
                PackageManager.COMPONENT_ENABLED_STATE_DISABLED,
                PackageManager.COMPONENT_ENABLED_STATE_DISABLED_USER,
                PackageManager.COMPONENT_ENABLED_STATE_DISABLED_UNTIL_USED -> false
                else -> key == DEFAULT_ALIAS
            }
        }
        return active?.key ?: DEFAULT_ALIAS
    }

    private fun scheduleIconChange(iconName: String) {
        prefs.edit().putString(KEY_PENDING_ICON, iconName).apply()
        val intent = Intent(context, DoorbellDostDynamicAppIconChangeService::class.java)
            .putExtra(DoorbellDostDynamicAppIconChangeService.EXTRA_ICON_NAME, iconName)
        runCatching { context.startService(intent) }
    }
}
