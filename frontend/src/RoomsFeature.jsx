import React, { useEffect, useMemo, useRef, useState } from "react";
import { apiFetch } from "./api.js";

function wsBase() {
  const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
  return `${proto}//${window.location.host}`;
}

function buildWsUrl(roomCode, token) {
  const base = wsBase();
  const q = new URLSearchParams({ room: roomCode, token });
  return `${base}/ws?${q.toString()}`;
}

// Room code cache (15 min TTL)
const CACHE_KEY = "pc_room_code";
const TTL_MS = 15 * 60 * 1000; // 15 minutes

function loadCachedCode() {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const obj = JSON.parse(raw);
    if (!obj?.code || !obj?.at) return null;
    if (Date.now() - obj.at > TTL_MS) return null;
    return obj.code;
  } catch {
    return null;
  }
}

function saveCachedCode(code) {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify({ code, at: Date.now() }));
  } catch {}
}

export function clearRoomCodeCache() {
  try { localStorage.removeItem(CACHE_KEY); } catch {}
}

// Inline SVG icons
function IconMic({ className }) {
  return (
    <svg className={className} width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 3a4 4 0 0 1 4 4v5a4 4 0 0 1-8 0V7a4 4 0 0 1 4-4z" />
      <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
      <line x1="12" y1="19" x2="12" y2="22" />
      <line x1="8" y1="22" x2="16" y2="22" />
    </svg>
  );
}

function IconMicOff({ className }) {
  return (
    <svg className={className} width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <line x1="1" y1="1" x2="23" y2="23" />
      <path d="M12 3a4 4 0 0 1 4 4v5a4 4 0 0 1-6.5 3.2" />
      <path d="M19 10v2a7 7 0 0 1-10.59 6" />
      <line x1="12" y1="19" x2="12" y2="22" />
      <line x1="8" y1="22" x2="16" y2="22" />
    </svg>
  );
}

function IconVideo({ className }) {
  return (
    <svg className={className} width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="3" y="7" width="13" height="10" rx="2" />
      <polygon points="16,12 21,9 21,15" />
    </svg>
  );
}

function IconVideoOff({ className }) {
  return (
    <svg className={className} width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <line x1="1" y1="1" x2="23" y2="23" />
      <rect x="3" y="7" width="13" height="10" rx="2" />
      <polygon points="16,12 21,9 21,15" />
    </svg>
  );
}

function IconCopy({ className }) {
  return (
    <svg className={className} width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="9" y="9" width="11" height="11" rx="2" />
      <rect x="4" y="4" width="11" height="11" rx="2" />
    </svg>
  );
}

function IconExit({ className }) {
  return (
    <svg className={className} width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="9" />
      <line x1="9" y1="9" x2="15" y2="15" />
      <line x1="15" y1="9" x2="9" y2="15" />
    </svg>
  );
}

function IconSwitchCamera({ className }) {
  return (
    <svg className={className} width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M7 7h3l2-2h4a3 3 0 0 1 3 3v3" />
      <path d="M17 17h-3l-2 2H8a3 3 0 0 1-3-3v-3" />
      <polyline points="7 10 4 13 1 10" />
      <polyline points="23 14 20 11 17 14" />
    </svg>
  );
}

function IconExpand({ className }) {
  return (
    <svg className={className} width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <polyline points="15 3 21 3 21 9" />
      <polyline points="9 21 3 21 3 15" />
      <line x1="21" y1="3" x2="14" y2="10" />
      <line x1="3" y1="21" x2="10" y2="14" />
    </svg>
  );
}

function IconMinimize({ className }) {
  return (
    <svg className={className} width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <polyline points="9 3 3 3 3 9" />
      <polyline points="15 21 21 21 21 15" />
      <line x1="3" y1="3" x2="10" y2="10" />
      <line x1="21" y1="21" x2="14" y2="14" />
    </svg>
  );
}

export function RoomsLobby({ token, onEnterRoom }) {
  const [createBusy, setCreateBusy] = useState(false);
  const [createdCode, setCreatedCode] = useState("");
  const [joinCode, setJoinCode] = useState("");
  const [err, setErr] = useState("");

  useEffect(() => {
    const cached = loadCachedCode();
    if (cached) setCreatedCode(cached);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function createRoom() {
    setErr("");
    // Reuse cached code if valid
    const cached = loadCachedCode();
    if (cached) {
      setCreatedCode(cached);
      return;
    }

    setCreateBusy(true);
    try {
      const res = await apiFetch("/api/rooms", { method: "POST", token });
      setCreatedCode(res.roomCode);
      saveCachedCode(res.roomCode);
    } catch (e) {
      setErr(e.message || "Failed to create room");
    } finally {
      setCreateBusy(false);
    }
  }

  async function joinRoom(e) {
    e.preventDefault();
    setErr("");
    const code = joinCode.trim().toUpperCase();
    if (!code) return;

    try {
      await apiFetch(`/api/rooms/${encodeURIComponent(code)}`, { token });
      onEnterRoom(code);
    } catch (ex) {
      setErr(ex.message || "Room not found");
    }
  }

  return (
    <div className="roomLobby">
      <div className="roomLobbyHead">
        <div className="roomTitle">Rooms</div>
        <div className="roomSub">Create a room or join with a code. Rooms expire after 30 minutes of inactivity.</div>
      </div>

      {err ? <div className="error">{err}</div> : null}

      <div className="roomLobbyGrid">
        <div className="card">
          <div className="cardTitle">
            <div>Create room</div>
          </div>
          <div className="cardBody">
            <button className="btn" type="button" onClick={createRoom} disabled={createBusy}>
              {createBusy ? "Creating..." : "Create"}
            </button>

            {createdCode ? (
              <div className="roomCodeBox">
                <div className="roomCodeLabel">Room code</div>
                <div className="roomCodeRow">
                  <div className="roomCode">{createdCode}</div>
                  <button
                    className="btn"
                    type="button"
                    onClick={() => navigator.clipboard.writeText(createdCode)}
                  >
                    Copy
                  </button>
                  <button className="btn" type="button" onClick={() => onEnterRoom(createdCode)}>
                    Enter
                  </button>
                </div>
              </div>
            ) : (
              <div className="muted">Share the room code with the other user.</div>
            )}
          </div>
        </div>

        <div className="card">
          <div className="cardTitle">
            <div>Join room</div>
          </div>
          <div className="cardBody">
            <form className="form" onSubmit={joinRoom}>
              <label>
                Room code
                <input
                  value={joinCode}
                  onChange={(e) => setJoinCode(e.target.value)}
                  placeholder="e.g. 8CHM2K9P"
                  autoCapitalize="characters"
                />
              </label>
              <button className="btn" type="submit">Join</button>
            </form>
            <div className="muted">Tip: the room must be created first.</div>
          </div>
        </div>
      </div>
    </div>
  );
}

function Chat({ messages, onSend, disabled }) {
  const [text, setText] = useState("");
  const endRef = useRef(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length]);

  return (
    <div className="chat">
      <div className="chatList">
        {messages.map((m, idx) => (
          <div key={idx} className={m.mine ? "chatMsg mine" : "chatMsg"}>
            <div className="chatMeta">
              <span className="chatUser">{m.mine ? "You" : m.from?.username || "Peer"}</span>
              <span className="chatTime">{new Date(m.at).toLocaleTimeString()}</span>
            </div>
            <div className="chatText">{m.text}</div>
          </div>
        ))}
        <div ref={endRef} />
      </div>

      <form
        className="chatForm"
        onSubmit={(e) => {
          e.preventDefault();
          const v = text.trim();
          if (!v) return;
          onSend(v);
          setText("");
        }}
      >
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Message..." disabled={disabled} />
        <button className="btn" type="submit" disabled={disabled}>
          Send
        </button>
      </form>
    </div>
  );
}

export function RoomCall({ token, me, roomCode, onLeave }) {
  const [status, setStatus] = useState("Connecting...");
  const [err, setErr] = useState("");
  const [messages, setMessages] = useState([]);
  const [micOn, setMicOn] = useState(true);
  const [camOn, setCamOn] = useState(true);
  const [peerPresent, setPeerPresent] = useState(false);
  const [remoteActive, setRemoteActive] = useState(false);
  const [audioBlocked, setAudioBlocked] = useState(false);
  const [permState, setPermState] = useState("unknown");
  const [camFacing, setCamFacing] = useState("user"); // 'user' | 'environment'
  const [cameraList, setCameraList] = useState([]); // list of video input devices
  const [selectedCamId, setSelectedCamId] = useState("");
  const [fitStage, setFitStage] = useState(false);
  const stageRef = useRef(null);
  const [sendingVideo, setSendingVideo] = useState(true);

  const localVideoRef = useRef(null);
  const remoteVideoRef = useRef(null);

  const wsRef = useRef(null);
  const pcRef = useRef(null);
  const localStreamRef = useRef(null);
  const pingTimerRef = useRef(null);
  const offererRef = useRef(false);
  const peerPresentRef = useRef(false);
  const negotiatingRef = useRef(false);

  const youLabel = useMemo(() => me?.username || "You", [me]);

  function setPeerPresentSafe(next) {
    peerPresentRef.current = next;
    setPeerPresent(next);
  }

  function pushMsg(m) {
    setMessages((prev) => [...prev, m]);
  }

  function send(obj) {
    const ws = wsRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN) return;
    ws.send(JSON.stringify(obj));
  }

  function applyTrackEnabled(stream) {
    if (!stream) return;
    stream.getAudioTracks().forEach((t) => (t.enabled = micOn));
    stream.getVideoTracks().forEach((t) => (t.enabled = camOn));
  }

  async function tryPlayRemote() {
    const el = remoteVideoRef.current;
    if (!el) return;
    try {
      await el.play();
      setAudioBlocked(false);
    } catch (_) {
      // Autoplay with audio can be blocked until user gesture.
      setAudioBlocked(true);
    }
  }

  function ensurePc() {
    if (pcRef.current) return pcRef.current;

    const pc = new RTCPeerConnection({
      iceServers: [{ urls: ["stun:stun.l.google.com:19302"] }]
    });

    pc.onicecandidate = (e) => {
      if (!e.candidate) return;
      const cand = e.candidate.toJSON ? e.candidate.toJSON() : e.candidate;
      send({ type: "ice", candidate: cand });
    };

    pc.ontrack = (e) => {
      const [stream] = e.streams;
      if (remoteVideoRef.current && stream) {
        remoteVideoRef.current.srcObject = stream;
        setRemoteActive(true);
        // attempt to start audio/video
        setTimeout(() => tryPlayRemote(), 0);
      }
    };

    pc.onconnectionstatechange = () => {
      const s = pc.connectionState;
      if (s === "connected") setStatus("Connected");
      else if (s === "disconnected" || s === "failed") setStatus("Disconnected");
    };

    pc.onnegotiationneeded = async () => {
      // Creator side: if local tracks change after peer joins, renegotiate.
      if (!offererRef.current) return;
      if (!peerPresentRef.current) return;
      await negotiate();
    };

    const ls = localStreamRef.current;
    if (ls) {
      for (const t of ls.getTracks()) pc.addTrack(t, ls);
    }

    pcRef.current = pc;
    return pc;
  }

  async function negotiate() {
    if (!offererRef.current) return;
    if (!peerPresentRef.current) return;

    const ws = wsRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN) return;

    const pc = ensurePc();
    if (pc.signalingState !== "stable") return;
    if (negotiatingRef.current) return;

    negotiatingRef.current = true;
    try {
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      send({
        type: "offer",
        sdp: { type: pc.localDescription.type, sdp: pc.localDescription.sdp }
      });
      setStatus("Calling...");
    } catch (e) {
      setErr(e.message || "Failed to negotiate");
    } finally {
      negotiatingRef.current = false;
    }
  }

  async function startMedia() {
    if (typeof window !== "undefined" && window.isSecureContext === false) {
      setPermState("denied");
      setErr("Camera/mic requires HTTPS (secure context). Open the site via https://bhutia.in (or use localhost) then retry.");
      return false;
    }

    if (!navigator.mediaDevices?.getUserMedia) {
      setPermState("denied");
      setErr("Camera/mic is not supported in this browser.");
      return false;
    }
    setErr((prev) => (prev && prev.includes("permission") ? "" : prev));

    try {
      // First enumerate devices (requires prior permission in some browsers)
      try {
        const devices = await navigator.mediaDevices.enumerateDevices();
        const vids = devices.filter((d) => d.kind === "videoinput");
        setCameraList(vids);
        if (!selectedCamId && vids.length > 0) {
          // do not auto-set selectedCamId; rely on facingMode unless user picks specific device
        }
      } catch (_) {}

      const constraints = {
        video: selectedCamId
          ? { deviceId: { exact: selectedCamId } }
          : { facingMode: camFacing },
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true
        }
      };

      const stream = await navigator.mediaDevices.getUserMedia(constraints);

      // Stop any previous stream to avoid leaked devices.
      try {
        localStreamRef.current?.getTracks()?.forEach((t) => t.stop());
      } catch (_) {}

      localStreamRef.current = stream;
      setPermState("granted");
      applyTrackEnabled(stream);

      if (localVideoRef.current) {
        localVideoRef.current.srcObject = stream;
        try { await localVideoRef.current.play(); } catch (_) {}
      }

      const pc = pcRef.current;
      if (pc) {
        const senders = pc.getSenders();
        const audioTrack = stream.getAudioTracks()[0] || null;
        const videoTrack = stream.getVideoTracks()[0] || null;

        if (audioTrack) {
          const sender = senders.find((s) => s.track && s.track.kind === "audio");
          if (sender) await sender.replaceTrack(audioTrack);
          else pc.addTrack(audioTrack, stream);
        }

        if (videoTrack) {
          const sender = senders.find((s) => s.track && s.track.kind === "video");
          if (sender) await sender.replaceTrack(videoTrack);
          else pc.addTrack(videoTrack, stream);
        }
      }

      if (offererRef.current && peerPresentRef.current) {
        await negotiate();
      }

      return true;
    } catch (e) {
      setPermState("denied");
      setErr("Camera/Mic permission denied. Click 'Enable mic/cam' to retry (chat still works).");
      return false;
    }
  }

  function stopAll() {
    try {
      if (pingTimerRef.current) clearInterval(pingTimerRef.current);
    } catch (_) {}
    pingTimerRef.current = null;

    try {
      wsRef.current?.close();
    } catch (_) {}
    wsRef.current = null;

    try {
      pcRef.current?.close();
    } catch (_) {}
    pcRef.current = null;

    try {
      localStreamRef.current?.getTracks()?.forEach((t) => t.stop());
    } catch (_) {}
    localStreamRef.current = null;

    setRemoteActive(false);
    if (localVideoRef.current) localVideoRef.current.srcObject = null;
    if (remoteVideoRef.current) remoteVideoRef.current.srcObject = null;
  }

  useEffect(() => {
    let cancelled = false;

    async function start() {
      setErr("");
      setStatus("Connecting...");
      setPeerPresentSafe(false);
      setRemoteActive(false);
      setAudioBlocked(false);
      offererRef.current = false;

      // Ask permissions early so the JOINER includes audio/video in the first answer.
      await startMedia();

      if (cancelled) return;

      // Create PC early so it has our tracks before any offer/answer.
      ensurePc();

      const wsUrl = buildWsUrl(roomCode, token);
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        if (cancelled) return;
        setStatus("Waiting for peer...");
        send({ type: "ping" });
        pingTimerRef.current = setInterval(() => send({ type: "ping" }), 20000);
      };

      ws.onclose = () => {
        if (cancelled) return;
        setStatus("Closed");
      };

      ws.onerror = () => {
        if (cancelled) return;
        setErr("WebSocket error");
      };

      ws.onmessage = async (evt) => {
        if (cancelled) return;
        let msg;
        try {
          msg = JSON.parse(evt.data);
        } catch {
          return;
        }

        if (msg.type === "joined") {
          const peers = Array.isArray(msg.peers) ? msg.peers : [];
          const amFirst = peers.length === 0;
          offererRef.current = amFirst;
          setPeerPresentSafe(peers.length > 0);
          setStatus(peers.length ? "Peer found" : "Waiting for peer...");
          // If you are first and peer already existed (rare), negotiate.
          if (amFirst && peers.length) {
            await negotiate();
          }
          return;
        }

        if (msg.type === "peer-joined") {
          setPeerPresentSafe(true);
          // You are the existing participant (offerer) -> make/refresh offer.
          if (offererRef.current) {
            await negotiate();
          }
          return;
        }

        if (msg.type === "peer-left") {
          setStatus("Peer left");
          setPeerPresentSafe(false);
          setRemoteActive(false);
          setAudioBlocked(false);
          try {
            pcRef.current?.close();
          } catch (_) {}
          pcRef.current = null;
          if (remoteVideoRef.current) remoteVideoRef.current.srcObject = null;
          // Recreate PC for next peer.
          ensurePc();
          return;
        }

        if (msg.type === "chat") {
          pushMsg({
            mine: false,
            from: msg.from,
            text: msg.text || "",
            at: Date.now()
          });
          return;
        }

        if (msg.type === "offer") {
          const pc = ensurePc();
          try {
            await pc.setRemoteDescription(msg.sdp);
            const answer = await pc.createAnswer();
            await pc.setLocalDescription(answer);
            send({
              type: "answer",
              sdp: { type: pc.localDescription.type, sdp: pc.localDescription.sdp }
            });
            setStatus("In call");
            return;
          } catch (e) {
            setErr(e.message || "Failed to handle offer");
            return;
          }
        }

        if (msg.type === "answer") {
          const pc = ensurePc();
          try {
            await pc.setRemoteDescription(msg.sdp);
            setStatus("In call");
          } catch (e) {
            setErr(e.message || "Failed to handle answer");
          }
          return;
        }

        if (msg.type === "ice") {
          const pc = ensurePc();
          if (msg.candidate) {
            try {
              await pc.addIceCandidate(msg.candidate);
            } catch (_) {}
          }
          return;
        }

        if (msg.type === "room-expired") {
          setErr("Room expired due to inactivity");
          try { clearRoomCodeCache?.(); } catch (_) {}
          stopAll();
          onLeave();
          return;
        }

        if (msg.type === "error") {
          setErr(msg.error || "Error");
          return;
        }
      };
    }

    start();

    return () => {
      cancelled = true;
      stopAll();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roomCode, token]);

  useEffect(() => {
    applyTrackEnabled(localStreamRef.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [micOn, camOn]);

  useEffect(() => {
    function onFsChange() {
      const active = !!document.fullscreenElement;
      setFitStage(active);
    }
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  async function toggleMic() {
    const ls = localStreamRef.current;
    if (!ls) {
      await startMedia();
      return;
    }
    setMicOn((v) => !v);
  }

  async function toggleCam() {
    const ls = localStreamRef.current;
    if (!ls) {
      await startMedia();
      return;
    }
    setCamOn((v) => !v);
  }

  async function replaceVideoTrackWith(videoConstraints) {
    try {
      const vStream = await navigator.mediaDevices.getUserMedia({ video: videoConstraints, audio: false });
      const newTrack = vStream.getVideoTracks()[0];
      if (!newTrack) throw new Error("No video track");

      const pc = ensurePc();
      const ls = localStreamRef.current || new MediaStream();

      // Replace in local preview stream
      const oldVTracks = ls.getVideoTracks();
      oldVTracks.forEach((t) => t.stop());
      oldVTracks.forEach((t) => ls.removeTrack(t));
      ls.addTrack(newTrack);
      localStreamRef.current = ls;
      if (localVideoRef.current) localVideoRef.current.srcObject = ls;

      // Replace sender track in RTCPeerConnection
      if (pc) {
        const vSender = pc.getSenders().find((s) => s.track && s.track.kind === "video");
        if (vSender) await vSender.replaceTrack(newTrack);
        else pc.addTrack(newTrack, ls);
      }

      setSendingVideo(true);
      setCamOn(true);

      // Keep mic/cam enable flags
      applyTrackEnabled(ls);

      // Renegotiate if needed
      if (offererRef.current && peerPresentRef.current) await negotiate();
    } catch (e) {
      setErr(e.message || "Failed to switch camera");
    }
  }

  async function switchCameraFacing(nextFacing) {
    setCamFacing(nextFacing);
    setSelectedCamId("");
    await replaceVideoTrackWith({ facingMode: nextFacing });
  }

  async function switchCameraDevice(deviceId) {
    setSelectedCamId(deviceId);
    await replaceVideoTrackWith({ deviceId: { exact: deviceId } });
  }

  async function stopSendingVideo() {
    try {
      const pc = ensurePc();
      const ls = localStreamRef.current;
      if (pc) {
        const vSender = pc.getSenders().find((s) => s.track && s.track.kind === "video");
        if (vSender) {
          await vSender.replaceTrack(null);
        }
      }
      if (ls) {
        ls.getVideoTracks().forEach((t) => {
          try { t.stop(); } catch (_) {}
          ls.removeTrack(t);
        });
        if (localVideoRef.current) localVideoRef.current.srcObject = ls;
      }
      setSendingVideo(false);
      setCamOn(false);
      if (offererRef.current && peerPresentRef.current) await negotiate();
    } catch (e) {
      setErr(e.message || "Failed to stop sending video");
    }
  }

  async function startSendingVideo() {
    try {
      const constraints = selectedCamId ? { deviceId: { exact: selectedCamId } } : { facingMode: camFacing };
      await replaceVideoTrackWith(constraints);
    } catch (e) {
      setErr(e.message || "Failed to start sending video");
    }
  }

  return (
    <div className="roomCall">
      <div className="roomCallHead">
        <div>
          <div className="roomTitle">Room {roomCode}</div>
          <div className="roomSub">
            {status}
            {permState === "denied" ? " - permissions needed" : ""}
          </div>
        </div>

        <div className="roomActions">
          <button className="btn" type="button" onClick={() => navigator.clipboard.writeText(roomCode)}>
            <IconCopy className="btnIcon" /> Copy code
          </button>
          <button className="btn" type="button" onClick={() => startMedia()}>
            <IconVideo className="btnIcon" /> Enable mic/cam
          </button>
          <button className="btn" type="button" onClick={toggleMic}>
            {micOn ? (
              <>
                <IconMic className="btnIcon" /> Mute
              </>
            ) : (
              <>
                <IconMicOff className="btnIcon" /> Unmute
              </>
            )}
          </button>
          <button className="btn" type="button" onClick={toggleCam}>
            {camOn ? (
              <>
                <IconVideoOff className="btnIcon" /> Camera off
              </>
            ) : (
              <>
                <IconVideo className="btnIcon" /> Camera on
              </>
            )}
          </button>
          <div className="seg" title="Camera">
            <button className={camFacing === "user" ? "segBtn active" : "segBtn"} type="button" onClick={() => switchCameraFacing("user")}>Front</button>
            <button className={camFacing === "environment" ? "segBtn active" : "segBtn"} type="button" onClick={() => switchCameraFacing("environment")}>Back</button>
          </div>
          {cameraList.length > 1 ? (
            <select
              className="btn"
              value={selectedCamId}
              onChange={(e) => switchCameraDevice(e.target.value)}
              title="Select camera device"
            >
              <option value="">Default</option>
              {cameraList.map((d, idx) => (
                <option key={d.deviceId || idx} value={d.deviceId}>
                  {d.label || `Camera ${idx + 1}`}
                </option>
              ))}
            </select>
          ) : null}
          <button
            className="btn danger"
            type="button"
            onClick={() => {
              try {
                send({ type: "leave" });
              } catch (_) {}
              stopAll();
              onLeave();
            }}
          >
            <IconExit className="btnIcon" /> Leave
          </button>
        </div>
      </div>

      {err ? <div className="error">{err}</div> : null}

      <div className="roomBody">
        <div ref={stageRef} className={fitStage ? "videoStage fit" : "videoStage"}>
          <div className="videoStageInner">
            <div className="videoLabel">Peer</div>
            {!remoteActive ? <div className="videoPlaceholder">Waiting for peer video/audio...</div> : null}
            <video
              ref={remoteVideoRef}
              autoPlay
              playsInline
              className="video remoteVideo"
              onLoadedMetadata={() => tryPlayRemote()}
              onClick={() => tryPlayRemote()}
            />

            <div className="selfPip" title={youLabel}>
              <div className="videoLabel selfLabel">{youLabel}</div>
              {sendingVideo ? (
                <video ref={localVideoRef} autoPlay playsInline muted className="video selfVideo" />
              ) : (
                <div className="videoPlaceholder" style={{ inset: '0' }}>Camera hidden</div>
              )}
            </div>

            {audioBlocked ? (
              <button className="btn tapToPlay" type="button" onClick={() => tryPlayRemote()}>
                Tap to enable audio
              </button>
            ) : null}

            <div className="videoControls">
              <button className="btn" type="button" onClick={toggleMic} title={micOn ? "Mute" : "Unmute"}>
                {micOn ? <IconMic className="btnIcon" /> : <IconMicOff className="btnIcon" />}
              </button>
              <button className="btn" type="button" onClick={sendingVideo ? stopSendingVideo : startSendingVideo} title={sendingVideo ? "Hide my camera (reduce upload)" : "Start sending camera"}>
                {sendingVideo ? <IconVideoOff className="btnIcon" /> : <IconVideo className="btnIcon" />}
              </button>
              <button className="btn" type="button" onClick={() => switchCameraFacing(camFacing === "user" ? "environment" : "user")} title="Switch camera">
                <IconSwitchCamera className="btnIcon" />
              </button>
              <button
                className="btn"
                type="button"
                onClick={async () => {
                  try {
                    const el = stageRef.current;
                    if (!el) return;
                    if (!document.fullscreenElement) {
                      await el.requestFullscreen?.();
                      setFitStage(true);
                    } else {
                      await document.exitFullscreen?.();
                      setFitStage(false);
                    }
                  } catch (_) {}
                }}
                title={fitStage || document.fullscreenElement ? "Exit fullscreen" : "Fullscreen"}
              >
                {fitStage || (typeof document !== 'undefined' && document.fullscreenElement) ? (
                  <IconMinimize className="btnIcon" />
                ) : (
                  <IconExpand className="btnIcon" />
                )}
              </button>
              <button className="btn" type="button" onClick={() => navigator.clipboard.writeText(roomCode)} title="Copy code">
                <IconCopy className="btnIcon" />
              </button>
              <button className="btn danger" type="button" title="Leave" onClick={() => { try { send({ type: "leave" }); } catch (_) {} stopAll(); onLeave(); }}>
                <IconExit className="btnIcon" />
              </button>
            </div>
          </div>
        </div>

        <Chat
          messages={messages}
          disabled={!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN}
          onSend={(text) => {
            send({ type: "chat", text });
            pushMsg({ mine: true, from: { username: youLabel }, text, at: Date.now() });
          }}
        />
      </div>
    </div>
  );
}