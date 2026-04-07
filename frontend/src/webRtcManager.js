import { socket } from './socket';

class WebRTCManager {
  constructor() {
    this.peers = {}; // { [userId]: RTCPeerConnection }
    this.localStream = null;
    this.onRemoteStream = null; // Callback (userId, stream) => void
    this.onRemoteStreamRemove = null; // Callback (userId) => void
    
    socket.on("webrtc_signal", async ({ from, type, payload }) => {
      let pc = this.peers[from];
      
      if (!pc && type === 'offer') {
          // If receiving an offer and we don't have a peer connection yet
          pc = this.createPeerConnection(from);
      }

      if (!pc) return;

      try {
        if (type === 'offer') {
          await pc.setRemoteDescription(new RTCSessionDescription(payload));
          if (this.localStream) {
            this.localStream.getTracks().forEach(track => pc.addTrack(track, this.localStream));
          }
          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          socket.emit('webrtc_signal', { to: from, type: 'answer', payload: answer });
        } else if (type === 'answer') {
          await pc.setRemoteDescription(new RTCSessionDescription(payload));
        } else if (type === 'ice-candidate') {
          await pc.addIceCandidate(new RTCIceCandidate(payload));
        }
      } catch (err) {
        console.error("WebRTC Error:", err);
      }
    });
  }

  setLocalStream(stream) {
    this.localStream = stream;
     // Update existing peers with new tracks if needed
    Object.values(this.peers).forEach(pc => {
        const senders = pc.getSenders();
        stream.getTracks().forEach(track => {
            const sender = senders.find(s => s.track && s.track.kind === track.kind);
            if(sender) {
               sender.replaceTrack(track);
            } else {
               pc.addTrack(track, stream);
            }
        });
    });
  }

  createPeerConnection(targetUserId) {
    if (this.peers[targetUserId]) return this.peers[targetUserId];

    const pc = new RTCPeerConnection({
        iceServers: [{ urls: 'stun:stun.l.google.com:19302' }]
    });

    this.peers[targetUserId] = pc;

    // Send ICE candidates to peer
    pc.onicecandidate = (event) => {
      if (event.candidate) {
        socket.emit('webrtc_signal', {
          to: targetUserId,
          type: 'ice-candidate',
          payload: event.candidate
        });
      }
    };

    // Receive remote stream
    pc.ontrack = (event) => {
      if (this.onRemoteStream && event.streams[0]) {
        this.onRemoteStream(targetUserId, event.streams[0]);
      }
    };

    // Connection state changes
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'disconnected' || pc.connectionState === 'failed' || pc.connectionState === 'closed') {
        if (this.onRemoteStreamRemove) this.onRemoteStreamRemove(targetUserId);
        delete this.peers[targetUserId];
      }
    };

    return pc;
  }

  async initiateCall(targetUserId) {
    if (this.peers[targetUserId]) return;

    const pc = this.createPeerConnection(targetUserId);

    // Add local stream tracks immediately before creating offer
    if (this.localStream) {
      this.localStream.getTracks().forEach(track => pc.addTrack(track, this.localStream));
    }

    try {
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      socket.emit('webrtc_signal', { to: targetUserId, type: 'offer', payload: offer });
    } catch (err) {
      console.error("Initiate call error:", err);
    }
  }

  closeCall(targetUserId) {
    if (this.peers[targetUserId]) {
        this.peers[targetUserId].close();
        delete this.peers[targetUserId];
        if (this.onRemoteStreamRemove) this.onRemoteStreamRemove(targetUserId);
    }
  }
}

export const webRtcManager = new WebRTCManager();
