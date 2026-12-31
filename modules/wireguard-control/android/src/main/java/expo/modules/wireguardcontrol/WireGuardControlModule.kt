package expo.modules.wireguardcontrol

import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.net.Uri
import android.provider.Settings
import androidx.core.content.ContextCompat
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

private const val MODULE_NAME = "WireGuardControl"
private const val WIREGUARD_PACKAGE = "com.wireguard.android"
private const val WIREGUARD_RECEIVER = "com.wireguard.android.model.TunnelManager\$IntentReceiver"
private const val ACTION_SET_TUNNEL_UP = "com.wireguard.android.action.SET_TUNNEL_UP"
private const val ACTION_SET_TUNNEL_DOWN = "com.wireguard.android.action.SET_TUNNEL_DOWN"
private const val PERMISSION_CONTROL_TUNNELS = "com.wireguard.android.permission.CONTROL_TUNNELS"

class WireGuardControlModule : Module() {
  private val context: Context
    get() = requireNotNull(appContext.reactContext) { "React context is not available" }

  private fun isPackageInstalled(ctx: Context, packageName: String): Boolean {
    return try {
      if (ctx.packageManager.getLaunchIntentForPackage(packageName) != null) {
        true
      } else {
        @Suppress("DEPRECATION")
        ctx.packageManager.getPackageInfo(packageName, 0)
        true
      }
    } catch (_: Exception) {
      false
    }
  }

  private fun hasPermission(ctx: Context): Boolean {
    return ContextCompat.checkSelfPermission(
      ctx,
      PERMISSION_CONTROL_TUNNELS
    ) == PackageManager.PERMISSION_GRANTED
  }

  private fun checkVpnActive(ctx: Context): Boolean {
    return try {
      val cm = ctx.getSystemService(Context.CONNECTIVITY_SERVICE) as? ConnectivityManager
        ?: return false

      val activeNetwork = cm.activeNetwork
      if (activeNetwork != null) {
        val activeCaps = cm.getNetworkCapabilities(activeNetwork)
        if (activeCaps?.hasTransport(NetworkCapabilities.TRANSPORT_VPN) == true) {
          return true
        }
      }

      @Suppress("DEPRECATION")
      val networks = cm.allNetworks
      for (network in networks) {
        val caps = cm.getNetworkCapabilities(network)
        if (caps?.hasTransport(NetworkCapabilities.TRANSPORT_VPN) == true) {
          return true
        }
      }
      false
    } catch (_: Exception) {
      false
    }
  }

  override fun definition() = ModuleDefinition {
    Name(MODULE_NAME)

    AsyncFunction("isWireGuardInstalled") {
      isPackageInstalled(context, WIREGUARD_PACKAGE)
    }

    AsyncFunction("isVpnActive") {
      checkVpnActive(context)
    }

    AsyncFunction("hasControlPermission") {
      hasPermission(context)
    }

    AsyncFunction("setTunnelState") { tunnelName: String, up: Boolean ->
      val trimmed = tunnelName.trim()
      if (trimmed.isEmpty()) {
        return@AsyncFunction mapOf(
          "ok" to false,
          "reason" to "MISSING_TUNNEL_NAME"
        )
      }

      val ctx = context
      if (!isPackageInstalled(ctx, WIREGUARD_PACKAGE)) {
        return@AsyncFunction mapOf(
          "ok" to false,
          "reason" to "WIREGUARD_NOT_INSTALLED"
        )
      }

      if (!hasPermission(ctx)) {
        return@AsyncFunction mapOf(
          "ok" to false,
          "reason" to "PERMISSION_REQUIRED"
        )
      }

      val action = if (up) ACTION_SET_TUNNEL_UP else ACTION_SET_TUNNEL_DOWN
      try {
        val intent = Intent(action).apply {
          `package` = WIREGUARD_PACKAGE
          component = ComponentName(WIREGUARD_PACKAGE, WIREGUARD_RECEIVER)
          putExtra("tunnel", trimmed)
        }
        ctx.sendBroadcast(intent)
        mapOf(
          "ok" to true,
          "action" to action,
          "tunnel" to trimmed
        )
      } catch (_: SecurityException) {
        mapOf(
          "ok" to false,
          "reason" to "PERMISSION_REQUIRED"
        )
      } catch (e: Exception) {
        mapOf(
          "ok" to false,
          "reason" to "BROADCAST_FAILED",
          "message" to (e.message ?: "")
        )
      }
    }

    AsyncFunction("openWireGuardApp") {
      return@AsyncFunction try {
        val launchIntent = context.packageManager.getLaunchIntentForPackage(WIREGUARD_PACKAGE)
          ?: return@AsyncFunction false
        launchIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        context.startActivity(launchIntent)
        true
      } catch (_: Exception) {
        false
      }
    }

    AsyncFunction("openAppSettings") {
      return@AsyncFunction try {
        val intent = Intent(
          Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
          Uri.fromParts("package", context.packageName, null)
        ).apply {
          addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        context.startActivity(intent)
        true
      } catch (_: Exception) {
        false
      }
    }
  }
}
