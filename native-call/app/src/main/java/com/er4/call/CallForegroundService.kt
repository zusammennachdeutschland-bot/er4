package com.er4.call

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.Service
import android.content.Intent
import android.os.IBinder

/**
 * Keeps microphone and screen capture alive while the call runs in the background.
 * Android only allows that from a foreground service that declares these types.
 */
class CallForegroundService : Service() {

    companion object {
        private const val CHANNEL = "er4_call_service"
        private const val ID = 4243
    }

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        val manager = getSystemService(NotificationManager::class.java)
        manager.createNotificationChannel(
            NotificationChannel(CHANNEL, "مكالمة ER4", NotificationManager.IMPORTANCE_LOW),
        )
        val notification: Notification = Notification.Builder(this, CHANNEL)
            .setSmallIcon(android.R.drawable.presence_video_online)
            .setContentTitle("مكالمة ER4")
            .setContentText("المكالمة شغالة")
            .setOngoing(true)
            .build()
        startForeground(ID, notification)
        return START_NOT_STICKY
    }
}
