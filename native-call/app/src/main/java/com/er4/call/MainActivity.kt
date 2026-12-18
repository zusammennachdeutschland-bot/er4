package com.er4.call

import android.Manifest
import android.app.Activity
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color
import android.graphics.Typeface
import android.media.projection.MediaProjectionManager
import android.os.Build
import android.os.Bundle
import android.util.TypedValue
import android.view.Gravity
import android.view.View
import android.view.ViewGroup.LayoutParams.MATCH_PARENT
import android.view.ViewGroup.LayoutParams.WRAP_CONTENT
import android.widget.Button
import android.widget.EditText
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.TextView
import io.livekit.android.LiveKit
import io.livekit.android.events.RoomEvent
import io.livekit.android.renderer.SurfaceViewRenderer
import io.livekit.android.room.Room
import io.livekit.android.room.participant.LocalParticipant
import io.livekit.android.room.participant.Participant
import io.livekit.android.room.track.VideoTrack
import io.livekit.android.room.track.screencapture.ScreenCaptureParams
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import io.livekit.android.events.collect
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import okhttp3.WebSocket
import org.json.JSONObject

class MainActivity : Activity() {

    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)

    private var room: Room? = null
    private var eventsJob: Job? = null
    private var lobby: WebSocket? = null

    private lateinit var joinPanel: LinearLayout
    private lateinit var tilesBox: LinearLayout
    private lateinit var statusText: TextView
    private lateinit var codeText: TextView
    private lateinit var nameInput: EditText
    private lateinit var codeInput: EditText
    private lateinit var micBtn: Button
    private lateinit var camBtn: Button
    private lateinit var shareBtn: Button

    private val tiles = HashMap<String, FrameLayout>()
    private val renderers = HashMap<String, SurfaceViewRenderer>()
    private val attached = HashMap<String, VideoTrack?>()

    companion object {
        private const val REQ_PERMS = 41
        private const val REQ_SCREEN = 42
        private const val CHANNEL_ID = "er4_call"
        private const val NOTIF_ID = 4242

        private const val BG = "#0b0d12"
        private const val CARD = "#151922"
        private const val TXT = "#ffffff"
        private const val SUB = "#94a3b8"
        private const val ACCENT = "#2dd4bf"
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        buildUi()
        askPermissions()
    }

    override fun onDestroy() {
        super.onDestroy()
        eventsJob?.cancel()
        lobby?.close(1000, "bye")
        lobby = null
        val r = room
        room = null
        if (r != null) scope.launch { try { r.disconnect() } catch (e: Exception) { } }
        scope.cancel()
    }

    // ---------------------------------------------------------------- UI

    private fun dp(value: Int): Int = (value * resources.displayMetrics.density).toInt()

    private fun buildUi() {
        val root = FrameLayout(this)
        root.setBackgroundColor(Color.parseColor(BG))

        val content = LinearLayout(this)
        content.orientation = LinearLayout.VERTICAL
        root.addView(content, FrameLayout.LayoutParams(MATCH_PARENT, MATCH_PARENT))

        val header = LinearLayout(this)
        header.orientation = LinearLayout.VERTICAL
        header.setPadding(dp(16), dp(14), dp(16), dp(6))
        statusText = TextView(this).apply {
            text = "ER4 مكالمة"
            setTextColor(Color.parseColor(TXT))
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 17f)
            typeface = Typeface.DEFAULT_BOLD
        }
        codeText = TextView(this).apply {
            setTextColor(Color.parseColor(SUB))
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 13f)
            setPadding(0, dp(2), 0, 0)
        }
        header.addView(statusText)
        header.addView(codeText)
        content.addView(header, LinearLayout.LayoutParams(MATCH_PARENT, WRAP_CONTENT))

        tilesBox = LinearLayout(this)
        tilesBox.orientation = LinearLayout.VERTICAL
        content.addView(tilesBox, LinearLayout.LayoutParams(MATCH_PARENT, 0, 1f))

        val controls = LinearLayout(this)
        controls.orientation = LinearLayout.HORIZONTAL
        controls.gravity = Gravity.CENTER
        controls.setPadding(dp(6), dp(6), dp(6), dp(18))
        micBtn = controlButton("المايك") { toggleMic() }
        camBtn = controlButton("الكاميرا") { toggleCamera() }
        shareBtn = controlButton("الشاشة") { toggleScreenShare() }
        val endBtn = controlButton("إنهاء") { hangUp("قفلت المكالمة") }
        for (b in listOf(micBtn, camBtn, shareBtn, endBtn)) {
            val lp = LinearLayout.LayoutParams(0, WRAP_CONTENT, 1f)
            lp.setMargins(dp(4), 0, dp(4), 0)
            controls.addView(b, lp)
        }
        content.addView(controls, LinearLayout.LayoutParams(MATCH_PARENT, WRAP_CONTENT))

        joinPanel = LinearLayout(this)
        joinPanel.orientation = LinearLayout.VERTICAL
        joinPanel.gravity = Gravity.CENTER
        joinPanel.setPadding(dp(28), dp(28), dp(28), dp(28))
        joinPanel.setBackgroundColor(Color.parseColor(BG))

        val title = TextView(this).apply {
            text = "مكالمة ER4"
            setTextColor(Color.parseColor(TXT))
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 26f)
            typeface = Typeface.DEFAULT_BOLD
            gravity = Gravity.CENTER
        }
        val hint = TextView(this).apply {
            text = "صوّر، اتكلم، وشارك شاشتك من الموبايل"
            setTextColor(Color.parseColor(SUB))
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 14f)
            gravity = Gravity.CENTER
            setPadding(0, dp(6), 0, dp(22))
        }
        nameInput = field("اسمك")
        codeInput = field("كود المكالمة (لو حد عمل مكالمة)")
        codeInput.inputType = android.text.InputType.TYPE_CLASS_TEXT

        val newBtn = bigButton("مكالمة جديدة", ACCENT) { startCall(null) }
        val joinBtn = bigButton("انضم بالكود", "#1f2733") {
            val code = codeInput.text.toString().trim().lowercase()
            if (code.length < 8) {
                statusText.text = "الكود ناقص"
                statusText.setTextColor(Color.parseColor(TXT))
            } else {
                startCall(code)
            }
        }

        joinPanel.addView(title)
        joinPanel.addView(hint)
        joinPanel.addView(nameInput, blockLp())
        joinPanel.addView(codeInput, blockLp())
        joinPanel.addView(newBtn, blockLp())
        joinPanel.addView(joinBtn, blockLp())

        root.addView(joinPanel, FrameLayout.LayoutParams(MATCH_PARENT, MATCH_PARENT))
        setContentView(root)
        showJoin()
    }

    private fun blockLp(): LinearLayout.LayoutParams {
        val lp = LinearLayout.LayoutParams(MATCH_PARENT, WRAP_CONTENT)
        lp.setMargins(0, dp(6), 0, dp(6))
        return lp
    }

    private fun field(hint: String): EditText = EditText(this).apply {
        this.hint = hint
        setTextColor(Color.parseColor(TXT))
        setHintTextColor(Color.parseColor(SUB))
        setBackgroundColor(Color.parseColor(CARD))
        setPadding(dp(14), dp(12), dp(14), dp(12))
        textSize = 16f
        inputType = android.text.InputType.TYPE_CLASS_TEXT
    }

    private fun bigButton(label: String, bg: String, onClick: () -> Unit): Button =
        Button(this).apply {
            text = label
            setTextColor(if (bg == ACCENT) Color.parseColor("#06231f") else Color.parseColor(TXT))
            setBackgroundColor(Color.parseColor(bg))
            textSize = 16f
            setOnClickListener { onClick() }
        }

    private fun controlButton(label: String, onClick: () -> Unit): Button =
        Button(this).apply {
            text = label
            setTextColor(Color.parseColor(TXT))
            setBackgroundColor(Color.parseColor(CARD))
            textSize = 13f
            setOnClickListener { onClick() }
        }

    private fun status(message: String) {
        statusText.text = message
    }

    private fun showJoin() {
        joinPanel.visibility = View.VISIBLE
        codeText.text = ""
        status("")
        statusText.text = "ER4 مكالمة"
        micBtn.text = "المايك"
        camBtn.text = "الكاميرا"
        shareBtn.text = "الشاشة"
    }

    // ------------------------------------------------------------ call

    private fun startCall(joinCode: String?) {
        val name = nameInput.text.toString().trim().ifEmpty { "عماد" }
        status("بيفتح المكالمة…")
        scope.launch {
            try {
                if (joinCode.isNullOrBlank()) {
                    val created = withContext(Dispatchers.IO) { CallApi.newRoom() }
                    val creds = withContext(Dispatchers.IO) { CallApi.hostToken(created.id, created.hostKey, name) }
                    openHostLobby(created.id, created.hostKey)
                    join(creds.url, creds.token, created.id, true)
                } else {
                    openGuestLobby(joinCode, name)
                }
            } catch (e: Exception) {
                status("مقدرتش أفتح المكالمة: " + (e.message ?: ""))
            }
        }
    }

    /** The web page's lobby asks the host to let each guest in; here everyone is let in. */
    private fun openHostLobby(roomId: String, hostKey: String) {
        lobby = CallApi.hostLobby(roomId, hostKey) { msg ->
            if (msg.optString("t") == "join") {
                val id = msg.optString("id")
                if (id.isNotEmpty()) {
                    lobby?.send(JSONObject().put("t", "allow").put("id", id).toString())
                }
            }
        }
    }

    private fun openGuestLobby(roomId: String, name: String) {
        lobby = CallApi.guestLobby(roomId, name) { msg ->
            when (msg.optString("t")) {
                "allowed" -> status("اتقبلت، بيدخل…")
                "livekit" -> {
                    val url = msg.optString("url")
                    val token = msg.optString("token")
                    if (url.isNotEmpty() && token.isNotEmpty()) {
                        scope.launch { join(url, token, roomId, false) }
                    }
                }
                "denied" -> status("صاحب المكالمة رفض الدخول")
                "full" -> status("المكالمة كاملة")
                "hostgone" -> status("صاحب المكالمة قفل")
                "err" -> status("مشكلة في المكالمة")
            }
        }
    }

    private suspend fun join(url: String, token: String, roomId: String, isHost: Boolean) {
        val created = LiveKit.create(appContext = applicationContext)
        room = created
        eventsJob = scope.launch { created.events.collect { event -> onRoomEvent(created, event) } }
        try {
            created.connect(url, token)
        } catch (e: Exception) {
            status("الاتصال فشل: " + (e.message ?: ""))
            return
        }
        joinPanel.visibility = View.GONE
        codeText.text = if (isHost) "كود المكالمة: $roomId" else "في مكالمة: $roomId"
        status(if (isHost) "المكالمة شغالة" else "دخلت المكالمة")
        addTile(created.localParticipant, true)
        for (p in created.remoteParticipants.values) addTile(p, false)
        scope.launch { try { created.localParticipant.setMicrophoneEnabled(true) } catch (e: Exception) { } }
        scope.launch { try { created.localParticipant.setCameraEnabled(true) } catch (e: Exception) { } }
        refreshButtons()
    }

    private fun onRoomEvent(r: Room, event: RoomEvent) {
        when (event) {
            is RoomEvent.ParticipantConnected -> addTile(event.participant, false)
            is RoomEvent.ParticipantDisconnected -> removeTile(event.participant.identity?.value ?: "")
            is RoomEvent.TrackSubscribed -> {
                val track = event.track
                if (track is VideoTrack) attach(event.participant.identity?.value ?: "", track)
            }
            is RoomEvent.TrackUnsubscribed -> {
                if (event.track is VideoTrack) attach(event.participant.identity?.value ?: "", null)
            }
            is RoomEvent.TrackUnpublished -> {
                if (event.publication.track is VideoTrack) attach(event.participant.identity?.value ?: "", null)
            }
            is RoomEvent.TrackPublished -> {
                val track = event.publication.track
                if (track is VideoTrack && event.participant is LocalParticipant) {
                    attach(r.localParticipant.identity?.value ?: "", track)
                }
            }
            is RoomEvent.Disconnected -> hangUp("المكالمة اتقفلت")
            is RoomEvent.FailedToConnect -> hangUp("مقدرتش أوصل: " + (event.error.message ?: ""))
            else -> { }
        }
        refreshButtons()
    }

    private fun addTile(participant: Participant, isLocal: Boolean) {
        val id = participant.identity?.value ?: return
        if (tiles.containsKey(id)) return
        val r = room ?: return

        val tile = FrameLayout(this)
        tile.setBackgroundColor(Color.parseColor(CARD))

        val renderer = SurfaceViewRenderer(this)
        r.initVideoRenderer(renderer)
        if (isLocal) renderer.setMirror(true)
        tile.addView(renderer, FrameLayout.LayoutParams(MATCH_PARENT, MATCH_PARENT))

        val label = TextView(this)
        label.text = if (isLocal) "أنا" else (participant.name ?: id)
        label.setTextColor(Color.WHITE)
        label.textSize = 13f
        label.setShadowLayer(6f, 0f, 1f, Color.BLACK)
        label.setPadding(dp(12), dp(8), dp(12), dp(8))
        val labelLp = FrameLayout.LayoutParams(WRAP_CONTENT, WRAP_CONTENT, Gravity.BOTTOM or Gravity.START)
        tile.addView(label, labelLp)

        val lp = LinearLayout.LayoutParams(MATCH_PARENT, 0, 1f)
        lp.setMargins(dp(6), dp(4), dp(6), dp(4))
        tilesBox.addView(tile, lp)

        tiles[id] = tile
        renderers[id] = renderer
    }

    private fun removeTile(id: String) {
        if (id.isEmpty()) return
        tiles.remove(id)?.let { tilesBox.removeView(it) }
        renderers.remove(id)
        attached.remove(id)
    }

    private fun attach(identity: String, track: VideoTrack?) {
        val renderer = renderers[identity] ?: return
        val current = attached[identity]
        if (current === track) return
        if (current != null) {
            try { current.removeRenderer(renderer) } catch (e: Exception) { }
        }
        attached[identity] = track
        if (track != null) {
            try { track.addRenderer(renderer) } catch (e: Exception) { }
        }
    }

    // --------------------------------------------------------- controls

    private fun toggleMic() {
        val r = room ?: return
        scope.launch {
            try { r.localParticipant.setMicrophoneEnabled(!r.localParticipant.isMicrophoneEnabled) } catch (e: Exception) { }
            refreshButtons()
        }
    }

    private fun toggleCamera() {
        val r = room ?: return
        scope.launch {
            try { r.localParticipant.setCameraEnabled(!r.localParticipant.isCameraEnabled) } catch (e: Exception) { }
            refreshButtons()
        }
    }

    private fun toggleScreenShare() {
        val r = room ?: return
        if (r.localParticipant.isScreenShareEnabled) {
            scope.launch {
                try { r.localParticipant.setScreenShareEnabled(false) } catch (e: Exception) { }
                refreshButtons()
            }
            return
        }
        val manager = getSystemService(MEDIA_PROJECTION_SERVICE) as MediaProjectionManager
        @Suppress("DEPRECATION")
        startActivityForResult(manager.createScreenCaptureIntent(), REQ_SCREEN)
    }

    @Deprecated("Deprecated in Java")
    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        super.onActivityResult(requestCode, resultCode, data)
        if (requestCode != REQ_SCREEN) return
        val r = room ?: return
        if (resultCode != RESULT_OK || data == null) {
            status("مشاركة الشاشة اتلغت")
            return
        }
        scope.launch {
            try {
                r.localParticipant.setScreenShareEnabled(true, ScreenCaptureParams(data, NOTIF_ID, screenShareNotification()))
                status("بشارك الشاشة")
            } catch (e: Exception) {
                status("مشاركة الشاشة فشلت: " + (e.message ?: ""))
            }
            refreshButtons()
        }
    }

    private fun screenShareNotification(): Notification {
        val manager = getSystemService(NotificationManager::class.java)
        manager.createNotificationChannel(
            NotificationChannel(CHANNEL_ID, "مشاركة الشاشة", NotificationManager.IMPORTANCE_LOW),
        )
        return Notification.Builder(this, CHANNEL_ID)
            .setSmallIcon(android.R.drawable.presence_video_online)
            .setContentTitle("ER4 مكالمة")
            .setContentText("بشارك الشاشة")
            .setOngoing(true)
            .build()
    }

    private fun refreshButtons() {
        val r = room ?: return
        micBtn.text = if (r.localParticipant.isMicrophoneEnabled) "المايك" else "المايك مقفول"
        camBtn.text = if (r.localParticipant.isCameraEnabled) "الكاميرا" else "الكاميرا مقفولة"
        shareBtn.text = if (r.localParticipant.isScreenShareEnabled) "بشارك" else "الشاشة"
    }

    private fun hangUp(message: String) {
        eventsJob?.cancel()
        eventsJob = null
        lobby?.close(1000, "bye")
        lobby = null
        val r = room
        room = null
        tiles.clear()
        renderers.clear()
        attached.clear()
        tilesBox.removeAllViews()
        if (r != null) {
            scope.launch {
                try { r.disconnect() } catch (e: Exception) { }
                showJoin()
                status(message)
            }
        } else {
            showJoin()
            status(message)
        }
    }

    // ------------------------------------------------------ permissions

    private fun askPermissions() {
        val needed = ArrayList<String>()
        if (checkSelfPermission(Manifest.permission.CAMERA) != PackageManager.PERMISSION_GRANTED) {
            needed.add(Manifest.permission.CAMERA)
        }
        if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
            needed.add(Manifest.permission.RECORD_AUDIO)
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
            checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
        ) {
            needed.add(Manifest.permission.POST_NOTIFICATIONS)
        }
        if (needed.isNotEmpty()) {
            requestPermissions(needed.toTypedArray(), REQ_PERMS)
        }
    }
}
