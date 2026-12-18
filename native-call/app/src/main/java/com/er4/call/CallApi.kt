package com.er4.call

import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import okhttp3.Response
import okhttp3.WebSocket
import okhttp3.WebSocketListener
import org.json.JSONObject
import java.net.URLEncoder
import java.util.concurrent.TimeUnit

/**
 * Talks to the ER4 worker that the web call page already uses.
 *
 * Host: POST /call/new makes a room and returns its host key, then
 * POST /livekit/token trades that key for a LiveKit url + token.
 * Guest: the worker's websocket lobby hands out a token once the host allows the name.
 */
object CallApi {

    const val BASE = "https://er4-push.er4-mgr.workers.dev"
    private const val WS_BASE = "wss://er4-push.er4-mgr.workers.dev"

    private val json = "application/json; charset=utf-8".toMediaType()
    private val client = OkHttpClient.Builder()
        .connectTimeout(20, TimeUnit.SECONDS)
        .readTimeout(25, TimeUnit.SECONDS)
        .build()

    data class NewRoom(val id: String, val hostKey: String)
    data class Creds(val url: String, val token: String)

    fun newRoom(): NewRoom {
        val req = Request.Builder()
            .url("$BASE/call/new")
            .post("{}".toRequestBody(json))
            .build()
        client.newCall(req).execute().use { res ->
            val body = res.body?.string().orEmpty()
            val obj = JSONObject(body)
            val room = obj.optString("room")
            if (room.isEmpty()) throw IllegalStateException(obj.optString("error", "new_room_failed"))
            return NewRoom(room, obj.optString("hostKey"))
        }
    }

    fun hostToken(room: String, hostKey: String, name: String): Creds {
        val payload = JSONObject()
            .put("room", room)
            .put("name", name)
            .put("h", hostKey)
            .toString()
        val req = Request.Builder()
            .url("$BASE/livekit/token")
            .post(payload.toRequestBody(json))
            .build()
        client.newCall(req).execute().use { res ->
            val obj = JSONObject(res.body?.string().orEmpty())
            if (!obj.optBoolean("ok")) throw IllegalStateException(obj.optString("error", "token_failed"))
            return Creds(obj.optString("url"), obj.optString("token"))
        }
    }

    /** Host side of the lobby: every guest that asks is let in straight away. */
    fun hostLobby(room: String, hostKey: String, onEvent: (JSONObject) -> Unit): WebSocket {
        val url = "$WS_BASE/ws/$room?h=" + URLEncoder.encode(hostKey, "UTF-8")
        return client.newWebSocket(Request.Builder().url(url).build(), listener(onEvent))
    }

    /** Guest side of the lobby: sends the name and waits for the token. */
    fun guestLobby(room: String, name: String, onEvent: (JSONObject) -> Unit): WebSocket {
        val ws = client.newWebSocket(
            Request.Builder().url("$WS_BASE/ws/$room").build(),
            object : WebSocketListener() {
                override fun onOpen(webSocket: WebSocket, response: Response) {
                    webSocket.send(JSONObject().put("t", "hello").put("name", name).toString())
                }

                override fun onMessage(webSocket: WebSocket, text: String) {
                    emit(text, onEvent)
                }
            },
        )
        return ws
    }

    private fun listener(onEvent: (JSONObject) -> Unit) = object : WebSocketListener() {
        override fun onMessage(webSocket: WebSocket, text: String) {
            emit(text, onEvent)
        }
    }

    private fun emit(text: String, onEvent: (JSONObject) -> Unit) {
        try {
            onEvent(JSONObject(text))
        } catch (e: Exception) {
            // a message we do not understand is not worth crashing over
        }
    }
}
