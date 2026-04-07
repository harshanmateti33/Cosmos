import React, { useEffect, useState, useRef } from "react";
import { socket } from "./socket";
import Canvas from "./components/Canvas";
import Chat from "./components/Chat";
import { webRtcManager } from "./webRtcManager";
import { 
  Users, Radio, Video, Mic, MicOff, VideoOff, Search, Calendar, DoorClosed, 
  MonitorUp, UserPlus, CirclePlay, Hand, Smile, Zap, MessageSquare, LayoutGrid, LogOut, ChevronDown, Rocket
} from "lucide-react";

function App() {
  const [isJoined, setIsJoined] = useState(false);
  const [usernameInput, setUsernameInput] = useState("");

  const [users, setUsers] = useState({});
  const [connections, setConnections] = useState({});

  // WebRTC State
  const [localStream, setLocalStream] = useState(null);
  const [remoteStreams, setRemoteStreams] = useState({});
  const [isCamOn, setIsCamOn] = useState(false);
  const [isMicOn, setIsMicOn] = useState(false);

  useEffect(() => {
    socket.on("updateUsers", (data) => {
      setUsers(data);
    });

    socket.on("connections", (data) => {
      setConnections(data);
    });

    // WebRTC connection tracking
    webRtcManager.onRemoteStream = (userId, stream) => {
       setRemoteStreams(prev => ({ ...prev, [userId]: stream }));
    };
    webRtcManager.onRemoteStreamRemove = (userId) => {
       setRemoteStreams(prev => {
         const updated = { ...prev };
         delete updated[userId];
         return updated;
       });
    };
    
    return () => {
      socket.off("updateUsers");
      socket.off("connections");
    }
  }, []);

  const myConnections = connections[socket.id] || [];
  const activeCount = Object.keys(users).length;
  const meUser = users[socket.id];

  // Auto-Dial Proximity Peers
  useEffect(() => {
     myConnections.forEach(targetId => {
        if(!remoteStreams[targetId]) {
           webRtcManager.initiateCall(targetId);
        }
     });

     Object.keys(webRtcManager.peers).forEach(existingId => {
        if(!myConnections.includes(existingId)) {
           webRtcManager.closeCall(existingId);
        }
     });
  }, [myConnections, remoteStreams]);

  const requestInitialMedia = async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
        
        // Start muted / silent initially
        stream.getAudioTracks().forEach(t => t.enabled = false);
        stream.getVideoTracks().forEach(t => t.enabled = false);
        
        setLocalStream(stream);
        webRtcManager.setLocalStream(stream);
        return true;
      } catch (e) {
        console.warn("Could not get media devices initially. Will proceed without them.", e);
        return true; // Still allow joining even if permission denied
      }
  }

  const handleJoin = async () => {
      if(!usernameInput.trim()) return;
      
      await requestInitialMedia();
      socket.emit("joinSpace", { username: usernameInput });
      setIsJoined(true);
  };

  // Handle Media Buttons later
  const toggleMedia = async (type) => {
    try {
        let stream = localStream;
        if (!stream) {
            stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
            stream.getAudioTracks().forEach(t => t.enabled = false);
            stream.getVideoTracks().forEach(t => t.enabled = false);
            setLocalStream(stream);
            webRtcManager.setLocalStream(stream);
        }
        
        if (type === 'video') {
            const track = stream.getVideoTracks()[0];
            if(track) {
                track.enabled = !track.enabled;
                setIsCamOn(track.enabled);
            }
        } 
        else if (type === 'audio') {
            const track = stream.getAudioTracks()[0];
            if(track) {
                track.enabled = !track.enabled;
                setIsMicOn(track.enabled);
            }
        }
    } catch (e) {
        alert("Camera/Mic permission denied.");
    }
  };

  // ---- LOBBY RENDER ----
  if (!isJoined) {
     return (
        <div className="min-h-screen w-screen bg-[#1A1A1A] flex items-center justify-center p-4 selection:bg-indigo-500/30 font-sans">
             <div className="bg-white max-w-md w-full rounded-3xl overflow-hidden shadow-[0_20px_50px_rgba(0,0,0,0.5)]">
                 <div className="p-8 text-center bg-gray-50 border-b border-gray-100">
                     <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-indigo-600 to-purple-600 mx-auto flex items-center justify-center shadow-lg mb-4">
                         <div className="w-4 h-4 bg-white rounded-full"></div>
                     </div>
                     <h2 className="text-2xl font-bold text-gray-900 mb-1">Join the Workspace</h2>
                     <p className="text-gray-500 text-sm">You are about to enter a spatial environment.</p>
                 </div>
                 
                 <div className="p-8 space-y-6">
                     <div className="space-y-1.5">
                         <label className="text-xs font-bold text-gray-400 uppercase tracking-wider">Your Name</label>
                         <input 
                            autoFocus
                            type="text" 
                            className="w-full text-lg bg-gray-100/80 border-2 border-transparent focus:border-indigo-500 focus:bg-white rounded-xl px-4 py-3 outline-none transition-all font-medium text-gray-900 placeholder:text-gray-400 focus:shadow-[0_0_15px_rgba(99,102,241,0.2)]"
                            placeholder="e.g. Satoshi"
                            value={usernameInput}
                            onChange={(e) => setUsernameInput(e.target.value)}
                            onKeyDown={(e) => e.key === "Enter" && handleJoin()}
                         />
                     </div>

                     <div className="bg-amber-50 border border-amber-200 text-amber-800 rounded-xl p-4 text-sm flex gap-3">
                         <Video size={20} className="shrink-0 text-amber-600" />
                         <p className="leading-tight">The browser will ask for Camera and Mic permissions when you join. You will join <b>muted</b> by default.</p>
                     </div>

                     <button 
                        onClick={handleJoin}
                        className={`w-full py-4 rounded-xl text-white font-bold text-lg shadow-lg transition-all ${
                            usernameInput.trim().length > 0 
                            ? 'bg-indigo-600 hover:bg-indigo-500 hover:-translate-y-0.5 active:translate-y-0 hover:shadow-indigo-500/25' 
                            : 'bg-gray-300 cursor-not-allowed shadow-none'
                        }`}
                     >
                         Join Workspace
                     </button>
                 </div>
             </div>
        </div>
     );
  }

  // ---- APP RENDER ----
  return (
    <div className="flex h-screen w-screen overflow-hidden bg-[#1A1A1A] text-white font-sans text-sm selection:bg-indigo-500/30">
      {/* LEFT SIDEBAR - Gather Style */}
      <div className="w-64 bg-white text-gray-800 flex flex-col z-20 shrink-0 border-r border-gray-200 shadow-[2px_0_15px_rgba(0,0,0,0.1)] relative">
        <div className="p-4 border-b border-gray-100 flex items-center justify-between cursor-pointer hover:bg-gray-50 transition-colors">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-indigo-600 to-purple-600 flex items-center justify-center shadow-md">
              <div className="w-2.5 h-2.5 bg-white rounded-full"></div>
            </div>
            <h1 className="font-bold text-[15px] tracking-tight text-gray-900">Upskill Mafia MERN</h1>
          </div>
          <ChevronDown size={14} className="text-gray-400" />
        </div>

        <div className="p-4 py-3">
            <div className="relative">
                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                <input type="text" placeholder="Search" className="w-full bg-gray-100/80 border border-gray-200 rounded-xl pl-9 pr-3 py-1.5 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-400 text-[13px] transition-all placeholder:text-gray-400 font-medium" />
            </div>
        </div>

        <div className="flex-1 overflow-y-auto px-4 space-y-6 custom-scrollbar pb-24">
            <div className="space-y-0.5">
                <div className="flex items-center gap-3 px-2 py-1.5 text-gray-600 hover:bg-gray-100 hover:text-gray-900 rounded-lg cursor-pointer transition-colors font-medium">
                    <Radio size={16} /> <span>Activities</span>
                </div>
                <div className="flex items-center gap-3 px-2 py-1.5 text-gray-600 hover:bg-gray-100 hover:text-gray-900 rounded-lg cursor-pointer transition-colors font-medium">
                    <MessageSquare size={16} /> <span>Recent Conversations</span>
                </div>
                <div className="flex items-center gap-3 px-2 py-1.5 text-gray-600 hover:bg-gray-100 hover:text-gray-900 rounded-lg cursor-pointer transition-colors font-medium">
                    <Calendar size={16} /> <span>Today's Calendar</span>
                </div>
            </div>

            <div>
                <div className="flex items-center justify-between text-[11px] font-bold text-gray-400 mb-1.5 px-1 tracking-wider uppercase">
                    Rooms
                </div>
                <div className="space-y-0.5">
                    {["DSA", "Python", "UI/UX", "Ethical Hacking", "Data Analytics", "Dev Club"].map(room => (
                        <div key={room} className="flex items-center justify-between px-2 py-1.5 text-gray-600 hover:bg-gray-100 rounded-lg cursor-pointer text-[13px] font-medium transition-colors">
                            <div className="flex items-center gap-2.5">
                                <div className="w-1.5 h-3.5 bg-indigo-500 rounded-full"></div>
                                <span>{room}</span>
                            </div>
                        </div>
                    ))}
                </div>
            </div>

            <div>
                <div className="flex items-center justify-between text-[11px] font-bold text-gray-400 mb-1.5 px-1 tracking-wider uppercase">
                    Team
                    <span className="font-semibold text-gray-500 px-1.5 py-0.5 bg-gray-100 rounded-full text-[9px]">{activeCount} / 50</span>
                </div>
                <div className="space-y-0.5">
                {Object.values(users).map((u) => {
                    const isMe = u.userId === socket.id;
                    const isConnected = myConnections.includes(u.userId);
                    return (
                        <div key={u.userId} className={`flex items-center justify-between px-2 py-2 rounded-lg transition-all border ${isConnected && !isMe ? 'bg-indigo-50/50 border-indigo-100' : 'hover:bg-gray-50 border-transparent'}`}>
                            <div className="flex items-center gap-3 min-w-0">
                                <div className="relative shrink-0">
                                    <div className="w-8 h-8 rounded-full shadow-sm" style={{ backgroundColor: u.color }}></div>
                                    <div className={`absolute -bottom-0.5 -right-0.5 w-3 h-3 border-2 border-white rounded-full shadow-sm ${isConnected && !isMe ? 'bg-indigo-500 animate-pulse' : 'bg-green-500'}`}></div>
                                </div>
                                <div className="flex flex-col min-w-0">
                                    <p className="text-[13px] font-semibold text-gray-800 leading-tight truncate">
                                        {u.username} {isMe && <span className="text-gray-400 font-medium">(me)</span>}
                                    </p>
                                    <p className="text-[11px] text-gray-400 font-medium leading-tight mt-0.5 flex items-center gap-1">
                                      {remoteStreams[u.userId] ? <Video size={10} className="text-indigo-400"/> : <MonitorUp size={10} />} 
                                      Spatial
                                    </p>
                                </div>
                            </div>
                        </div>
                    )
                })}
                </div>
            </div>
        </div>
      </div>

      {/* CENTER AREA */}
      <div className="flex-1 relative flex flex-col min-w-0 bg-[#0F1115]">
          <div className="absolute top-0 left-0 right-0 h-16 bg-gradient-to-b from-black/60 to-transparent z-10 p-4 flex justify-between items-start pointer-events-none">
              <div className="bg-[#1C1F26]/90 backdrop-blur border border-[#2D3139]/80 rounded-full px-4 py-1.5 flex items-center gap-3 shadow-xl pointer-events-auto hover:bg-[#23262D] transition-colors cursor-pointer">
                    <div className="w-5 h-5 rounded-md bg-white flex items-center justify-center">
                        <div className="w-2 h-2 rounded-full bg-indigo-600"></div>
                    </div>
                    <span className="font-semibold text-sm text-gray-100">Space</span>
                    <ChevronDown size={14} className="text-gray-400" />
              </div>
          </div>

          {/* Canvas Wrapper */}
          <div className="flex-1 overflow-hidden relative" onContextMenu={(e)=>e.preventDefault()}>
             <Canvas 
                 users={users} 
                 meId={socket.id} 
                 myConnections={myConnections} 
                 localStream={localStream}
                 remoteStreams={remoteStreams}
                 isMicOn={isMicOn}
                 isCamOn={isCamOn}
              />
              
              {/* Controls UI Helper overlay */}
               <div className="absolute top-6 left-1/2 -translate-x-1/2 bg-black/40 backdrop-blur-md border border-white/10 px-6 py-2.5 rounded-full shadow-2xl pointer-events-none">
                  <p className="text-xs font-medium text-gray-300 flex items-center gap-3 tracking-wide">
                    <span>Use <kbd className="font-mono bg-gray-800/80 px-2 leading-loose rounded text-indigo-300 border border-gray-700">W A S D</kbd></span>
                    <span className="text-gray-500">•</span>
                    <span><Rocket size={12} className="inline mr-1 text-red-400"/> double click to Auto Move</span>
                    <span className="text-gray-500">•</span>
                    <span>Scroll to zoom</span>
                  </p>
               </div>
          </div>

          {/* Bottom Dock Control Bar */}
          <div className="h-[72px] bg-[#16181D] border-t border-[#2A2E39] w-full flex items-center justify-between px-6 z-20 shrink-0">
              <div className="flex gap-1.5">
                  <div className="flex flex-col items-center justify-center w-[60px] h-[52px] rounded-xl hover:bg-[#23262D] cursor-pointer group transition-colors">
                      <div className="w-6 h-6 rounded-full mb-1 shadow-inner border border-gray-700/50" style={{ backgroundColor: meUser?.color || '#fff'}}></div>
                      <span className="text-[10px] font-medium text-gray-400 group-hover:text-gray-200">Me</span>
                  </div>
                  <div onClick={() => toggleMedia('audio')} className={`flex flex-col items-center justify-center w-[60px] h-[52px] rounded-xl cursor-pointer group transition-colors ${isMicOn ? 'bg-[#23262D]' : 'hover:bg-[#23262D]'}`}>
                      {isMicOn ? <Mic size={20} className="mb-1 text-white transition-colors" /> : <MicOff size={20} className="mb-1 text-gray-400 group-hover:text-white transition-colors" />}
                      <span className="text-[10px] font-medium text-gray-400 group-hover:text-gray-200">Mic</span>
                  </div>
                  <div onClick={() => toggleMedia('video')} className={`flex flex-col items-center justify-center w-[60px] h-[52px] rounded-xl cursor-pointer group transition-colors ${isCamOn ? 'bg-[#23262D]' : 'hover:bg-[#23262D]'}`}>
                      {isCamOn ? <Video size={20} className="mb-1 text-white transition-colors" /> : <VideoOff size={20} className="mb-1 text-gray-400 group-hover:text-white transition-colors" />}
                      <span className="text-[10px] font-medium text-gray-400 group-hover:text-gray-200">Camera</span>
                  </div>
              </div>

              <div className="flex gap-1.5">
                 <div className="flex flex-col items-center justify-center w-[60px] h-[52px] rounded-xl hover:bg-[#23262D] cursor-pointer group relative transition-colors">
                      <UserPlus size={20} className="mb-1 text-gray-300 group-hover:text-white transition-colors" />
                      <span className="text-[10px] font-medium text-gray-400 group-hover:text-gray-200">Invite</span>
                      <div className="absolute top-1 right-3 w-1.5 h-1.5 rounded-full bg-blue-500 shadow-[0_0_5px_rgba(59,130,246,0.5)]"></div>
                  </div>
                  <div className="flex flex-col items-center justify-center w-[60px] h-[52px] rounded-xl hover:bg-[#23262D] cursor-pointer group text-indigo-400 transition-colors bg-[#23262D]/50 border border-indigo-500/20">
                      <LayoutGrid size={20} className="mb-1" />
                      <span className="text-[10px] font-medium group-hover:text-white">Workspace</span>
                  </div>
              </div>

              <div className="flex gap-1.5 items-center">
                  <div className="flex flex-col items-center justify-center w-[60px] h-[52px] rounded-xl hover:bg-[#23262D] cursor-pointer group relative transition-colors">
                      <MessageSquare size={20} className="mb-1 text-gray-300 group-hover:text-white transition-colors" />
                      <span className="text-[10px] font-medium text-gray-400 group-hover:text-gray-200">Chat</span>
                      {myConnections.length > 0 && (
                          <div className="absolute top-1 right-2 min-w-[16px] h-4 px-1 rounded-full bg-red-500 text-white flex items-center justify-center text-[10px] font-bold shadow-sm">
                             {myConnections.length}
                          </div>
                      )}
                  </div>
                   <div onClick={() => window.location.reload()} className="flex flex-col items-center justify-center w-[60px] h-[52px] ml-4 rounded-xl hover:bg-[#2D1F24] cursor-pointer group text-[#E44D6A] transition-colors border border-transparent hover:border-[#E44D6A]/30">
                      <LogOut size={20} className="mb-1" />
                      <span className="text-[10px] font-medium group-hover:text-[#F46D8A]">Leave</span>
                  </div>
              </div>
          </div>
          
      </div>

       {/* Chat Popout Panel over Map */}
       <div className={`absolute right-6 bottom-24 transition-all duration-500 cubic-bezier(0.4, 0, 0.2, 1) z-30 ${myConnections.length > 0 ? "transform translate-y-0 opacity-100 scale-100" : "transform translate-y-12 opacity-0 scale-95 pointer-events-none"}`}>
           <div className="w-[340px] h-[450px] shadow-[0_15px_40px_rgb(0,0,0,0.6)] rounded-2xl overflow-hidden border border-[#2D3139]/80 backdrop-blur-md">
              {myConnections.length > 0 && <Chat connections={myConnections} users={users} meId={socket.id} />}
           </div>
       </div>

    </div>
  );
}

export default App;