package com.doorbelldost.splashdownload

import expo.modules.kotlin.functions.Coroutine
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.io.File
import java.io.FileOutputStream
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicBoolean

class DoorbellDostSplashDownloadModule : Module() {
    companion object {
        private const val MAX_ALLOWED_BYTES = 2_000_000
        private const val MAX_TIMEOUT_MS = 10_000
    }

    override fun definition() = ModuleDefinition {
        Name("DoorbellDostSplashDownload")

        AsyncFunction("download") Coroutine { urlString: String, destinationPath: String, maxBytes: Int, timeoutMs: Int ->
            withContext(Dispatchers.IO) {
                require(maxBytes in 1..MAX_ALLOWED_BYTES) { "maxBytes out of allowed range" }
                require(timeoutMs in 1..MAX_TIMEOUT_MS) { "timeoutMs out of allowed range" }

                val url = URL(urlString)
                require(url.protocol == "https" && url.userInfo == null) { "HTTPS without userinfo required" }

                val cacheDir = appContext.reactContext!!.cacheDir.canonicalFile
                val targetFile = File(destinationPath).canonicalFile
                require(
                    targetFile.path.startsWith(cacheDir.path + File.separator) &&
                        targetFile.name.startsWith("splash-temp-")
                ) { "Destination must be a splash-temp-* file inside cacheDir" }

                val connection = (url.openConnection() as HttpURLConnection).apply {
                    instanceFollowRedirects = false
                    connectTimeout = timeoutMs
                    readTimeout = timeoutMs
                }

                val timedOut = AtomicBoolean(false)
                val watchdog = Executors.newSingleThreadScheduledExecutor()
                val timeoutFuture = watchdog.schedule({
                    timedOut.set(true)
                    connection.disconnect()
                }, timeoutMs.toLong(), TimeUnit.MILLISECONDS)

                try {
                    require(connection.responseCode == HttpURLConnection.HTTP_OK) { "download_status_or_redirect" }
                    require(connection.contentLengthLong <= maxBytes) { "asset_size" }

                    connection.inputStream.use { input ->
                        FileOutputStream(targetFile).use { output ->
                            val buffer = ByteArray(8192)
                            var totalRead = 0L
                            while (!timedOut.get()) {
                                val read = input.read(buffer)
                                if (read < 0) break
                                totalRead += read
                                require(totalRead <= maxBytes) { "asset_size" }
                                output.write(buffer, 0, read)
                            }
                            check(!timedOut.get()) { "download_timeout" }
                            check(totalRead > 0) { "download_empty_or_timeout" }
                        }
                    }
                } catch (e: Exception) {
                    targetFile.delete()
                    throw e
                } finally {
                    timeoutFuture.cancel(false)
                    watchdog.shutdownNow()
                    connection.disconnect()
                }
            }
        }
    }
}
