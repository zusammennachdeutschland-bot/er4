package com.er4.call

import android.Manifest
import android.app.Activity
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color
import android.graphics.drawable.GradientDrawable
import android.graphics.PointF
import android.graphics.Typeface
import android.media.projection.MediaProjectionManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import android.util.TypedValue
import android.view.Gravity
import android.view.View
import android.view.ViewGroup.LayoutParams.MATCH_PARENT
import android.view.ViewGroup.LayoutParams.WRAP_CONTENT
import android.widget.EditText
import android.widget.FrameLayout
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.TextView
import android.widget.Toast
import io.livekit.android.LiveKit
import io.livekit.android.RoomOptions
import io.livekit.android.room.track.LocalVideoTrackOptions
import io.livekit.android.room.track.VideoCaptureParameter
import io.livekit.android.audio.ScreenAudioCapturer
import io.livekit.android.events.RoomEvent
import io.livekit.android.events.collect
import io.livekit.android.renderer.SurfaceViewRenderer
import io.livekit.android.room.Room
import io.livekit.android.room.participant.LocalParticipant
import io.livekit.android.room.participant.Participant
import io.livekit.android.room.track.DataPublishReliability
import io.livekit.android.room.track.LocalAudioTrack
import io.livekit.android.room.track.LocalVideoTrack
import io.livekit.android.room.track.Track
import io.livekit.android.room.track.VideoTrack
import io.livekit.android.room.track.screencapture.ScreenCaptureParams
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import okhttp3.WebSocket
import org.json.JSONObject

class MainActivity : Activity() {

    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)

    private var room: Room? = null
    private var eventsJob: Job? = null
    private var lobby: WebSocket? = null
    private var annotations: AnnotationOverlay? = null
    private var screenAudio: ScreenAudioCapturer? = null
    private lateinit var appSettings: com.er4.call.Settings
    private lateinit var settingsPanel: LinearLayout
    private var selectedIndex = 0
    private var currentRoom = ""
    private var peopleOpen = false

    private lateinit var joinPanel: LinearLayout
    private lateinit var tilesBox: LinearLayout
    private lateinit var statusText: TextView
    private lateinit var codeCard: LinearLayout
    private lateinit var codeText: TextView
    private lateinit var nameInput: EditText
    private lateinit var codeInput: EditText
    private lateinit var micBtn: ImageView
    private lateinit var camBtn: ImageView
    private lateinit var shareBtn: ImageView
    private lateinit var pauseBtn: ImageView
    private lateinit var penBtn: ImageView
    private lateinit var peopleBtn: ImageView
    private lateinit var peoplePanel: LinearLayout
    private lateinit var endBtn: ImageView
    private lateinit var strokeLayer: StrokeLayerView
    private lateinit var pauseCard: TextView

    private val tiles = HashMap<String, FrameLayout>()
    private val renderers = HashMap<String, SurfaceViewRenderer>()
    private val attached = HashMap<String, VideoTrack?>()

    companion object {
        private const val REQ_PERMS = 41
        private const val REQ_SCREEN = 42
        private const val CHANNEL_ID = "er4_call"
        private const val NOTIF_ID = 4242
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        appSettings = com.er4.call.Settings(this)
        buildUi()
        askPermissions()
    }

    override fun onDestroy() {
        super.onDestroy()
        annotations?.hide()
        eventsJob?.cancel()
        lobby?.close(1000, "bye")
        lobby = null
        val r = room
        room = null
        if (r != null) scope.launch { runCatching { r.disconnect() } }
        scope.cancel()
    }

    // ---------------------------------------------------------------- UI

    private fun dp(v: Int) = Ui.dp(this, v)

    private fun buildUi() {
        val root = FrameLayout(this)
        root.setBackgroundColor(Ui.BG)

        val content = LinearLayout(this)
        content.orientation = LinearLayout.VERTICAL
        root.addView(content, FrameLayout.LayoutParams(MATCH_PARENT, MATCH_PARENT))

        // header: status + call code card
        val header = LinearLayout(this)
        header.orientation = LinearLayout.VERTICAL
        header.setPadding(dp(18), dp(16), dp(18), dp(8))
        statusText = TextView(this).apply {
            text = "مكالمة ER4"
            setTextColor(Ui.TXT)
            textSize = 18f
            typeface = Ui.font(this@MainActivity, true)
        }
        header.addView(statusText)

        codeCard = LinearLayout(this)
        codeCard.orientation = LinearLayout.HORIZONTAL
        codeCard.gravity = Gravity.CENTER_VERTICAL
        codeCard.background = Ui.card(this, Ui.CARD, 16, Ui.BORDER)
        codeCard.setPadding(dp(14), dp(10), dp(10), dp(10))
        val cardLp = LinearLayout.LayoutParams(MATCH_PARENT, WRAP_CONTENT)
        cardLp.topMargin = dp(10)
        codeText = TextView(this).apply {
            setTextColor(Ui.GOLD)
            textSize = 15f
            typeface = Ui.font(this@MainActivity, true)
        }
        codeCard.addView(codeText, LinearLayout.LayoutParams(0, WRAP_CONTENT, 1f))
        val copy = ImageView(this)
        copy.setImageResource(R.drawable.ic_desktop_computer)
        copy.alpha = 0.0f
        copy.visibility = View.GONE
        val copyBtn = TextView(this).apply {
            text = "انسخ اللينك"
            setTextColor(Ui.TEAL)
            textSize = 14f
            typeface = Ui.font(this@MainActivity, true)
            setPadding(dp(12), dp(6), dp(12), dp(6))
            setOnClickListener {
                copy("https://er4-ota.pages.dev/call.html#" + currentRoom)
            }
        }
        codeCard.addView(copyBtn)
        val copyCodeBtn = TextView(this).apply {
            text = "الكود"
            setTextColor(Ui.MUTED)
            textSize = 13f
            typeface = Ui.font(this@MainActivity, true)
            setPadding(dp(8), dp(6), dp(8), dp(6))
            setOnClickListener { copy(currentRoom) }
        }
        codeCard.addView(copyCodeBtn)
        codeCard.visibility = View.GONE
        header.addView(codeCard, cardLp)
        content.addView(header, LinearLayout.LayoutParams(MATCH_PARENT, WRAP_CONTENT))

        tilesBox = LinearLayout(this)
        tilesBox.orientation = LinearLayout.VERTICAL
        content.addView(tilesBox, LinearLayout.LayoutParams(MATCH_PARENT, 0, 1f))

        // controls: round icon cards, state shows in the colour
        val controls = LinearLayout(this)
        controls.orientation = LinearLayout.HORIZONTAL
        controls.gravity = Gravity.CENTER
        controls.setPadding(dp(6), dp(6), dp(6), dp(20))
        micBtn = control(R.drawable.ic_microphone) { toggleMic() }
        camBtn = control(R.drawable.ic_video_camera) { toggleCamera() }
        shareBtn = control(R.drawable.ic_desktop_computer) { toggleScreenShare() }
        pauseBtn = control(R.drawable.ic_pause_button) { togglePauseShare() }
        penBtn = control(R.drawable.ic_artist_palette) { toggleAnnotations() }
        peopleBtn = control(R.drawable.ic_people) { togglePeople() }
        endBtn = control(R.drawable.ic_telephone_receiver) { hangUp("قفلت المكالمة") }
        for (b in listOf(micBtn, camBtn, shareBtn, pauseBtn, penBtn, peopleBtn, endBtn)) {
            val lp = LinearLayout.LayoutParams(0, dp(58), 1f)
            lp.setMargins(dp(3), 0, dp(3), 0)
            controls.addView(b, lp)
        }
        content.addView(controls, LinearLayout.LayoutParams(MATCH_PARENT, WRAP_CONTENT))

        strokeLayer = StrokeLayerView(this)
        strokeLayer.isClickable = false
        root.addView(strokeLayer, FrameLayout.LayoutParams(MATCH_PARENT, MATCH_PARENT))

        pauseCard = TextView(this).apply {
            text = "المشاركة متوقفة مؤقتًا"
            setTextColor(Ui.TXT)
            textSize = 16f
            typeface = Ui.font(this@MainActivity, true)
            gravity = Gravity.CENTER
            background = Ui.card(this@MainActivity, Ui.CARD, 16, Ui.BORDER)
            setPadding(dp(20), dp(16), dp(20), dp(16))
            visibility = View.GONE
        }
        val pcLp = FrameLayout.LayoutParams(WRAP_CONTENT, WRAP_CONTENT, Gravity.CENTER)
        root.addView(pauseCard, pcLp)

        peoplePanel = LinearLayout(this)
        peoplePanel.orientation = LinearLayout.VERTICAL
        peoplePanel.background = Ui.card(this, Ui.CARD, 16, Ui.BORDER)
        peoplePanel.setPadding(dp(16), dp(14), dp(16), dp(14))
        peoplePanel.visibility = View.GONE
        val peopleLp = FrameLayout.LayoutParams(WRAP_CONTENT, WRAP_CONTENT, Gravity.BOTTOM or Gravity.END)
        peopleLp.setMargins(0, 0, dp(14), dp(96))
        root.addView(peoplePanel, peopleLp)

        joinPanel = LinearLayout(this)
        joinPanel.orientation = LinearLayout.VERTICAL
        joinPanel.gravity = Gravity.CENTER
        joinPanel.setPadding(dp(28), dp(28), dp(28), dp(28))
        joinPanel.setBackgroundColor(Ui.BG)

        val title = TextView(this).apply {
            text = "مكالمة ER4"
            setTextColor(Ui.TXT)
            textSize = 30f
            typeface = Ui.font(this@MainActivity, true)
            gravity = Gravity.CENTER
        }
        val accent = View(this)
        accent.background = Ui.card(this, Ui.GOLD, 3, Ui.GOLD)
        val accentLp = LinearLayout.LayoutParams(dp(48), dp(3))
        accentLp.gravity = Gravity.CENTER_HORIZONTAL
        accentLp.topMargin = dp(10)
        accentLp.bottomMargin = dp(26)

        nameInput = field("اسمك")
        codeInput = field("كود المكالمة")

        val newBtn = bigButton("مكالمة جديدة", Ui.TEAL, Ui.ON_DARK) { startCall(null) }
        val joinBtn = bigButton("انضم بالكود", Ui.CARD, Ui.TXT) {
            val code = codeInput.text.toString().trim().lowercase()
            if (code.length < 8) status("الكود ناقص") else startCall(code)
        }

        joinPanel.addView(title)
        joinPanel.addView(accent, accentLp)
        joinPanel.addView(nameInput, blockLp())
        joinPanel.addView(codeInput, blockLp())
        joinPanel.addView(newBtn, blockLp())
        joinPanel.addView(joinBtn, blockLp())

        val settingsBtn = TextView(this).apply {
            text = "الإعدادات"
            setTextColor(Ui.MUTED)
            textSize = 14f
            typeface = Ui.font(this@MainActivity, true)
            gravity = Gravity.CENTER
            setPadding(dp(12), dp(16), dp(12), dp(6))
            setOnClickListener { showSettings() }
        }
        joinPanel.addView(settingsBtn)

        root.addView(joinPanel, FrameLayout.LayoutParams(MATCH_PARENT, MATCH_PARENT))
        buildSettingsPanel()
        root.addView(settingsPanel, FrameLayout.LayoutParams(MATCH_PARENT, MATCH_PARENT))
        settingsPanel.visibility = View.GONE
        setContentView(root)
        showJoin()
    }

    private fun blockLp(): LinearLayout.LayoutParams {
        val lp = LinearLayout.LayoutParams(MATCH_PARENT, WRAP_CONTENT)
        lp.setMargins(0, dp(6), 0, dp(6))
        return lp
    }

    private fun control(icon: Int, onClick: () -> Unit): ImageView = ImageView(this).apply {
        setImageResource(icon)
        setPadding(dp(14), dp(14), dp(14), dp(14))
        background = Ui.circle(this@MainActivity, Ui.CARD_SOFT, Ui.BORDER)
        setOnClickListener { onClick() }
        scaleType = ImageView.ScaleType.FIT_CENTER
    }

    private fun field(hint: String): EditText = EditText(this).apply {
        this.hint = hint
        setTextColor(Ui.TXT)
        setHintTextColor(Ui.MUTED)
        background = Ui.card(this@MainActivity, Ui.CARD, 16, Ui.BORDER)
        setPadding(dp(16), dp(14), dp(16), dp(14))
        textSize = 16f
        typeface = Ui.font(this@MainActivity)
        inputType = android.text.InputType.TYPE_CLASS_TEXT
    }

    private fun bigButton(label: String, bg: Int, fg: Int, onClick: () -> Unit): TextView =
        TextView(this).apply {
            text = label
            setTextColor(fg)
            textSize = 17f
            typeface = Ui.font(this@MainActivity, true)
            gravity = Gravity.CENTER
            background = Ui.card(this@MainActivity, bg, 16, if (bg == Ui.CARD) Ui.BORDER else bg)
            setPadding(dp(18), dp(16), dp(18), dp(16))
            isClickable = true
            setOnClickListener { onClick() }
        }

    private fun copy(value: String) {
        if (value.isEmpty()) return
        val cm = getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
        cm.setPrimaryClip(ClipData.newPlainText("ER4", value))
        Toast.makeText(this, "اتنسخ", Toast.LENGTH_SHORT).show()
    }

    private fun status(message: String) {
        statusText.text = message
    }

    private fun showJoin() {
        peopleOpen = false
        peoplePanel.visibility = View.GONE
        joinPanel.visibility = View.VISIBLE
        codeCard.visibility = View.GONE
        pauseCard.visibility = View.GONE
        strokeLayer.clearAll()
        status("مكالمة ER4")
        paintControls()
    }

    private fun buildSettingsPanel() {
        settingsPanel = LinearLayout(this)
        settingsPanel.orientation = LinearLayout.VERTICAL
        settingsPanel.setPadding(dp(22), dp(28), dp(22), dp(28))
        settingsPanel.setBackgroundColor(Ui.BG)

        val title = TextView(this).apply {
            text = "الإعدادات"
            setTextColor(Ui.TXT)
            textSize = 24f
            typeface = Ui.font(this@MainActivity, true)
        }
        settingsPanel.addView(title)

        settingsPanel.addView(rowLabel("صوت الشير"))
        settingsPanel.addView(segmented(listOf("مع الصوت", "بدون صوت"), if (appSettings.audioWithShare) 0 else 1) { i ->
            appSettings.audioWithShare = i == 0
        })

        settingsPanel.addView(rowLabel("الرسم التلقائي"))
        settingsPanel.addView(segmented(listOf("مفتوح", "مقفول"), if (appSettings.autoDraw) 0 else 1) { i ->
            appSettings.autoDraw = i == 0
        })

        settingsPanel.addView(rowLabel("لون القلم"))
        settingsPanel.addView(colorRow())

        settingsPanel.addView(rowLabel("جودة الفيديو"))
        val q = when (appSettings.quality) {
            "low" -> 2
            "medium" -> 1
            else -> 0
        }
        settingsPanel.addView(segmented(listOf("عالي", "متوسط", "منخفض"), q) { i ->
            appSettings.quality = when (i) {
                2 -> "low"
                1 -> "medium"
                else -> "high"
            }
        })

        val back = TextView(this).apply {
            text = "رجوع"
            setTextColor(Ui.TEAL)
            textSize = 16f
            typeface = Ui.font(this@MainActivity, true)
            gravity = Gravity.CENTER
            setPadding(dp(16), dp(16), dp(16), dp(16))
            setOnClickListener { hideSettings() }
        }
        val backLp = LinearLayout.LayoutParams(MATCH_PARENT, WRAP_CONTENT)
        backLp.topMargin = dp(24)
        settingsPanel.addView(back, backLp)
    }

    private fun rowLabel(text: String): TextView = TextView(this).apply {
        this.text = text
        setTextColor(Ui.MUTED)
        textSize = 14f
        typeface = Ui.font(this@MainActivity, true)
        setPadding(0, dp(20), 0, dp(8))
    }

    private fun segmented(options: List<String>, selected: Int, onPick: (Int) -> Unit): LinearLayout {
        val row = LinearLayout(this)
        row.orientation = LinearLayout.HORIZONTAL
        val buttons = ArrayList<TextView>()
        fun paint() {
            for ((i, b) in buttons.withIndex()) {
                val on = i == selectedIndex
                b.setTextColor(if (on) Ui.ON_DARK else Ui.TXT)
                b.background = Ui.card(this, if (on) Ui.TEAL else Ui.CARD, 14, if (on) Ui.TEAL else Ui.BORDER)
            }
        }
        for ((i, label) in options.withIndex()) {
            val b = TextView(this).apply {
                text = label
                textSize = 14f
                typeface = Ui.font(this@MainActivity, true)
                gravity = Gravity.CENTER
                setPadding(dp(10), dp(12), dp(10), dp(12))
                isClickable = true
                setOnClickListener {
                    selectedIndex = i
                    paint()
                    onPick(i)
                }
            }
            buttons.add(b)
            val lp = LinearLayout.LayoutParams(0, WRAP_CONTENT, 1f)
            lp.setMargins(dp(3), 0, dp(3), 0)
            row.addView(b, lp)
        }
        selectedIndex = selected
        paint()
        return row
    }

    private fun colorRow(): LinearLayout {
        val row = LinearLayout(this)
        row.orientation = LinearLayout.HORIZONTAL
        val colors = listOf("#2dd4bf", "#d4b26a", "#ffffff", "#ef4444")
        for (hex in colors) {
            val dot = View(this)
            val selected = appSettings.penColor.equals(hex, ignoreCase = true)
            dot.background = GradientDrawable().apply {
                shape = GradientDrawable.OVAL
                setColor(Color.parseColor(hex))
                setStroke(dp(if (selected) 3 else 1), if (selected) Ui.TEAL else Ui.BORDER)
            }
            val lp = LinearLayout.LayoutParams(dp(34), dp(34))
            lp.setMargins(dp(6), dp(2), dp(6), dp(2))
            dot.setOnClickListener {
                appSettings.penColor = hex
                rebuildSettings()
            }
            row.addView(dot, lp)
        }
        return row
    }

    private fun showSettings() {
        joinPanel.visibility = View.GONE
        settingsPanel.visibility = View.VISIBLE
    }

    private fun hideSettings() {
        settingsPanel.visibility = View.GONE
        joinPanel.visibility = View.VISIBLE
    }

    private fun rebuildSettings() {
        val parent = settingsPanel.parent as? android.view.ViewGroup ?: return
        val index = parent.indexOfChild(settingsPanel)
        parent.removeView(settingsPanel)
        buildSettingsPanel()
        parent.addView(settingsPanel, index, FrameLayout.LayoutParams(MATCH_PARENT, MATCH_PARENT))
    }

    private fun togglePeople() {
        peopleOpen = !peopleOpen
        if (peopleOpen) rebuildPeople()
        peoplePanel.visibility = if (peopleOpen) View.VISIBLE else View.GONE
        paintControls()
    }

    private fun rebuildPeople() {
        if (!peopleOpen) return
        val r = room ?: return
        peoplePanel.removeAllViews()
        val people = ArrayList<String>()
        val me = r.localParticipant.name ?: "أنا"
        people.add(me)
        for (p in r.remoteParticipants.values) people.add(p.name ?: p.identity?.value ?: "")

        val title = TextView(this).apply {
            text = "الموجودون (" + people.size + ")"
            setTextColor(Ui.GOLD)
            textSize = 15f
            typeface = Ui.font(this@MainActivity, true)
            setPadding(0, 0, 0, dp(8))
        }
        peoplePanel.addView(title)
        for (name in people) {
            val row = TextView(this).apply {
                text = name.ifEmpty { "—" }
                setTextColor(Ui.TXT)
                textSize = 14f
                typeface = Ui.font(this@MainActivity)
                setPadding(0, dp(6), 0, dp(6))
            }
            peoplePanel.addView(row)
        }
    }

    private fun paintControls() {
        val r = room
        micBtn.background = Ui.circle(this, if (r?.localParticipant?.isMicrophoneEnabled == true) Ui.TEAL else Ui.CARD_SOFT, Ui.BORDER)
        camBtn.background = Ui.circle(this, if (r?.localParticipant?.isCameraEnabled == true) Ui.TEAL else Ui.CARD_SOFT, Ui.BORDER)
        val sharing = r?.localParticipant?.isScreenShareEnabled == true
        shareBtn.background = Ui.circle(this, if (sharing) Ui.GOLD else Ui.CARD_SOFT, Ui.BORDER)
        pauseBtn.visibility = if (sharing) View.VISIBLE else View.INVISIBLE
        val paused = r?.localParticipant?.getTrackPublication(Track.Source.SCREEN_SHARE)?.muted == true
        pauseBtn.background = Ui.circle(this, if (paused) Ui.DANGER else Ui.CARD_SOFT, Ui.BORDER)
        penBtn.background = Ui.circle(this, if (annotations?.isShown() == true) Ui.TEAL else Ui.CARD_SOFT, Ui.BORDER)
        peopleBtn.background = Ui.circle(this, if (peopleOpen) Ui.TEAL else Ui.CARD_SOFT, Ui.BORDER)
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
                status("مقدرتش أفتح المكالمة")
            }
        }
    }

    private fun openHostLobby(roomId: String, hostKey: String) {
        lobby = CallApi.hostLobby(roomId, hostKey) { msg ->
            if (msg.optString("t") == "join") {
                val id = msg.optString("id")
                if (id.isNotEmpty()) lobby?.send(JSONObject().put("t", "allow").put("id", id).toString())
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
                    if (url.isNotEmpty() && token.isNotEmpty()) scope.launch { join(url, token, roomId, false) }
                }
                "denied" -> status("صاحب المكالمة رفض الدخول")
                "full" -> status("المكالمة كاملة")
                "hostgone" -> status("صاحب المكالمة قفل")
                "err" -> status("مشكلة في المكالمة")
            }
        }
    }

    private suspend fun join(url: String, token: String, roomId: String, isHost: Boolean) {
        val (cw, ch, cfps) = appSettings.cameraParams()
        val (sw, sh, sfps) = appSettings.screenParams()
        val created = LiveKit.create(
            appContext = applicationContext,
            options = RoomOptions(
                videoTrackCaptureDefaults = LocalVideoTrackOptions(captureParams = VideoCaptureParameter(cw, ch, cfps)),
                screenShareTrackCaptureDefaults = LocalVideoTrackOptions(
                    isScreencast = true,
                    captureParams = VideoCaptureParameter(sw, sh, sfps),
                ),
            ),
        )
        room = created
        eventsJob = scope.launch { created.events.collect { event -> onRoomEvent(created, event) } }
        try {
            created.connect(url, token)
        } catch (e: Exception) {
            status("الاتصال فشل")
            return
        }
        joinPanel.visibility = View.GONE
        codeCard.visibility = View.VISIBLE
        currentRoom = roomId
        codeText.text = "الكود: $roomId"
        status(if (isHost) "المكالمة شغالة" else "دخلت المكالمة")
        addTile(created.localParticipant, true)
        for (p in created.remoteParticipants.values) addTile(p, false)
        scope.launch { runCatching { created.localParticipant.setMicrophoneEnabled(true) } }
        scope.launch { runCatching { created.localParticipant.setCameraEnabled(true) } }
        paintControls()
    }

    private fun onRoomEvent(r: Room, event: RoomEvent) {
        when (event) {
            is RoomEvent.ParticipantConnected -> {
                addTile(event.participant, false)
                if (annotations?.isShown() == true) sendHistory()
            }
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
            is RoomEvent.DataReceived -> onAnnotationData(event.data)
            is RoomEvent.Disconnected -> hangUp("المكالمة اتقفلت")
            is RoomEvent.FailedToConnect -> hangUp("مقدرتش أوصل")
            else -> { }
        }
        paintControls()
        rebuildPeople()
    }

    private fun addTile(participant: Participant, isLocal: Boolean) {
        val id = participant.identity?.value ?: return
        if (tiles.containsKey(id)) return
        val r = room ?: return

        val tile = FrameLayout(this)
        tile.background = Ui.card(this, Ui.CARD, 16, Ui.BORDER)
        tile.clipToOutline = true

        val renderer = SurfaceViewRenderer(this)
        r.initVideoRenderer(renderer)
        if (isLocal) renderer.setMirror(true)
        tile.addView(renderer, FrameLayout.LayoutParams(MATCH_PARENT, MATCH_PARENT))

        val label = TextView(this)
        label.text = if (isLocal) "أنا" else (participant.name ?: id)
        label.setTextColor(Ui.TXT)
        label.textSize = 13f
        label.typeface = Ui.font(this, true)
        label.setPadding(dp(12), dp(8), dp(12), dp(8))
        tile.addView(label, FrameLayout.LayoutParams(WRAP_CONTENT, WRAP_CONTENT, Gravity.BOTTOM or Gravity.START))

        val lp = LinearLayout.LayoutParams(MATCH_PARENT, 0, 1f)
        lp.setMargins(dp(8), dp(5), dp(8), dp(5))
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
        if (current != null) runCatching { current.removeRenderer(renderer) }
        attached[identity] = track
        if (track != null) runCatching { track.addRenderer(renderer) }
    }

    // --------------------------------------------------------- controls

    private fun toggleMic() {
        val r = room ?: return
        scope.launch {
            runCatching { r.localParticipant.setMicrophoneEnabled(!r.localParticipant.isMicrophoneEnabled) }
            paintControls()
        }
    }

    private fun toggleCamera() {
        val r = room ?: return
        scope.launch {
            runCatching { r.localParticipant.setCameraEnabled(!r.localParticipant.isCameraEnabled) }
            paintControls()
        }
    }

    private fun toggleScreenShare() {
        val r = room ?: return
        if (r.localParticipant.isScreenShareEnabled) {
            scope.launch {
                runCatching { r.localParticipant.setScreenShareEnabled(false) }
                stopScreenAudio()
                annotations?.hide()
                stopService(Intent(this@MainActivity, CallForegroundService::class.java))
                paintControls()
            }
            return
        }
        val manager = getSystemService(MEDIA_PROJECTION_SERVICE) as MediaProjectionManager
        @Suppress("DEPRECATION")
        startActivityForResult(manager.createScreenCaptureIntent(), REQ_SCREEN)
    }

    /** Stops sending frames entirely: nothing of the screen leaves the phone until resumed. */
    private fun togglePauseShare() {
        val r = room ?: return
        val pub = r.localParticipant.getTrackPublication(Track.Source.SCREEN_SHARE) ?: return
        val track = pub.track ?: return
        val nowPaused = !pub.muted
        if (nowPaused) track.stop() else track.start()
        sendJson(JSONObject().put("t", "p").put("on", nowPaused))
        status(if (nowPaused) "الشير متوقف مؤقتًا" else "الشير رجع")
        paintControls()
    }

    private fun toggleAnnotations() {
        val shown = annotations?.isShown() == true
        if (shown) {
            annotations?.hide()
            paintControls()
            return
        }
        if (!AnnotationOverlay.canDrawOver(this)) {
            Toast.makeText(this, "لازم تسمح للتطبيق يرسم فوق التطبيقات التانية", Toast.LENGTH_LONG).show()
            startActivity(Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, Uri.parse("package:$packageName")))
            return
        }
        showAnnotations()
    }

    private fun showAnnotations() {
        val overlay = annotations ?: AnnotationOverlay(
            this,
            defaultPenColor = runCatching { Color.parseColor(appSettings.penColor) }.getOrDefault(Ui.TEAL),
            onStroke = { json -> sendJson(json) },
            onCleared = { sendJson(JSONObject().put("t", "c")) },
            onClosed = { paintControls() },
        ).also { annotations = it }
        overlay.show()
        paintControls()
    }

    private fun sendJson(json: JSONObject) {
        val r = room ?: return
        scope.launch {
            runCatching { r.localParticipant.publishData(json.toString().toByteArray(), DataPublishReliability.RELIABLE, "ann") }
        }
    }

    private fun sendHistory() {
        val overlay = annotations ?: return
        if (!overlay.isShown()) return
        val strokes = overlay.history()
        if (strokes.length() == 0) return
        sendJson(JSONObject().put("t", "h").put("s", strokes))
    }

    private fun onAnnotationData(bytes: ByteArray) {
        val json = runCatching { JSONObject(String(bytes)) }.getOrNull() ?: return
        when (json.optString("t")) {
            "s" -> {
                val color = runCatching { Color.parseColor(json.optString("c")) }.getOrDefault(Ui.TEAL)
                val width = json.optDouble("w", 6.0).toFloat()
                val pts = json.optJSONArray("p") ?: return
                val stroke = Stroke(color, width)
                for (i in 0 until pts.length()) {
                    val pair = pts.optJSONArray(i) ?: continue
                    stroke.points.add(PointF(pair.optDouble(0).toFloat(), pair.optDouble(1).toFloat()))
                }
                strokeLayer.add(stroke, true)
            }
            "c" -> strokeLayer.clearAll()
            "h" -> {
                strokeLayer.clearAll()
                val list = json.optJSONArray("s") ?: return
                for (i in 0 until list.length()) {
                    val one = list.optJSONObject(i) ?: continue
                    val color = runCatching { Color.parseColor(one.optString("c")) }.getOrDefault(Ui.TEAL)
                    val width = one.optDouble("w", 6.0).toFloat()
                    val pts = one.optJSONArray("p") ?: continue
                    val stroke = Stroke(color, width)
                    for (k in 0 until pts.length()) {
                        val pair = pts.optJSONArray(k) ?: continue
                        stroke.points.add(PointF(pair.optDouble(0).toFloat(), pair.optDouble(1).toFloat()))
                    }
                    strokeLayer.add(stroke, true)
                }
            }
            "p" -> pauseCard.visibility = if (json.optBoolean("on")) View.VISIBLE else View.GONE
        }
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
        startService(Intent(this, CallForegroundService::class.java))
        scope.launch {
            val ok = runCatching {
                r.localParticipant.setScreenShareEnabled(true, ScreenCaptureParams(data, NOTIF_ID, screenShareNotification()))
            }.isSuccess
            if (!ok) status("مشاركة الشاشة فشلت")
            paintControls()
            if (ok) {
                if (appSettings.audioWithShare) startScreenAudio()
                if (appSettings.autoDraw) showAnnotations()
            }
        }
    }

    /** Device sound (video, music, a lesson) rides along with the share, mixed into the mic track. */
    private fun askScreenAudio() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) return
        android.app.AlertDialog.Builder(this)
            .setMessage("تشارك صوت الجهاز مع الشاشة؟")
            .setPositiveButton("مع الصوت") { _, _ -> startScreenAudio() }
            .setNegativeButton("بدون صوت") { _, _ -> }
            .show()
    }

    private fun startScreenAudio() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) return
        val r = room ?: return
        if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
            status("محتاج إذن المايك لصوت الشير")
            return
        }
        val screenTrack = r.localParticipant.getTrackPublication(Track.Source.SCREEN_SHARE)?.track as? LocalVideoTrack
        val micTrack = r.localParticipant.getTrackPublication(Track.Source.MICROPHONE)?.track as? LocalAudioTrack
        if (screenTrack == null || micTrack == null) return
        val capturer = ScreenAudioCapturer.createFromScreenShareTrack(screenTrack)
        if (capturer == null) {
            status("الجهاز ده مش بيسمح بتسجيل صوته")
            return
        }
        capturer.gain = 0.9f
        screenAudio = capturer
        micTrack.setAudioBufferCallback(capturer)
        status("بشارك الشاشة مع الصوت")
    }

    private fun stopScreenAudio() {
        val r = room
        val micTrack = r?.localParticipant?.getTrackPublication(Track.Source.MICROPHONE)?.track as? LocalAudioTrack
        runCatching { micTrack?.setAudioBufferCallback(null) }
        runCatching { screenAudio?.releaseAudioResources() }
        screenAudio = null
    }

    private fun screenShareNotification(): Notification {
        val manager = getSystemService(NotificationManager::class.java)
        manager.createNotificationChannel(
            NotificationChannel(CHANNEL_ID, "مشاركة الشاشة", NotificationManager.IMPORTANCE_LOW),
        )
        return Notification.Builder(this, CHANNEL_ID)
            .setSmallIcon(android.R.drawable.presence_video_online)
            .setContentTitle("مكالمة ER4")
            .setContentText("بشارك الشاشة")
            .setOngoing(true)
            .build()
    }

    private fun hangUp(message: String) {
        stopScreenAudio()
        runCatching { stopService(Intent(this, CallForegroundService::class.java)) }
        annotations?.hide()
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
                runCatching { r.disconnect() }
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
        if (needed.isNotEmpty()) requestPermissions(needed.toTypedArray(), REQ_PERMS)
    }
}
