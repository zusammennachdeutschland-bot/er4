package com.er4.call

import android.Manifest
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.media.projection.MediaProjectionConfig
import android.media.projection.MediaProjectionManager
import android.os.Build
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.content.ContextCompat
import io.livekit.android.LiveKit
import io.livekit.android.RoomOptions
import io.livekit.android.renderer.TextureViewRenderer
import io.livekit.android.room.Room
import io.livekit.android.room.participant.Participant
import livekit.org.webrtc.SurfaceViewRenderer
import kotlinx.coroutines.launch
import java.util.concurrent.Executors

/**
 * نسخة تجريبية صغيرة: مكالمة LiveKit أصلية + مشاركة شاشة بـMediaProjection.
 * مش فيها أي شاشة تانية من البرنامج، ومفيش WebView.
 */
class MainActivity : ComponentActivity() {

    private var room: Room? = null
    private var screenShareResult: Intent? = null
    private var projection: android.media.projection.MediaProjection? = null

    private val screenPermission = registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { result ->
        if (result.resultCode == RESULT_OK && result.data != null) {
            screenShareResult = result.data
            startProjection(result.resultCode, result.data!!)
        }
    }

    private val mediaPermission = registerForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) { }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        mediaPermission.launch(arrayOf(Manifest.permission.CAMERA, Manifest.permission.RECORD_AUDIO))
        setContent { Er4CallScreen() }
    }

    @Composable
    private fun Er4CallScreen() {
        var serverUrl by remember { mutableStateOf("wss://er4-rb44glt0.livekit.cloud") }
        var token by remember { mutableStateOf("") }
        var name by remember { mutableStateOf("") }
        var status by remember { mutableStateOf("جاهز") }
        var joined by remember { mutableStateOf(false) }
        var micOn by remember { mutableStateOf(true) }
        var camOn by remember { mutableStateOf(true) }
        var sharing by remember { mutableStateOf(false) }
        var participants by remember { mutableStateOf(listOf<String>()) }
        val scope = rememberCoroutineScope()

        Column(
            Modifier.fillMaxSize().background(Color(0xFF0B0F14)).padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            Text("ER4 مكالمة", color = Color.White, fontSize = 22.sp, fontWeight = FontWeight.Bold)
            Text(status, color = Color(0xFF9FB0C3), fontSize = 13.sp)

            if (!joined) {
                OutlinedTextField(value = serverUrl, onValueChange = { serverUrl = it }, label = { Text("عنوان السيرفر") }, modifier = Modifier.fillMaxWidth())
                OutlinedTextField(value = token, onValueChange = { token = it }, label = { Text("التوكن") }, modifier = Modifier.fillMaxWidth())
                OutlinedTextField(value = name, onValueChange = { name = it }, label = { Text("اسمك (اختياري)") }, modifier = Modifier.fillMaxWidth())
                Button(onClick = {
                    scope.launch {
                        status = "بندخل…"
                        try {
                            val r = connect(serverUrl, token)
                            room = r
                            joined = true
                            status = "في المكالمة"
                            participants = r.remoteParticipants.value.values.map { it.name ?: it.identity ?: "مشارك" }
                        } catch (e: Exception) {
                            status = "مقدرناش ندخل: " + (e.message ?: "خطأ")
                        }
                    }
                }, modifier = Modifier.fillMaxWidth()) { Text("ادخل المكالمة") }
            } else {
                // شبكة المشاركين: كل مشارك في مربع باسمه
                Column(Modifier.weight(1f).fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    participants.forEach { p ->
                        Box(
                            Modifier.weight(1f).fillMaxWidth().background(Color(0xFF121821)),
                            contentAlignment = Alignment.Center
                        ) { Text(p, color = Color.White) }
                    }
                    if (participants.isEmpty()) {
                        Box(Modifier.weight(1f).fillMaxWidth().background(Color(0xFF121821)), contentAlignment = Alignment.Center) {
                            Text("مستنيين حد يدخل", color = Color(0xFF9FB0C3))
                        }
                    }
                }

                Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                    Button(onClick = {
                        scope.launch {
                            val r = room ?: return@launch
                            micOn = !micOn
                            r.localParticipant.setMicrophoneEnabled(micOn)
                        }
                    }, modifier = Modifier.weight(1f)) { Text(if (micOn) "كتم" else "شغّل المايك") }

                    Button(onClick = {
                        scope.launch {
                            val r = room ?: return@launch
                            camOn = !camOn
                            r.localParticipant.setCameraEnabled(camOn)
                        }
                    }, modifier = Modifier.weight(1f)) { Text(if (camOn) "اقفل الكاميرا" else "شغّل الكاميرا") }
                }
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                    Button(onClick = { askScreenShare() }, modifier = Modifier.weight(1f)) {
                        Text(if (sharing) "اقفل مشاركة الشاشة" else "شارك الشاشة")
                    }
                    Button(onClick = {
                        scope.launch {
                            try { room?.disconnect() } catch (_: Exception) {}
                            room = null; joined = false; sharing = false; status = "خرجت من المكالمة"
                        }
                    }, modifier = Modifier.weight(1f), colors = ButtonDefaults.buttonColors(containerColor = Color(0xFFB91C1C))) {
                        Text("إنهاء")
                    }
                }
            }
        }
    }

    private suspend fun connect(url: String, token: String): Room {
        val r = LiveKit.create(applicationContext, RoomOptions())
        r.connect(url, token)
        r.localParticipant.setMicrophoneEnabled(true)
        r.localParticipant.setCameraEnabled(true)
        return r
    }

    /** مشاركة الشاشة: إذن MediaProjection من المستخدم، وبعدها الخدمة الأمامية، وبعدها النشر. */
    private fun askScreenShare() {
        val mgr = getSystemService(Context.MEDIA_PROJECTION_SERVICE) as MediaProjectionManager
        val intent = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
            mgr.createScreenCaptureIntent(MediaProjectionConfig.createConfigForUserChoice())
        } else {
            mgr.createScreenCaptureIntent()
        }
        screenPermission.launch(intent)
    }

    private fun startProjection(resultCode: Int, data: Intent) {
        val mgr = getSystemService(Context.MEDIA_PROJECTION_SERVICE) as MediaProjectionManager
        val proj = mgr.getMediaProjection(resultCode, data) ?: return
        projection = proj
        ContextCompat.startForegroundService(this, Intent(this, ScreenShareService::class.java))
        val r = room ?: return
        r.localParticipant.setScreenShareEnabled(true, proj)
    }

    override fun onDestroy() {
        super.onDestroy()
        try { projection?.stop() } catch (_: Exception) {}
        stopService(Intent(this, ScreenShareService::class.java))
    }
}
