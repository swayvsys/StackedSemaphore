package expo.modules.tasknotifier

import android.Manifest
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

private const val MODULE_NAME = "TaskNotifier"
private const val CHANNEL_ID = "stacked_semaphore_tasks"
private const val CHANNEL_NAME = "Task Status"

class TaskNotifierModule : Module() {
  private val context: Context
    get() = requireNotNull(appContext.reactContext) { "React context is not available" }

  private fun hasPermission(ctx: Context): Boolean {
    return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
      ContextCompat.checkSelfPermission(
        ctx,
        Manifest.permission.POST_NOTIFICATIONS
      ) == PackageManager.PERMISSION_GRANTED
    } else {
      true
    }
  }

  private fun ensureChannel(ctx: Context) {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      val manager = ctx.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager
        ?: return
      if (manager.getNotificationChannel(CHANNEL_ID) == null) {
        val channel = NotificationChannel(
          CHANNEL_ID,
          CHANNEL_NAME,
          NotificationManager.IMPORTANCE_DEFAULT
        ).apply {
          description = "Local notifications when Ansible Semaphore tasks complete or fail"
        }
        manager.createNotificationChannel(channel)
      }
    }
  }

  override fun definition() = ModuleDefinition {
    Name(MODULE_NAME)

    AsyncFunction("hasNotificationPermission") {
      hasPermission(context)
    }

    AsyncFunction("notifyTaskStatus") { taskId: Int, title: String, body: String, isError: Boolean ->
      val ctx = context
      if (!hasPermission(ctx)) {
        return@AsyncFunction mapOf(
          "ok" to false,
          "reason" to "PERMISSION_REQUIRED"
        )
      }

      try {
        ensureChannel(ctx)

        val launchIntent = ctx.packageManager.getLaunchIntentForPackage(ctx.packageName)?.apply {
          flags = Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
        }
        val pendingFlags = PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        val pendingIntent = if (launchIntent != null) {
          PendingIntent.getActivity(ctx, taskId, launchIntent, pendingFlags)
        } else {
          null
        }

        val builder = NotificationCompat.Builder(ctx, CHANNEL_ID)
          .setSmallIcon(ctx.applicationInfo.icon)
          .setContentTitle(title)
          .setContentText(body)
          .setAutoCancel(true)
          .setPriority(
            if (isError) NotificationCompat.PRIORITY_HIGH else NotificationCompat.PRIORITY_DEFAULT
          )

        if (pendingIntent != null) {
          builder.setContentIntent(pendingIntent)
        }

        NotificationManagerCompat.from(ctx).notify(taskId, builder.build())
        mapOf("ok" to true)
      } catch (e: SecurityException) {
        mapOf(
          "ok" to false,
          "reason" to "PERMISSION_REQUIRED",
          "message" to (e.message ?: "")
        )
      } catch (e: Exception) {
        mapOf(
          "ok" to false,
          "reason" to "NOTIFY_FAILED",
          "message" to (e.message ?: "")
        )
      }
    }
  }
}
