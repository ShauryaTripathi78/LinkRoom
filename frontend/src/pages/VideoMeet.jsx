import React, { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom';
import io from "socket.io-client";
import { Badge, IconButton, TextField } from '@mui/material';
import { Button } from '@mui/material';
import VideocamIcon from '@mui/icons-material/Videocam';
import VideocamOffIcon from '@mui/icons-material/VideocamOff'
import styles from "../styles/videoComponent.module.css";
import CallEndIcon from '@mui/icons-material/CallEnd'
import MicIcon from '@mui/icons-material/Mic'
import MicOffIcon from '@mui/icons-material/MicOff'
import ScreenShareIcon from '@mui/icons-material/ScreenShare';
import StopScreenShareIcon from '@mui/icons-material/StopScreenShare'
import ChatIcon from '@mui/icons-material/Chat'
import CloseIcon from '@mui/icons-material/Close';
import FullscreenIcon from '@mui/icons-material/Fullscreen';
import FullscreenExitIcon from '@mui/icons-material/FullscreenExit';
import PushPinIcon from '@mui/icons-material/PushPin';
import VolumeUpIcon from '@mui/icons-material/VolumeUp';
import HearingIcon from '@mui/icons-material/Hearing';
import server from '../environment';

const server_url = server;

var connections = {};

const peerConfigConnections = {
    "iceServers": [
        { "urls": "stun:stun.l.google.com:19302" }
    ]
}

const videoConstraints = {
    width: { ideal: 1280 },
    height: { ideal: 720 },
    frameRate: { ideal: 30 }
};

const audioConstraints = {
    echoCancellation: true,
    noiseSuppression: true,
    autoGainControl: true
};

export default function VideoMeetComponent() {

    var socketRef = useRef();
    let socketIdRef = useRef();

    let localVideoref = useRef();

    let [videoAvailable, setVideoAvailable] = useState(true);

    let [audioAvailable, setAudioAvailable] = useState(true);

    let [video, setVideo] = useState(true);

    let [audio, setAudio] = useState(true);

    let [screen, setScreen] = useState(false);

    let [showModal, setModal] = useState(true);

    let [screenAvailable, setScreenAvailable] = useState();

    let [messages, setMessages] = useState([])

    let [message, setMessage] = useState("");

    let [newMessages, setNewMessages] = useState(0);

    let [askForUsername, setAskForUsername] = useState(true);

    let [username, setUsername] = useState("");

    const videoRef = useRef([])

    let [videos, setVideos] = useState([])

    const navigate = useNavigate();

    const [pinnedId, setPinnedId] = useState(null);
    const [screenShareId, setScreenShareId] = useState(null);
    const [micLevel, setMicLevel] = useState(0);
    const [isTestingMic, setIsTestingMic] = useState(false);
    const [audioBlocked, setAudioBlocked] = useState(false);
    const micTestAudioRef = useRef(null);
    const micMeterCleanupRef = useRef(null);
    const remoteStreamsRef = useRef({});
    const pendingCandidatesRef = useRef({});
    const permissionsPromiseRef = useRef(null);
    const remoteAudioElsRef = useRef({});

    const attachLocalVideo = (el) => {
        localVideoref.current = el;
        if (el && window.localStream && el.srcObject !== window.localStream) {
            el.srcObject = window.localStream;
        }
    };

    const attachRemoteVideo = (el, stream) => {
        if (el && stream && el.srcObject !== stream) {
            el.srcObject = stream;
            el.play().catch(() => { });
        }
    };

    const attachRemoteAudio = (socketId, el, stream) => {
        if (!el) {
            delete remoteAudioElsRef.current[socketId];
            return;
        }
        remoteAudioElsRef.current[socketId] = el;
        if (!stream) return;

        const audioTracks = stream.getAudioTracks();
        if (audioTracks.length === 0) return;

        const currentTrackIds = el.srcObject
            ? el.srcObject.getAudioTracks().map((t) => t.id).join(",")
            : "";
        const nextTrackIds = audioTracks.map((t) => t.id).join(",");

        if (currentTrackIds !== nextTrackIds) {
            el.srcObject = new MediaStream(audioTracks);
        }
        el.muted = false;
        el.volume = 1;
        el.play()
            .then(() => setAudioBlocked(false))
            .catch(() => setAudioBlocked(true));
    };

    const unlockRemoteAudio = () => {
        const els = Object.values(remoteAudioElsRef.current);
        Promise.all(
            els.map((el) => {
                if (!el) return Promise.resolve();
                el.muted = false;
                el.volume = 1;
                return el.play();
            })
        )
            .then(() => setAudioBlocked(false))
            .catch(() => setAudioBlocked(true));
    };

    const togglePin = (id) => {
        setPinnedId((prev) => (prev === id ? null : id));
    };

    const stopMicMeter = () => {
        if (micMeterCleanupRef.current) {
            micMeterCleanupRef.current();
            micMeterCleanupRef.current = null;
        }
        setMicLevel(0);
    };

    const startMicMeter = (stream) => {
        stopMicMeter();
        const audioTracks = stream ? stream.getAudioTracks() : [];
        if (!audioTracks.length) return;

        try {
            const AudioCtx = window.AudioContext || window.webkitAudioContext;
            const audioCtx = new AudioCtx();
            const source = audioCtx.createMediaStreamSource(new MediaStream([audioTracks[0]]));
            const analyser = audioCtx.createAnalyser();
            analyser.fftSize = 256;
            source.connect(analyser);

            const dataArray = new Uint8Array(analyser.frequencyBinCount);
            let rafId = null;

            const updateLevel = () => {
                analyser.getByteFrequencyData(dataArray);
                let sum = 0;
                for (let i = 0; i < dataArray.length; i++) {
                    sum += dataArray[i];
                }
                const avg = sum / dataArray.length;
                setMicLevel(Math.min(100, Math.round((avg / 80) * 100)));
                rafId = requestAnimationFrame(updateLevel);
            };
            updateLevel();

            micMeterCleanupRef.current = () => {
                if (rafId) cancelAnimationFrame(rafId);
                source.disconnect();
                audioCtx.close().catch(() => { });
            };
        } catch (e) {
            console.log("Mic meter unavailable:", e);
        }
    };

    const playTestTone = () => {
        try {
            const AudioCtx = window.AudioContext || window.webkitAudioContext;
            const ctx = new AudioCtx();
            const now = ctx.currentTime;

            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = "sine";
            osc.frequency.setValueAtTime(440, now);
            osc.frequency.setValueAtTime(660, now + 0.16);

            gain.gain.setValueAtTime(0.15, now);
            gain.gain.exponentialRampToValueAtTime(0.001, now + 0.38);

            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.start(now);
            osc.stop(now + 0.4);
            osc.onended = () => ctx.close().catch(() => { });
        } catch (e) {
            console.log("Speaker test failed:", e);
        }
    };

    useEffect(() => {
        if (micTestAudioRef.current) {
            if (isTestingMic && window.localStream && window.localStream.getAudioTracks().length > 0) {
                micTestAudioRef.current.srcObject = new MediaStream(window.localStream.getAudioTracks());
                micTestAudioRef.current.play().catch(() => { });
            } else {
                micTestAudioRef.current.srcObject = null;
            }
        }
    }, [isTestingMic]);

    useEffect(() => {
        getPermissions();
        return () => {
            stopMicMeter();
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [])

    const replaceVideoTrackOnPeers = async (newVideoTrack) => {
        for (let id in connections) {
            if (id === socketIdRef.current) continue;
            const pc = connections[id];
            const videoSender = pc.getSenders().find((s) => s.track && s.track.kind === "video");
            if (videoSender) {
                await videoSender.replaceTrack(newVideoTrack);
            } else {
                pc.addTrack(newVideoTrack, window.localStream);
                const description = await pc.createOffer();
                await pc.setLocalDescription(description);
                socketRef.current.emit('signal', id, JSON.stringify({ 'sdp': pc.localDescription }));
            }
        }
    };

    let getDislayMedia = () => {
        if (navigator.mediaDevices.getDisplayMedia) {
            navigator.mediaDevices.getDisplayMedia({
                video: { cursor: "always", frameRate: { ideal: 30 } },
                audio: true
            })
                .then(getDislayMediaSuccess)
                .catch((e) => {
                    console.log(e);
                    setScreen(false);
                })
        }
    }

    const getPermissions = async () => {
        if (permissionsPromiseRef.current) {
            return permissionsPromiseRef.current;
        }

        permissionsPromiseRef.current = (async () => {
            let hasVideo = false;
            let hasAudio = false;
            try {
                const videoPermission = await navigator.mediaDevices.getUserMedia({ video: videoConstraints });
                if (videoPermission) {
                    hasVideo = true;
                    videoPermission.getTracks().forEach(track => track.stop());
                    setVideoAvailable(true);
                } else {
                    setVideoAvailable(false);
                }
            } catch (error) {
                setVideoAvailable(false);
            }

            try {
                const audioPermission = await navigator.mediaDevices.getUserMedia({ audio: audioConstraints });
                if (audioPermission) {
                    hasAudio = true;
                    audioPermission.getTracks().forEach(track => track.stop());
                    setAudioAvailable(true);
                } else {
                    setAudioAvailable(false);
                }
            } catch (error) {
                setAudioAvailable(false);
            }

            if (navigator.mediaDevices.getDisplayMedia) {
                setScreenAvailable(true);
            } else {
                setScreenAvailable(false);
            }

            let acquiredStream = null;
            if (hasVideo || hasAudio) {
                try {
                    acquiredStream = await navigator.mediaDevices.getUserMedia({
                        video: hasVideo ? videoConstraints : false,
                        audio: hasAudio ? audioConstraints : false
                    });
                } catch (error) {
                    console.log("Combined stream failed, trying audio only:", error);
                    if (hasAudio) {
                        try {
                            acquiredStream = await navigator.mediaDevices.getUserMedia({
                                video: false,
                                audio: audioConstraints
                            });
                            setVideoAvailable(false);
                        } catch (audioErr) {
                            console.log("Audio-only fallback failed:", audioErr);
                        }
                    }
                }
            }

            if (acquiredStream) {
                const tracks = [
                    ...(acquiredStream.getVideoTracks().length ? acquiredStream.getVideoTracks() : [black()]),
                    ...(acquiredStream.getAudioTracks().length ? acquiredStream.getAudioTracks() : [silence()])
                ];
                window.localStream = new MediaStream(tracks);
                if (localVideoref.current) {
                    localVideoref.current.srcObject = window.localStream;
                }
                if (acquiredStream.getAudioTracks().length > 0) {
                    startMicMeter(window.localStream);
                }
            } else {
                window.localStream = new MediaStream([black(), silence()]);
            }
        })();

        try {
            await permissionsPromiseRef.current;
        } finally {
            permissionsPromiseRef.current = null;
        }
    };

    let getMedia = async () => {
        if (!window.localStream || window.localStream.getTracks().every((t) => t.readyState === "ended")) {
            await getPermissions();
        }
        if (window.localStream) {
            window.localStream.getVideoTracks().forEach((t) => { t.enabled = videoAvailable; });
            window.localStream.getAudioTracks().forEach((t) => { t.enabled = audioAvailable; });
        }
        setVideo(videoAvailable);
        setAudio(audioAvailable);
        connectToSocketServer();
    }




    const stopScreenShare = async () => {
        setScreen(false);
        if (socketRef.current) {
            socketRef.current.emit('screen-share', false);
        }
        setScreenShareId((prev) => (prev === "local" ? null : prev));
        setPinnedId((prev) => (prev === "local" ? null : prev));

        const existingVideoTracks = window.localStream ? window.localStream.getVideoTracks() : [];
        existingVideoTracks.forEach((track) => track.stop());

        let restoredVideoTrack = black();
        if (videoAvailable) {
            try {
                const camStream = await navigator.mediaDevices.getUserMedia({ video: videoConstraints, audio: false });
                if (camStream.getVideoTracks().length > 0) {
                    restoredVideoTrack = camStream.getVideoTracks()[0];
                    restoredVideoTrack.enabled = Boolean(video);
                }
            } catch (e) {
                console.log("Failed to restore camera:", e);
            }
        }

        const existingAudioTracks = window.localStream ? window.localStream.getAudioTracks() : [silence()];
        window.localStream = new MediaStream([restoredVideoTrack, ...existingAudioTracks]);
        if (localVideoref.current) {
            localVideoref.current.srcObject = window.localStream;
        }
        await replaceVideoTrackOnPeers(restoredVideoTrack);
    };

    let getDislayMediaSuccess = async (stream) => {
        const screenVideoTrack = stream.getVideoTracks()[0];
        if (!screenVideoTrack) return;

        if (window.localStream) {
            window.localStream.getVideoTracks().forEach((track) => track.stop());
        }

        const existingAudioTracks = window.localStream && window.localStream.getAudioTracks().length > 0
            ? window.localStream.getAudioTracks()
            : [silence()];

        window.localStream = new MediaStream([screenVideoTrack, ...existingAudioTracks]);
        if (localVideoref.current) {
            localVideoref.current.srcObject = window.localStream;
        }

        if (socketRef.current) {
            socketRef.current.emit('screen-share', true);
        }
        setScreen(true);
        setScreenShareId("local");
        setPinnedId("local");

        await replaceVideoTrackOnPeers(screenVideoTrack);

        screenVideoTrack.onended = () => {
            stopScreenShare();
        };
    }

    let gotMessageFromServer = (fromId, message) => {
        var signal = JSON.parse(message)

        if (fromId !== socketIdRef.current && connections[fromId]) {
            const pc = connections[fromId];
            if (signal.sdp) {
                pc.setRemoteDescription(new RTCSessionDescription(signal.sdp)).then(async () => {
                    const queued = pendingCandidatesRef.current[fromId] || [];
                    pendingCandidatesRef.current[fromId] = [];
                    for (const candidate of queued) {
                        try {
                            await pc.addIceCandidate(new RTCIceCandidate(candidate));
                        } catch (e) { console.log(e); }
                    }

                    if (signal.sdp.type === 'offer') {
                        pc.createAnswer().then((description) => {
                            pc.setLocalDescription(description).then(() => {
                                socketRef.current.emit('signal', fromId, JSON.stringify({ 'sdp': pc.localDescription }))
                            }).catch(e => console.log(e))
                        }).catch(e => console.log(e))
                    }
                }).catch(e => console.log(e))
            }

            if (signal.ice) {
                if (pc.remoteDescription && pc.remoteDescription.type) {
                    pc.addIceCandidate(new RTCIceCandidate(signal.ice)).catch(e => console.log(e))
                } else {
                    if (!pendingCandidatesRef.current[fromId]) {
                        pendingCandidatesRef.current[fromId] = [];
                    }
                    pendingCandidatesRef.current[fromId].push(signal.ice);
                }
            }
        }
    }




    let connectToSocketServer = () => {
        socketRef.current = io.connect(server_url, { secure: server_url.startsWith("https://") })

        socketRef.current.on('signal', gotMessageFromServer)

        socketRef.current.on('connect', () => {
            socketRef.current.emit('join-call', window.location.href)
            socketIdRef.current = socketRef.current.id

            socketRef.current.on('chat-message', addMessage)

            socketRef.current.on('screen-share', (id, isSharing) => {
                const targetId = id === socketIdRef.current ? "local" : id;
                if (isSharing) {
                    setScreenShareId(targetId);
                    setPinnedId(targetId);
                } else {
                    setScreenShareId((prev) => (prev === targetId ? null : prev));
                    setPinnedId((prev) => (prev === targetId ? null : prev));
                }
            })

            socketRef.current.on('user-left', (id) => {
                if (connections[id]) {
                    connections[id].close();
                    delete connections[id];
                }
                delete remoteStreamsRef.current[id];
                delete pendingCandidatesRef.current[id];
                delete remoteAudioElsRef.current[id];
                setScreenShareId((prev) => (prev === id ? null : prev));
                setPinnedId((prev) => (prev === id ? null : prev));
                setVideos((videos) => {
                    const updatedVideos = videos.filter((video) => video.socketId !== id);
                    videoRef.current = updatedVideos;
                    return updatedVideos;
                })
            })

            socketRef.current.on('user-joined', (id, clients) => {
                clients.forEach((socketListId) => {
                    if (socketListId === socketIdRef.current || connections[socketListId]) {
                        return;
                    }

                    connections[socketListId] = new RTCPeerConnection(peerConfigConnections)
                    // Wait for their ice candidate       
                    connections[socketListId].onicecandidate = function (event) {
                        if (event.candidate != null) {
                            socketRef.current.emit('signal', socketListId, JSON.stringify({ 'ice': event.candidate }))
                        }
                    }

                    // Wait for their video/audio stream
                    connections[socketListId].ontrack = (event) => {
                        let remoteStream = remoteStreamsRef.current[socketListId];
                        if (!remoteStream) {
                            remoteStream = new MediaStream();
                            remoteStreamsRef.current[socketListId] = remoteStream;
                        }
                        if (!remoteStream.getTracks().some((t) => t.id === event.track.id)) {
                            remoteStream.addTrack(event.track);
                        }
                        const trackVersion = remoteStream.getTracks().length;

                        let videoExists = videoRef.current.find(video => video.socketId === socketListId);

                        if (videoExists) {
                            setVideos(videos => {
                                const updatedVideos = videos.map(video =>
                                    video.socketId === socketListId
                                        ? { ...video, stream: remoteStream, trackVersion }
                                        : video
                                );
                                videoRef.current = updatedVideos;
                                return updatedVideos;
                            });
                        } else {
                            let newVideo = {
                                socketId: socketListId,
                                stream: remoteStream,
                                trackVersion,
                                autoplay: true,
                                playsinline: true
                            };

                            setVideos(videos => {
                                const updatedVideos = [...videos, newVideo];
                                videoRef.current = updatedVideos;
                                return updatedVideos;
                            });
                        }
                    };


                    // Add the local video & audio tracks
                    if (!window.localStream) {
                        window.localStream = new MediaStream([black(), silence()]);
                    }
                    window.localStream.getTracks().forEach((track) => {
                        connections[socketListId].addTrack(track, window.localStream);
                    });
                })

                if (id === socketIdRef.current) {
                    for (let id2 in connections) {
                        if (id2 === socketIdRef.current) continue

                        connections[id2].createOffer().then((description) => {
                            connections[id2].setLocalDescription(description)
                                .then(() => {
                                    socketRef.current.emit('signal', id2, JSON.stringify({ 'sdp': connections[id2].localDescription }))
                                })
                                .catch(e => console.log(e))
                        })
                    }
                }
            })
        })
    }

    let silence = () => {
        let ctx = new AudioContext()
        let oscillator = ctx.createOscillator()
        let dst = oscillator.connect(ctx.createMediaStreamDestination())
        oscillator.start()
        ctx.resume()
        return Object.assign(dst.stream.getAudioTracks()[0], { enabled: false })
    }
    let black = ({ width = 640, height = 480 } = {}) => {
        let canvas = Object.assign(document.createElement("canvas"), { width, height })
        canvas.getContext('2d').fillRect(0, 0, width, height)
        let stream = canvas.captureStream()
        return Object.assign(stream.getVideoTracks()[0], { enabled: false })
    }

    let handleVideo = () => {
        const nextVideo = !video;
        setVideo(nextVideo);
        if (window.localStream && screenShareId !== "local") {
            window.localStream.getVideoTracks().forEach((track) => {
                track.enabled = nextVideo;
            });
        }
    }
    let handleAudio = () => {
        const nextAudio = !audio;
        setAudio(nextAudio);
        if (window.localStream) {
            window.localStream.getAudioTracks().forEach((track) => {
                track.enabled = nextAudio;
            });
        }
    }

    let handleScreen = () => {
        if (screen === true) {
            stopScreenShare();
        } else {
            getDislayMedia();
        }
    }

    let handleEndCall = () => {
        stopMicMeter();
        setIsTestingMic(false);
        if (socketRef.current) {
            if (screen) {
                socketRef.current.emit('screen-share', false);
            }
            socketRef.current.disconnect();
        }
        try {
            if (window.localStream) {
                window.localStream.getTracks().forEach((track) => track.stop());
                window.localStream = null;
            }
            if (localVideoref.current && localVideoref.current.srcObject) {
                localVideoref.current.srcObject.getTracks().forEach((track) => track.stop());
            }
        } catch (e) { }

        for (let id in connections) {
            try {
                connections[id].close();
            } catch (e) { }
            delete connections[id];
        }
        remoteStreamsRef.current = {};
        pendingCandidatesRef.current = {};
        remoteAudioElsRef.current = {};

        if (localStorage.getItem("token")) {
            navigate("/home");
        } else {
            navigate("/");
        }
    }

    let openChat = () => {
        setModal(true);
        setNewMessages(0);
    }
    let closeChat = () => {
        setModal(false);
    }
    let handleMessage = (e) => {
        setMessage(e.target.value);
    }

    const addMessage = (data, sender, socketIdSender) => {
        setMessages((prevMessages) => [
            ...prevMessages,
            { sender: sender, data: data }
        ]);
        if (socketIdSender !== socketIdRef.current) {
            setNewMessages((prevNewMessages) => prevNewMessages + 1);
        }
    };



    let sendMessage = () => {
        console.log(socketRef.current);
        socketRef.current.emit('chat-message', message, username)
        setMessage("");

        // this.setState({ message: "", sender: username })
    }

    
    let connect = () => {
        setIsTestingMic(false);
        stopMicMeter();
        setAskForUsername(false);
        getMedia();
    }


    const pinnedRemote = pinnedId && pinnedId !== "local"
        ? videos.find((v) => v.socketId === pinnedId)
        : null;
    const isPinnedActive = pinnedId === "local" || Boolean(pinnedRemote);

    return (
        <div>

            {askForUsername === true ?

                <div className={styles.lobbyContainer}>
                    <div className={styles.lobbyCard}>
                        <h2>Enter into Lobby</h2>
                        <p className={styles.lobbySubtitle}>Check your camera preview and enter your display name to join.</p>

                        <div className={styles.lobbyPreview}>
                            <video ref={attachLocalVideo} autoPlay muted></video>
                        </div>

                        <div className={styles.audioTestBox}>
                            <div className={styles.audioTestRow}>
                                <div className={styles.micMeterWrap}>
                                    <MicIcon fontSize="small" color={audioAvailable ? "primary" : "disabled"} />
                                    <div className={styles.micMeterTrack}>
                                        <div className={styles.micMeterFill} style={{ width: `${micLevel}%` }} />
                                    </div>
                                </div>
                                <div className={styles.audioTestButtons}>
                                    <Button
                                        size="small"
                                        variant="outlined"
                                        startIcon={<VolumeUpIcon />}
                                        onClick={playTestTone}
                                        sx={{ textTransform: 'none', borderRadius: 2 }}
                                    >
                                        Test Speaker
                                    </Button>
                                    <Button
                                        size="small"
                                        variant={isTestingMic ? "contained" : "outlined"}
                                        color={isTestingMic ? "warning" : "primary"}
                                        startIcon={<HearingIcon />}
                                        disabled={!audioAvailable}
                                        onClick={() => setIsTestingMic((prev) => !prev)}
                                        sx={{ textTransform: 'none', borderRadius: 2 }}
                                    >
                                        {isTestingMic ? "Stop Mic Test" : "Hear My Mic"}
                                    </Button>
                                </div>
                            </div>
                            <audio ref={micTestAudioRef} autoPlay playsInline style={{ display: "none" }} />
                        </div>

                        <form
                            className={styles.lobbyForm}
                            onSubmit={(e) => {
                                e.preventDefault();
                                connect();
                            }}
                        >
                            <TextField
                                fullWidth
                                id="outlined-basic"
                                label="Username"
                                value={username}
                                onChange={e => setUsername(e.target.value)}
                                variant="outlined"
                            />
                            <Button
                                type="submit"
                                className={styles.lobbyConnectBtn}
                                variant="contained"
                            >
                                Connect
                            </Button>
                        </form>
                    </div>
                </div> :

                <div className={styles.meetVideoContainer}>

                    <div className={styles.videoStage}>
                        {videos.map((video) => (
                            <audio
                                key={`audio-${video.socketId}-${video.trackVersion || 0}`}
                                ref={(el) => attachRemoteAudio(video.socketId, el, video.stream)}
                                autoPlay
                                playsInline
                                style={{ display: "none" }}
                            />
                        ))}

                        {audioBlocked ? (
                            <button type="button" className={styles.audioBanner} onClick={unlockRemoteAudio}>
                                <VolumeUpIcon fontSize="small" />
                                Click to Enable Call Audio
                            </button>
                        ) : null}

                        {isPinnedActive ? (
                            <div className={styles.pinnedLayout}>
                                <div className={styles.pinnedMain}>
                                    {pinnedId === "local" ? (
                                        <video
                                            ref={attachLocalVideo}
                                            autoPlay
                                            muted
                                            className={`${styles.pinnedVideo} ${screenShareId !== "local" ? styles.mirrored : styles.containVideo}`}
                                        />
                                    ) : (
                                        <video
                                            data-socket={pinnedRemote.socketId}
                                            ref={ref => attachRemoteVideo(ref, pinnedRemote.stream)}
                                            autoPlay
                                            muted
                                            playsInline
                                            className={`${styles.pinnedVideo} ${screenShareId === pinnedRemote.socketId ? styles.containVideo : ""}`}
                                        />
                                    )}

                                    <span className={styles.tileBadge}>
                                        {pinnedId === "local"
                                            ? (screenShareId === "local" ? "You (Screen Share)" : "You (Full View)")
                                            : (screenShareId === pinnedRemote.socketId ? "Screen Share" : "Pinned Participant")}
                                    </span>

                                    <IconButton
                                        size="small"
                                        title="Unpin"
                                        className={styles.tileActionBtn}
                                        onClick={() => setPinnedId(null)}
                                    >
                                        <FullscreenExitIcon fontSize="small" />
                                    </IconButton>
                                </div>

                                <div className={styles.sideStrip}>
                                    {pinnedId !== "local" && (
                                        <div className={styles.sideTile}>
                                            <video
                                                ref={attachLocalVideo}
                                                autoPlay
                                                muted
                                                className={screenShareId !== "local" ? styles.mirrored : ""}
                                            />
                                            <span className={styles.tileBadge}>You</span>
                                            <IconButton
                                                size="small"
                                                title="Pin / Full View"
                                                className={styles.tileActionBtn}
                                                onClick={() => setPinnedId("local")}
                                            >
                                                <PushPinIcon fontSize="small" />
                                            </IconButton>
                                        </div>
                                    )}

                                    {videos
                                        .filter((video) => video.socketId !== pinnedId)
                                        .map((video) => (
                                            <div className={styles.sideTile} key={video.socketId}>
                                                <video
                                                    data-socket={video.socketId}
                                                    ref={ref => attachRemoteVideo(ref, video.stream)}
                                                    autoPlay
                                                    muted
                                                    playsInline
                                                />
                                                <span className={styles.tileBadge}>Participant</span>
                                                <IconButton
                                                    size="small"
                                                    title="Pin / Full View"
                                                    className={styles.tileActionBtn}
                                                    onClick={() => setPinnedId(video.socketId)}
                                                >
                                                    <PushPinIcon fontSize="small" />
                                                </IconButton>
                                            </div>
                                        ))}
                                </div>
                            </div>
                        ) : (
                            <>
                                <div className={styles.conferenceView}>
                                    {videos.length > 0 ? videos.map((video) => (
                                        <div className={styles.videoTile} key={video.socketId}>
                                            <video
                                                data-socket={video.socketId}
                                                ref={ref => attachRemoteVideo(ref, video.stream)}
                                                autoPlay
                                                muted
                                                playsInline
                                            />
                                            <span className={styles.tileBadge}>Participant</span>
                                            <IconButton
                                                size="small"
                                                title="Pin / Full View"
                                                className={styles.tileActionBtn}
                                                onClick={() => togglePin(video.socketId)}
                                            >
                                                <PushPinIcon fontSize="small" />
                                            </IconButton>
                                        </div>
                                    )) : (
                                        <p className={styles.emptyRoomNotice}>Waiting for others to join the room...</p>
                                    )}
                                </div>

                                <div className={styles.localPipWrapper}>
                                    <video
                                        className={`${styles.meetUserVideo} ${screenShareId !== "local" ? styles.mirrored : ""}`}
                                        ref={attachLocalVideo}
                                        autoPlay
                                        muted
                                    />
                                    <span className={styles.tileBadge}>You</span>
                                    <IconButton
                                        size="small"
                                        title="Full View Self"
                                        className={styles.tileActionBtn}
                                        onClick={() => togglePin("local")}
                                    >
                                        <FullscreenIcon fontSize="small" />
                                    </IconButton>
                                </div>
                            </>
                        )}

                        <div className={styles.buttonContainers}>
                            <IconButton className={styles.controlBtn} onClick={handleVideo} title="Toggle Camera">
                                {(video === true) ? <VideocamIcon /> : <VideocamOffIcon />}
                            </IconButton>
                            <IconButton className={styles.endCallBtn} onClick={handleEndCall} title="Leave Call">
                                <CallEndIcon />
                            </IconButton>
                            <IconButton className={styles.controlBtn} onClick={handleAudio} title="Toggle Mic">
                                {audio === true ? <MicIcon /> : <MicOffIcon />}
                            </IconButton>

                            {screenAvailable === true ?
                                <IconButton
                                    className={screen === true ? styles.activeControlBtn : styles.controlBtn}
                                    onClick={handleScreen}
                                    title="Share Screen"
                                >
                                    {screen === true ? <ScreenShareIcon /> : <StopScreenShareIcon />}
                                </IconButton> : <></>}

                            <IconButton
                                className={pinnedId === "local" ? styles.activeControlBtn : styles.controlBtn}
                                onClick={() => togglePin("local")}
                                title={pinnedId === "local" ? "Exit Self Full View" : "Full View Self"}
                            >
                                {pinnedId === "local" ? <FullscreenExitIcon /> : <FullscreenIcon />}
                            </IconButton>

                            <Badge badgeContent={newMessages} max={999} color='warning'>
                                <IconButton className={styles.controlBtn} onClick={() => showModal ? closeChat() : openChat()} title="Toggle Chat">
                                    <ChatIcon />
                                </IconButton>
                            </Badge>
                        </div>
                    </div>

                    {showModal ? <div className={styles.chatRoom}>
                        <div className={styles.chatContainer}>
                            <div className={styles.chatHeader}>
                                <h2>Chat</h2>
                                <IconButton size="small" onClick={closeChat}>
                                    <CloseIcon />
                                </IconButton>
                            </div>

                            <div className={styles.chattingDisplay}>
                                {messages.length !== 0 ? messages.map((item, index) => (
                                    <div className={styles.messageBubble} key={index}>
                                        <p className={styles.messageSender}>{item.sender || "Guest"}</p>
                                        <p className={styles.messageText}>{item.data}</p>
                                    </div>
                                )) : <p className={styles.chatEmpty}>No Messages Yet</p>}
                            </div>

                            <div className={styles.chattingArea}>
                                <TextField
                                    className={styles.chatInput}
                                    size="small"
                                    value={message}
                                    onChange={handleMessage}
                                    onKeyDown={(e) => {
                                        if (e.key === "Enter" && message.trim()) {
                                            sendMessage();
                                        }
                                    }}
                                    id="outlined-basic"
                                    label="Enter your chat"
                                    variant="outlined"
                                />
                                <Button variant='contained' sx={{ textTransform: 'none', fontWeight: 600 }} onClick={sendMessage}>
                                    Send
                                </Button>
                            </div>
                        </div>
                    </div> : <></>}

                </div>

            }

        </div>
    )
}
