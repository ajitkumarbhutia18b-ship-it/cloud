import React, { useEffect, useMemo, useRef, useState } from "react";
import { apiFetch, apiFetchBlob, downloadWithAuth, getToken, setToken } from "./api.js";
import { RoomCall, RoomsLobby } from "./RoomsFeature.jsx";

const PAGE = {
  FILES: "files",
  PHOTOS: "photos",
  VIDEOS: "videos",
  OTHERS: "others",
  ROOMS: "rooms",
  ROOM: "room",
  VIEWER: "viewer"
};

const VIEW = {
  TILES: "tiles",
  LIST: "list"
};

function Card({ title, children, className, right }) {
  return (
    <div className={className ? `card ${className}` : "card"}>
      <div className="cardTitle">
        <div>{title}</div>
        {right ? <div className="cardRight">{right}</div> : null}
      </div>
      <div className="cardBody">{children}</div>
    </div>
  );
}

function extOf(name) {
  const idx = name.lastIndexOf(".");
  if (idx < 0) return "";
  return name.slice(idx + 1).toLowerCase();
}

function isImageFile(file) {
  const ct = (file.contentType || "").toLowerCase();
  if (ct.startsWith("image/")) return true;
  const ext = extOf(file.name || "");
  return ["png", "jpg", "jpeg", "gif", "webp", "bmp", "svg"].includes(ext);
}

function isVideoFile(file) {
  const ct = (file.contentType || "").toLowerCase();
  if (ct.startsWith("video/")) return true;
  const ext = extOf(file.name || "");
  return ["mp4", "webm", "mov", "mkv", "avi", "m4v", "3gp"].includes(ext);
}

function Segment({ value, onChange, options }) {
  return (
    <div className="seg">
      {options.map((opt) => (
        <button
          key={opt.value}
          className={value === opt.value ? "segBtn active" : "segBtn"}
          type="button"
          onClick={() => onChange(opt.value)}
        >
          {opt.label}
        </button>
      ))}
    </div>
  );
}

function Shelf({ items, kind, thumbs, onOpen, onDownload, onDelete, busy }) {
  if (items.length === 0) return null;
  return (
    <div className="shelf">
      {items.map((f) => (
        <button
          key={f.id}
          type="button"
          className="shelfTile"
          onClick={() => onOpen(f)}
          disabled={busy}
          title={f.name}
        >
          <div
            className={
              kind === "photo" ? "shelfThumb" : kind === "video" ? "shelfThumb video" : "shelfThumb other"
            }
            style={
              kind === "photo" && thumbs.get(f.id)
                ? { backgroundImage: `url(${thumbs.get(f.id)})` }
                : undefined
            }
          >
            {kind === "video" ? <div className="playOverlay">Play</div> : null}
            {kind === "other" ? <div className="fileOverlay">File</div> : null}
          </div>
          <div className="shelfMeta">
            <div className="shelfName">{f.name}</div>
            <div className="shelfSub">{formatBytes(f.sizeBytes)}</div>
          </div>

          <div className="shelfActions" onClick={(e) => e.stopPropagation()}>
            <button className="btn" type="button" onClick={() => onDownload(f)} disabled={busy}>
              Download
            </button>
            <button className="btn danger" type="button" onClick={() => onDelete(f.id)} disabled={busy}>
              Delete
            </button>
          </div>
        </button>
      ))}
    </div>
  );
}

export default function App() {
  const [token, setTokenState] = useState(() => getToken());
  const [me, setMe] = useState(null);

  const [page, setPage] = useState(PAGE.FILES);
  const lastPageRef = useRef(PAGE.FILES);


  const [activeRoom, setActiveRoom] = useState("");
  const [viewPhotos, setViewPhotos] = useState(VIEW.TILES);
  const [viewVideos, setViewVideos] = useState(VIEW.TILES);
  const [viewOthers, setViewOthers] = useState(VIEW.LIST);

  const [mode, setMode] = useState("login");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [accessCode, setAccessCode] = useState("");

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const [files, setFiles] = useState([]);
  const [selectedFile, setSelectedFile] = useState(null);
  const [uploadBusy, setUploadBusy] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);

  const [viewer, setViewer] = useState(null);
  const [viewerBusy, setViewerBusy] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState(null);

  // Upload control
  const uploadXhrRef = useRef(null);
  const MAX_UPLOAD_BYTES = Number(import.meta?.env?.VITE_MAX_UPLOAD_BYTES || 0) || 1024 * 1024 * 1024; // 1GB default

  const manuallyLoadedTokenRef = useRef(null);

  // image preview (thumb) cache
  const thumbUrlsRef = useRef(new Map());
  const [thumbVersion, setThumbVersion] = useState(0);

  const thumbs = useMemo(() => {
    // thumbVersion is only to force rerender when Map mutates
    void thumbVersion;
    return thumbUrlsRef.current;
  }, [thumbVersion]);

  async function refreshMe(useToken) {
    const data = await apiFetch("/api/me", { token: useToken });
    setMe(data);
    return data;
  }

  function cleanupThumbCache(nextFiles) {
    const keep = new Set(nextFiles.map((f) => f.id));
    for (const [id, url] of thumbUrlsRef.current.entries()) {
      if (!keep.has(id)) {
        URL.revokeObjectURL(url);
        thumbUrlsRef.current.delete(id);
      }
    }
  }

  async function refreshFiles(useToken) {
    const data = await apiFetch("/api/files", { token: useToken });
    const nextFiles = Array.isArray(data) ? data : [];
    setFiles(nextFiles);
    cleanupThumbCache(nextFiles);
  }

  function clearThumbs() {
    for (const url of thumbUrlsRef.current.values()) {
      URL.revokeObjectURL(url);
    }
    thumbUrlsRef.current.clear();
    setThumbVersion((v) => v + 1);
  }

  function clearViewer() {
    setViewer((v) => {
      if (v?.ownUrl && v?.url) {
        URL.revokeObjectURL(v.url);
      }
      return null;
    });
    setViewerBusy(false);
  }

  function clearSession() {
    manuallyLoadedTokenRef.current = null;
    clearViewer();
    clearThumbs();
    setDeleteConfirm(null);
    setToken(null);
    setTokenState(null);
    setMe(null);
    setFiles([]);
    setSelectedFile(null);
  }

  function logout() {
    clearSession();
    setError("");
    setPage(PAGE.FILES);
  }

  useEffect(() => {
    return () => {
      clearViewer();
      clearThumbs();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!token) {
      setMe(null);
      setFiles([]);
      return;
    }

    if (manuallyLoadedTokenRef.current === token) {
      manuallyLoadedTokenRef.current = null;
      return;
    }

    let cancelled = false;
    (async () => {
      try {
        await refreshMe(token);
        await refreshFiles(token);
      } catch (e) {
        if (cancelled) return;
        if (e?.status === 401) {
          clearSession();
          setError("Session expired. Please log in again.");
          return;
        }
        setError(e.message || "Failed to load data");
      }
    })();

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  async function onAuthSubmit(e) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      const cleanUsername = username.trim();
      const body =
        mode === "register"
          ? { username: cleanUsername, password, accessCode }
          : { username: cleanUsername, password };

      const res = await apiFetch(`/api/auth/${mode}`, { method: "POST", body });
      const newToken = res?.token;
      if (!newToken) {
        throw new Error("Server did not return a token");
      }

      manuallyLoadedTokenRef.current = newToken;
      setToken(newToken);
      setTokenState(newToken);
      setPassword("");
      setAccessCode("");

      try {
        await refreshMe(newToken);
        await refreshFiles(newToken);
        setPage(PAGE.FILES);
      } catch (e2) {
        setError(`Signed in, but couldn't load data: ${e2.message || "Unknown error"}`);
      }
    } catch (e2) {
      const fallback = mode === "login" ? "Login failed" : "Registration failed";
      setError(e2.message || fallback);
    } finally {
      setBusy(false);
    }
  }

  async function onUpload(e) {
    e.preventDefault();
    if (!selectedFile || !token) return;

    // Client-side size limit check
    if (selectedFile.size > MAX_UPLOAD_BYTES) {
      setError(`File is too large. Max allowed is ${formatBytes(MAX_UPLOAD_BYTES)}.`);
      return;
    }

    setError("");
    setUploadBusy(true);
    setUploadProgress(0);
    try {
      const fd = new FormData();
      fd.append("file", selectedFile);

      await new Promise((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        uploadXhrRef.current = xhr;
        xhr.open("POST", "/api/files", true);
        xhr.responseType = "json";
        xhr.setRequestHeader("Authorization", `Bearer ${token}`);
        xhr.timeout = 10 * 60 * 1000; // 10 minutes

        xhr.upload.onprogress = (ev) => {
          if (!ev.lengthComputable) return;
          const pct = Math.min(100, Math.round((ev.loaded / ev.total) * 100));
          setUploadProgress(pct);
        };

        xhr.ontimeout = () => reject(new Error("Upload timed out. Please try again."));
        xhr.onerror = () => reject(new Error("Network error during upload"));
        xhr.onabort = () => reject(new Error("Upload cancelled"));
        xhr.onload = () => {
          if (xhr.status >= 200 && xhr.status < 300) resolve();
          else if (xhr.status === 413) {
            reject(new Error("File too large (server limit)."));
          } else {
            const msg = xhr.response?.message || xhr.statusText || "Upload failed";
            reject(new Error(msg));
          }
        };

        xhr.send(fd);
      });

      setSelectedFile(null);
      setUploadProgress(100);
      await refreshFiles(token);
    } catch (e2) {
      setError(e2.message || "Upload failed");
    } finally {
      try { uploadXhrRef.current?.abort(); } catch (_) {}
      uploadXhrRef.current = null;
      setTimeout(() => setUploadBusy(false), 200);
    }
  }

  function onDelete(id) {
    const f = files.find((x) => x.id === id) || (viewer?.file?.id === id ? viewer.file : null);
    setDeleteConfirm({ id, name: f?.name || "this file" });
  }

  function cancelDelete() {
    setDeleteConfirm(null);
  }

  async function confirmDelete() {
    if (!deleteConfirm?.id) return;
    const id = deleteConfirm.id;
    setDeleteConfirm(null);
    await performDelete(id);
  }

  async function performDelete(id) {
    setError("");
    setBusy(true);
    try {
      await apiFetch(`/api/files/${id}`, { method: "DELETE", token });
      await refreshFiles(token);
      if (viewer?.file?.id === id) {
        goBackFromViewer();
      }
    } catch (e2) {
      setError(e2.message || "Delete failed");
    } finally {
      setBusy(false);
    }
  }

  async function onDownload(file) {
    setError("");
    setBusy(true);
    try {
      await downloadWithAuth(`/api/files/${file.id}/download`, token, file.name);
    } catch (e2) {
      setError(e2.message || "Download failed");
    } finally {
      setBusy(false);
    }
  }

  async function ensureThumbFor(file) {
    if (!isImageFile(file)) return;
    if (thumbUrlsRef.current.has(file.id)) return;
    try {
      const { blob } = await apiFetchBlob(`/api/files/${file.id}/content`, { token });
      const url = URL.createObjectURL(blob);
      thumbUrlsRef.current.set(file.id, url);
      setThumbVersion((v) => v + 1);
    } catch {
      // ignore thumb errors
    }
  }

  async function prefetchThumbs(list) {
    const toLoad = list.filter((f) => isImageFile(f) && !thumbUrlsRef.current.has(f.id));
    if (toLoad.length === 0) return;

    const concurrency = 3;
    let i = 0;

    async function worker() {
      while (i < toLoad.length) {
        const f = toLoad[i++];
        await ensureThumbFor(f);
      }
    }

    await Promise.all(Array.from({ length: concurrency }, () => worker()));
  }

  const photos = files.filter(isImageFile);
  const videos = files.filter(isVideoFile);
  const others = files.filter((f) => !isImageFile(f) && !isVideoFile(f));

  const recentPhotos = photos.slice(0, 10);
  const recentVideos = videos.slice(0, 10);
  const recentOthers = others.slice(0, 10);

  // Load image thumbs for visible shelves/pages.
  useEffect(() => {
    if (!token) return;
    if (page === PAGE.PHOTOS) {
      prefetchThumbs(photos.slice(0, 36)).catch(() => {});
    } else if (page === PAGE.FILES) {
      prefetchThumbs(recentPhotos).catch(() => {});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, token, files]);

  function navigate(nextPage) {
    if (nextPage === PAGE.VIEWER) return;
    clearViewer();
    setPage(nextPage);
  }

  async function openViewer(file) {
    clearViewer();
    lastPageRef.current = page;
    setPage(PAGE.VIEWER);
    setViewerBusy(true);

    const kind = isVideoFile(file) ? "video" : isImageFile(file) ? "image" : "other";

    try {
      if (kind === "image" && thumbUrlsRef.current.has(file.id)) {
        setViewer({ file, kind, url: thumbUrlsRef.current.get(file.id), ownUrl: false });
        return;
      }

      if (kind === "other") {
        setViewer({ file, kind, url: null, ownUrl: false });
        return;
      }

      const { blob, contentType } = await apiFetchBlob(`/api/files/${file.id}/content`, { token });
      const url = URL.createObjectURL(blob);
      setViewer({ file, kind, url, ownUrl: true, contentType });
    } catch (e) {
      setError(e.message || "Failed to open content");
      setPage(lastPageRef.current || PAGE.FILES);
    } finally {
      setViewerBusy(false);
    }
  }

  function goBackFromViewer() {
    clearViewer();
    setPage(lastPageRef.current || PAGE.FILES);
  }

  const mainClass =
    page === PAGE.PHOTOS || page === PAGE.VIDEOS || page === PAGE.OTHERS || page === PAGE.ROOMS || page === PAGE.ROOM || page === PAGE.VIEWER
      ? token
        ? "main mainFull"
        : "main authMain"
      : token
        ? "main"
        : "main authMain";

  return (
    <div className="page">
      <header className="header">
        <div className="brand" onClick={() => navigate(PAGE.FILES)} role="button" tabIndex={0}>
          Project Cloud
        </div>

        <div className="headerCenter">
          {token ? (
            <nav className="nav">
              <button
                className={page === PAGE.FILES ? "navBtn active" : "navBtn"}
                type="button"
                onClick={() => navigate(PAGE.FILES)}
                disabled={busy || viewerBusy}
              >
                Home
              </button>
              <button
                className={page === PAGE.PHOTOS ? "navBtn active" : "navBtn"}
                type="button"
                onClick={() => navigate(PAGE.PHOTOS)}
                disabled={busy || viewerBusy}
              >
                Photos
              </button>
              <button
                className={page === PAGE.VIDEOS ? "navBtn active" : "navBtn"}
                type="button"
                onClick={() => navigate(PAGE.VIDEOS)}
                disabled={busy || viewerBusy}
              >
                Videos
              </button>
              <button
                className={page === PAGE.OTHERS ? "navBtn active" : "navBtn"}
                type="button"
                onClick={() => navigate(PAGE.OTHERS)}
                disabled={busy || viewerBusy}
              >
                Other
              </button>
              <button
                className={page === PAGE.ROOMS || page === PAGE.ROOM ? "navBtn active" : "navBtn"}
                type="button"
                onClick={() => navigate(PAGE.ROOMS)}
                disabled={busy || viewerBusy}
              >
                Rooms
              </button>
            </nav>
          ) : null}
        </div>

        <div className="headerRight">
          {token && me?.username ? (
            <div className="userBadge" title={me.username}>
              <span className="userName">{me.username}</span>
            </div>
          ) : null}
          {token ? (
            <button className="btn" onClick={logout} disabled={busy || viewerBusy}>
              Logout
            </button>
          ) : null}
        </div>
      </header>

      <main className={mainClass}>
        {error ? <div className="error">{error}</div> : null}

        {!token ? (
          <div className="authWrap">
            <Card
              className="authCard"
              title={mode === "login" ? "Login" : "Register (needs access code)"}
            >
              <div className="authHint">
                {mode === "register"
                  ? "Registration is protected by an access code set on the backend."
                  : "Log in to your private storage space."}
              </div>

              <div className="tabs">
                <button
                  className={mode === "login" ? "tab active" : "tab"}
                  onClick={() => setMode("login")}
                  type="button"
                  disabled={busy}
                >
                  Login
                </button>
                <button
                  className={mode === "register" ? "tab active" : "tab"}
                  onClick={() => setMode("register")}
                  type="button"
                  disabled={busy}
                >
                  Register
                </button>
              </div>

              <form className="form" onSubmit={onAuthSubmit}>
                <label>
                  Username
                  <input
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    required
                    disabled={busy}
                    autoComplete="username"
                    spellCheck={false}
                  />
                </label>
                <label>
                  Password
                  <input
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    type="password"
                    required
                    disabled={busy}
                    autoComplete={mode === "login" ? "current-password" : "new-password"}
                  />
                </label>
                {mode === "register" ? (
                  <label>
                    Access code
                    <input
                      value={accessCode}
                      onChange={(e) => setAccessCode(e.target.value)}
                      required
                      disabled={busy}
                      autoComplete="one-time-code"
                    />
                  </label>
                ) : null}
                <button className="btn primary" type="submit" disabled={busy}>
                  {busy ? "Please wait..." : mode === "login" ? "Login" : "Create account"}
                </button>
              </form>
            </Card>
          </div>
        ) : page === PAGE.ROOMS ? (
          <RoomsLobby
            token={token}
            onEnterRoom={(code) => {
              setActiveRoom(code);
              setPage(PAGE.ROOM);
            }}
          />
        ) : page === PAGE.ROOM ? (
          <RoomCall
            token={token}
            me={me}
            roomCode={activeRoom}
            onLeave={() => {
              setActiveRoom("");
              setPage(PAGE.ROOMS);
            }}
          />
        ) : page === PAGE.VIEWER ? (
          <Card
            className="viewerCard"
            title={viewer?.file?.name || "Viewer"}
            right={
              <div className="viewerTopActions">
                <button className="btn" type="button" onClick={goBackFromViewer} disabled={viewerBusy}>
                  Back
                </button>
                {viewer?.file ? (
                  <>
                    <button className="btn" type="button" onClick={() => onDownload(viewer.file)} disabled={viewerBusy}>
                      Download
                    </button>
                    <button className="btn danger" type="button" onClick={() => onDelete(viewer.file.id)} disabled={viewerBusy}>
                      Delete
                    </button>
                  </>
                ) : null}
              </div>
            }
          >
            {viewerBusy ? (
              <div className="loadingCenter">
                <div className="spinner lg" />
                <div className="muted">Loading content...</div>
              </div>
            ) : !viewer?.file ? (
              <div className="muted">No file selected.</div>
            ) : viewer.kind === "image" && viewer.url ? (
              <img className="viewerMedia" src={viewer.url} alt={viewer.file.name} />
            ) : viewer.kind === "video" && viewer.url ? (
              <video className="viewerMedia" src={viewer.url} controls autoPlay />
            ) : (
              <div className="muted">
                Preview not available for this file type. Use Download.
              </div>
            )}
          </Card>
        ) : page === PAGE.FILES ? (
          <>
            <Card title="Upload" right={<div className="pill">Private</div>}>
              <form className="upload" onSubmit={onUpload}>
                <input
                  type="file"
                  onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
                  disabled={busy || uploadBusy}
                />
                <button className="btn primary" type="submit" disabled={busy || uploadBusy || !selectedFile}>
                  Upload
                </button>
                {uploadBusy ? <div className="spinner sm" title="Uploading..." /> : null}
                <button className="btn" type="button" onClick={() => refreshFiles(token)} disabled={busy || uploadBusy}>
                  Refresh
                </button>
                <div className="muted tiny">Max file size: {formatBytes(MAX_UPLOAD_BYTES)}</div>
                {uploadBusy ? (
                  <div className="progressWrap" aria-live="polite">
                    <div className="progressBar">
                      <div className="progressInner" style={{ width: `${uploadProgress}%` }} />
                    </div>
                    <div className="progressLabel">{uploadProgress}%</div>
                    <button
                      type="button"
                      className="btn danger"
                      onClick={() => {
                        try { uploadXhrRef.current?.abort(); } catch (_) {}
                      }}
                    >
                      Cancel
                    </button>
                  </div>
                ) : null}
              </form>
            </Card>

            <Card title={`Photos (${photos.length})`} right={<button className="btn" type="button" onClick={() => navigate(PAGE.PHOTOS)}>Open</button>}>
              {photos.length === 0 ? (
                <div className="muted">No photos yet.</div>
              ) : (
                <Shelf
                  items={recentPhotos}
                  kind="photo"
                  thumbs={thumbs}
                  onOpen={openViewer}
                  onDownload={onDownload}
                  onDelete={onDelete}
                  busy={busy || viewerBusy}
                />
              )}
            </Card>

            <Card title={`Videos (${videos.length})`} right={<button className="btn" type="button" onClick={() => navigate(PAGE.VIDEOS)}>Open</button>}>
              {videos.length === 0 ? (
                <div className="muted">No videos yet.</div>
              ) : (
                <Shelf
                  items={recentVideos}
                  kind="video"
                  thumbs={thumbs}
                  onOpen={openViewer}
                  onDownload={onDownload}
                  onDelete={onDelete}
                  busy={busy || viewerBusy}
                />
              )}
            </Card>

            <Card title={`Other files (${others.length})`} right={<button className="btn" type="button" onClick={() => navigate(PAGE.OTHERS)}>Open</button>}>
              {others.length === 0 ? (
                <div className="muted">No other files yet.</div>
              ) : (
                <Shelf
                  items={recentOthers}
                  kind="other"
                  thumbs={thumbs}
                  onOpen={openViewer}
                  onDownload={onDownload}
                  onDelete={onDelete}
                  busy={busy || viewerBusy}
                />
              )}
            </Card>
          </>
        ) : page === PAGE.PHOTOS ? (
          <MediaPage
            title={`Photos (${photos.length})`}
            items={photos}
            kind="photo"
            view={viewPhotos}
            setView={setViewPhotos}
            thumbs={thumbs}
            onEnsureThumbs={(list) => prefetchThumbs(list)}
            onOpen={openViewer}
            onDownload={onDownload}
            onDelete={onDelete}
            busy={busy || viewerBusy}
          />
        ) : page === PAGE.VIDEOS ? (
          <MediaPage
            title={`Videos (${videos.length})`}
            items={videos}
            kind="video"
            view={viewVideos}
            setView={setViewVideos}
            thumbs={thumbs}
            onEnsureThumbs={null}
            onOpen={openViewer}
            onDownload={onDownload}
            onDelete={onDelete}
            busy={busy || viewerBusy}
          />
        ) : (
          <MediaPage
            title={`Other files (${others.length})`}
            items={others}
            kind="other"
            view={viewOthers}
            setView={setViewOthers}
            thumbs={thumbs}
            onEnsureThumbs={null}
            onOpen={openViewer}
            onDownload={onDownload}
            onDelete={onDelete}
            busy={busy || viewerBusy}
          />
        )}
      </main>

      <footer className="footer">
        <span className="muted">
          Backend: <code>/api</code> (JWT). Registration is gated by backend access code.
        </span>      </footer>

      {deleteConfirm ? (
        <div
          className="dialogBackdrop"
          role="dialog"
          aria-modal="true"
          onClick={() => (busy || viewerBusy ? null : cancelDelete())}
        >
          <div className="dialog" onClick={(e) => e.stopPropagation()}>
            <div className="dialogTitle">Delete file?</div>
            <div className="dialogBody">
              This will permanently delete <span className="dialogName">{deleteConfirm.name}</span>.
            </div>
            <div className="dialogActions">
              <button className="btn" type="button" onClick={cancelDelete} disabled={busy || viewerBusy}>
                Cancel
              </button>
              <button className="btn danger" type="button" onClick={confirmDelete} disabled={busy || viewerBusy}>
                Delete
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function MediaPage({
  title,
  items,
  kind,
  view,
  setView,
  thumbs,
  onEnsureThumbs,
  onOpen,
  onDownload,
  onDelete,
  busy
}) {
  const [limit, setLimit] = useState(48);

  useEffect(() => {
    setLimit(48);
  }, [kind]);

  const visible = items.slice(0, limit);

  useEffect(() => {
    if (view !== VIEW.TILES) return;
    if (kind !== "photo") return;
    if (!onEnsureThumbs) return;
    onEnsureThumbs(visible).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view, kind, limit, items.length]);

  return (
    <>
      <Card
        title={title}
        right={
          <div className="pageActions">
            <Segment
              value={view}
              onChange={setView}
              options={[
                { value: VIEW.TILES, label: "Tiles" },
                { value: VIEW.LIST, label: "List" }
              ]}
            />
          </div>
        }
      >
        {items.length === 0 ? (
          <div className="muted">Nothing here yet.</div>
        ) : view === VIEW.TILES ? (
          <>
            <div className="grid">
              {visible.map((f) => (
                <div
                  key={f.id}
                  className="tile"
                  role="button"
                  tabIndex={0}
                  onClick={() => onOpen(f)}
                  onKeyDown={(e) => (e.key === "Enter" ? onOpen(f) : null)}
                  title={f.name}
                >
                  <div
                    className={
                      kind === "photo" ? "tileThumb" : kind === "video" ? "tileThumb video" : "tileThumb other"
                    }
                    style={
                      kind === "photo" && thumbs.get(f.id)
                        ? { backgroundImage: `url(${thumbs.get(f.id)})` }
                        : undefined
                    }
                  >
                    {kind === "video" ? <div className="playOverlay">Play</div> : null}
                    {kind === "other" ? <div className="fileOverlay">File</div> : null}
                  </div>
                  <div className="tileMeta">
                    <div className="tileName">{f.name}</div>
                    <div className="tileSub">
                      <span className="pill">{kind}</span>
                      <span className="muted">{formatBytes(f.sizeBytes)}</span>
                    </div>
                  </div>
                  <div className="tileActions" onClick={(e) => e.stopPropagation()}>
                    <button className="btn" type="button" onClick={() => onOpen(f)} disabled={busy}>
                      {kind === "photo" ? "View" : kind === "video" ? "Play" : "Open"}
                    </button>
                    <button className="btn" type="button" onClick={() => onDownload(f)} disabled={busy}>
                      Download
                    </button>
                    <button className="btn danger" type="button" onClick={() => onDelete(f.id)} disabled={busy}>
                      Delete
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {items.length > limit ? (
              <div className="loadMore">
                <button className="btn" type="button" onClick={() => setLimit((n) => n + 48)} disabled={busy}>
                  Load more
                </button>
              </div>
            ) : null}
          </>
        ) : (
          <div className="fileList">
            {items.map((f) => (
              <div className="fileItem" key={f.id}>
                <div className="fileMeta">
                  <div className="fileName" title={f.name}>
                    {f.name}
                  </div>
                  <div className="fileSub">
                    <span className="pill">{kind}</span>
                    <span className="muted">{formatBytes(f.sizeBytes)}</span>
                  </div>
                </div>
                <div className="fileActions">
                  <button className="btn" type="button" onClick={() => onOpen(f)} disabled={busy}>
                    {kind === "photo" ? "View" : kind === "video" ? "Play" : "Open"}
                  </button>
                  <button className="btn" type="button" onClick={() => onDownload(f)} disabled={busy}>
                    Download
                  </button>
                  <button className="btn danger" type="button" onClick={() => onDelete(f.id)} disabled={busy}>
                    Delete
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      <div className="muted tiny">
        Tips: Tiles view is mobile friendly. Photos thumbnails are loaded for visible items.
      </div>
    </>
  );
}

function formatBytes(bytes) {
  if (bytes === 0) return "0 B";
  const k = 1024;
  const sizes = ["B", "KB", "MB", "GB", "TB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  const val = bytes / Math.pow(k, i);
  return `${val.toFixed(val >= 10 || i === 0 ? 0 : 1)} ${sizes[i]}`;
}