import React, { useEffect, useState, useRef } from "react";
import { socket } from "./socket";
import Canvas from "./components/Canvas";
import Chat from "./components/Chat";
import DirectChat from "./components/DirectChat";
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

  // New UI states
  const [popover, setPopover] = useState(null); // { id, x, y }
  const [activeDirectChat, setActiveDirectChat] = useState(null);
  const [activeDirectCall, setActiveDirectCall] = useState(null);
  const [directMessages, setDirectMessages] = useState({});
  const [showInviteModal, setShowInviteModal] = useState(false);

  useEffect(() => {
    socket.on("updateUsers", (data) => {
      setUsers(data);
    });

    socket.on("connections", (data) => {
      setConnections(data);
    });

    socket.on("receiveDirectMessage", (data) => {
       const partnerId = data.from === socket.id ? data.to : data.from;
       setDirectMessages(prev => ({
           ...prev,
           [partnerId]: [...(prev[partnerId] || []), data]
       }));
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
      socket.off("receiveDirectMessage");
    }
  }, []);

  const myConnections = connections[socket.id] || [];
  const activeCount = Object.keys(users).length;
  const meUser = users[socket.id];

  // Auto-Dial Proximity Peers and Override Calls
  useEffect(() => {
     const peersToCall = [...myConnections];
     if (activeDirectCall && !peersToCall.includes(activeDirectCall)) {
         peersToCall.push(activeDirectCall);
     }

     peersToCall.forEach(targetId => {
        if(!remoteStreams[targetId]) {
           webRtcManager.initiateCall(targetId);
        }
     });

     Object.keys(webRtcManager.peers).forEach(existingId => {
        if(!peersToCall.includes(existingId)) {
           webRtcManager.closeCall(existingId);
        }
     });
  }, [myConnections, remoteStreams, activeDirectCall]);

  const handleUserClick = (e, u) => {
      e.stopPropagation();
      if(u.userId === socket.id) return;
      if(popover?.id === u.userId) {
          setPopover(null);
      } else {
          const rect = e.currentTarget.getBoundingClientRect();
          setPopover({ id: u.userId, y: rect.top });
      }
  };

  useEffect(() => {
      const clickAway = () => setPopover(null);
      window.addEventListener('click', clickAway);
      return () => window.removeEventListener('click', clickAway);
  }, []);

  const requestInitialMedia = async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        
        // Start muted / silent initially
        stream.getAudioTracks().forEach(t => t.enabled = false);
        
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

  const toggleMedia = async (type) => {
    try {
        let stream = localStream;
        if (!stream) {
            stream = new MediaStream();
            setLocalStream(stream);
            webRtcManager.setLocalStream(stream);
        }
        
        if (type === 'video') {
            if (isCamOn) {
                // Turn off camera hardware
                stream.getVideoTracks().forEach(t => {
                   t.stop();
                   stream.removeTrack(t);
                });
                setIsCamOn(false);
            } else {
                // Turn on camera hardware
                const vStream = await navigator.mediaDevices.getUserMedia({ video: true });
                const vTrack = vStream.getVideoTracks()[0];
                stream.addTrack(vTrack);
                webRtcManager.setLocalStream(stream);
                setIsCamOn(true);
            }
        } 
        else if (type === 'audio') {
            if (isMicOn) {
                // Turn off mic hardware
                stream.getAudioTracks().forEach(t => {
                   t.stop();
                   stream.removeTrack(t);
                });
                setIsMicOn(false);
            } else {
                // Turn on mic hardware
                const aStream = await navigator.mediaDevices.getUserMedia({ audio: true });
                const aTrack = aStream.getAudioTracks()[0];
                stream.addTrack(aTrack);
                webRtcManager.setLocalStream(stream);
                setIsMicOn(true);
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
                         <Mic size={20} className="shrink-0 text-amber-600" />
                         <p className="leading-tight">The browser will ask for Mic and Camera permissions. You will join <b>muted and camera off</b> by default.</p>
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
                        <div key={u.userId} onClick={(e) => handleUserClick(e, u)} className={`flex items-center justify-between px-2 py-2 rounded-lg transition-all border cursor-pointer ${isConnected && !isMe ? 'bg-indigo-50/50 border-indigo-100' : 'hover:bg-gray-50 border-transparent'} ${popover?.id === u.userId ? 'bg-gray-100' : ''}`}>
                            <div className="flex items-center gap-3 min-w-0">
                                <div className="relative shrink-0">
                                    <div className="w-8 h-8 rounded-full shadow-sm" style={{ backgroundColor: u.color }}></div>
                                    <div className={`absolute -bottom-0.5 -right-0.5 w-3 h-3 border-2 border-white rounded-full shadow-sm ${isConnected && !isMe ? 'bg-indigo-500 animate-pulse' : 'bg-[#EAB308]'}`}></div>
                                </div>
                                <div className="flex flex-col min-w-0">
                                    <p className="text-[13px] font-semibold text-gray-800 leading-tight truncate">
                                        {u.username} {isMe && <span className="text-gray-400 font-medium">(me)</span>}
                                    </p>
                                    <p className="text-[11px] text-gray-400 font-medium leading-tight mt-0.5 flex items-center gap-1">
                                      {remoteStreams[u.userId] ? <Video size={10} className="text-indigo-400"/> : <MonitorUp size={10} className="text-[#EAB308]"/>} 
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
              <div className="flex gap-4">
                  <div className="bg-[#1C1F26]/90 backdrop-blur border border-[#2D3139]/80 rounded-full px-4 py-1.5 flex items-center gap-3 shadow-xl pointer-events-auto hover:bg-[#23262D] transition-colors cursor-pointer">
                        <div className="w-5 h-5 rounded-md bg-white flex items-center justify-center">
                            <div className="w-2 h-2 rounded-full bg-indigo-600"></div>
                        </div>
                        <span className="font-semibold text-sm text-gray-100">Space</span>
                        <ChevronDown size={14} className="text-gray-400" />
                  </div>
                  <button 
                      onClick={() => socket.emit("forceGlobalMeeting")}
                      className="bg-indigo-600/90 hover:bg-indigo-500 backdrop-blur border border-indigo-500/80 rounded-full px-4 py-1.5 flex items-center gap-2 shadow-xl pointer-events-auto transition-colors cursor-pointer text-white font-semibold text-sm">
                        <Video size={16} />
                        <span>Start Video Call</span>
                  </button>
              </div>
          </div>

          {/* Canvas or Direct Chat Wrapper */}
          {activeDirectChat ? (
             <div className="flex-1 overflow-hidden relative flex" onClick={(e) => e.stopPropagation()}>
               <DirectChat 
                   chatUser={users[activeDirectChat]} 
                   users={users} 
                   meId={socket.id} 
                   messages={directMessages[activeDirectChat] || []}
                   onClose={() => setActiveDirectChat(null)}
                   onCall={() => { setActiveDirectCall(activeDirectChat); }}
               />
             </div>
          ) : (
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
                 <div className="absolute top-6 left-1/2 -translate-x-1/2 bg-black/40 backdrop-blur-md border border-white/10 px-6 py-2.5 rounded-full shadow-2xl pointer-events-none z-20">
                    <p className="text-xs font-medium text-gray-300 flex items-center gap-3 tracking-wide">
                      <span>Use <kbd className="font-mono bg-gray-800/80 px-2 leading-loose rounded text-indigo-300 border border-gray-700">W A S D</kbd></span>
                      <span className="text-gray-500">•</span>
                      <span><Rocket size={12} className="inline mr-1 text-red-400"/> double click to Auto Move</span>
                      <span className="text-gray-500">•</span>
                      <span>Scroll to zoom</span>
                    </p>
                 </div>
            </div>
          )}

          {/* Picture-in-Picture Local Camera Preview (Zoom-like) */}
          {isCamOn && !activeDirectChat && (
              <div className="absolute top-20 right-6 w-60 aspect-video bg-[#1C1F26] rounded-2xl overflow-hidden shadow-[0_15px_40px_rgba(0,0,0,0.5)] border-2 border-indigo-500/50 z-40 animate-in slide-in-from-right fade-in">
                  <video 
                      autoPlay 
                      muted 
                      playsInline
                      className="w-full h-full object-cover transform -scale-x-100" 
                      ref={el => { 
                          if (el && localStream) {
                              if (el.srcObject !== localStream) el.srcObject = localStream;
                          }
                      }} 
                  />
                  <div className="absolute bottom-2 left-2 bg-black/60 px-3 py-1 rounded-lg text-xs text-white font-bold backdrop-blur-sm shadow flex items-center gap-2">
                       <div className="w-2 h-2 rounded-full bg-green-500 animate-pulse"></div>
                       You
                  </div>
              </div>
          )}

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
                 <div onClick={() => setShowInviteModal(true)} className="flex flex-col items-center justify-center w-[60px] h-[52px] rounded-xl hover:bg-[#23262D] cursor-pointer group relative transition-colors">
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
       <div className={`absolute right-6 bottom-24 transition-all duration-500 cubic-bezier(0.4, 0, 0.2, 1) z-30 ${myConnections.length > 0 && !activeDirectChat ? "transform translate-y-0 opacity-100 scale-100" : "transform translate-y-12 opacity-0 scale-95 pointer-events-none"}`}>
           <div className="w-[340px] h-[450px] shadow-[0_15px_40px_rgb(0,0,0,0.6)] rounded-2xl overflow-hidden border border-[#2D3139]/80 backdrop-blur-md">
              {myConnections.length > 0 && <Chat connections={myConnections} users={users} meId={socket.id} />}
           </div>
       </div>

       {/* Floating User Context Popover */}
       {popover && users[popover.id] && (
           <div 
               onClick={e => e.stopPropagation()} 
               className="fixed z-[100] w-[300px] bg-[#22242B] rounded-[24px] shadow-[0_20px_50px_rgba(0,0,0,0.4)] border border-gray-700/60 p-4 text-white" 
               style={{ left: '268px', top: Math.min(popover.y - 10, window.innerHeight - 180) + 'px' }}
           >
               <div className="flex gap-4 items-center mb-4 px-1">
                   <div className="relative">
                       <div className="w-12 h-12 rounded-full shadow-lg" style={{backgroundColor: users[popover.id].color || '#EAB308'}}></div>
                       <div className="absolute -bottom-0.5 -right-0.5 w-4 h-4 bg-[#EAB308] border-2 border-[#22242B] rounded-full"></div>
                   </div>
                   <div className="flex flex-col">
                      <div className="font-bold text-[15px] flex items-center gap-2">{users[popover.id].username} <span className="text-[10px] bg-white/10 px-2.5 py-0.5 rounded-full font-bold uppercase tracking-wider text-gray-300">Guest</span></div>
                      <div className="text-[11px] font-semibold text-gray-400 mt-0.5 uppercase tracking-wide flex items-center gap-1.5"><div className="w-1.5 h-1.5 rounded-full bg-indigo-500"></div> {new Date().toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})} (Local)</div>
                   </div>
               </div>
               <div className="flex items-center gap-2">
                   <button 
                       onClick={() => { setActiveDirectCall(popover.id); setPopover(null); }} 
                       className="flex-1 flex items-center justify-center gap-2 bg-[#2D3139] hover:bg-[#3D424E] transition-colors py-2.5 rounded-xl text-xs font-bold tracking-wide border border-white/5 active:bg-[#2D3139] text-gray-200"
                   >
                       <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="9 10 4 15 9 20"></polyline><path d="M20 4v7a4 4 0 0 1-4 4H4"></path></svg>
                       Talk now
                   </button>
                   <button 
                       onClick={() => { setActiveDirectChat(popover.id); setPopover(null); }} 
                       className="flex-1 flex items-center justify-center gap-2 bg-[#2D3139] hover:bg-[#3D424E] transition-colors py-2.5 rounded-xl text-xs font-bold tracking-wide border border-white/5 active:bg-[#2D3139] text-gray-200"
                   >
                       <MessageSquare size={14} strokeWidth={2.5} />
                       Message
                   </button>
                   <button className="w-10 h-10 shrink-0 flex items-center justify-center bg-[#2D3139] hover:bg-[#3D424E] text-yellow-500 transition-colors rounded-xl border border-white/5">
                       <Hand size={16} />
                   </button>
                   <button className="w-10 h-10 shrink-0 flex items-center justify-center bg-[#2D3139] hover:bg-[#3D424E] text-gray-400 hover:text-white transition-colors rounded-xl border border-white/5">
                       <Bell size={16} />
                   </button>
               </div>
           </div>
       )}

       {/* Invite Modal Layer */}
       {showInviteModal && (
           <div className="absolute inset-0 z-[110] flex items-center justify-center bg-black/60 backdrop-blur-sm pointer-events-auto">
               <div className="bg-[#1C1F26] border border-gray-700 w-full max-w-sm rounded-[24px] p-6 shadow-2xl relative animate-in zoom-in-95 duration-200">
                   <button onClick={() => setShowInviteModal(false)} className="absolute top-4 right-4 text-gray-400 hover:text-white transition-colors">
                        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
                   </button>
                   <h3 className="text-xl font-bold text-white mb-2">Invite to Workspace</h3>
                   <p className="text-[13px] text-gray-400 mb-6 leading-relaxed">Share this link with your team to bring them into the Cosmos workspace right away.</p>
                   
                   <div className="bg-[#0F1115] border border-gray-800 rounded-xl flex items-center p-1.5 mb-6 shadow-inner">
                       <input readOnly value={window.location.href} className="flex-1 bg-transparent border-none outline-none text-xs text-gray-300 px-3 truncate" />
                       <button onClick={() => { navigator.clipboard.writeText(window.location.href); alert("Link Copied!"); }} className="bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold px-4 py-2.5 rounded-lg transition-all shadow-md">
                           Copy
                       </button>
                   </div>

                   <a href={`https://api.whatsapp.com/send?text=${encodeURIComponent("Join my Virtual Cosmos Workspace: " + window.location.href)}`} target="_blank" rel="noreferrer" className="w-full bg-[#25D366] hover:bg-[#20bd59] text-white font-bold py-3.5 rounded-xl flex items-center justify-center gap-2.5 transition-all shadow-lg shadow-[#25D366]/20">
                       <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51a12.8 12.8 0 0 0-.57-.01c-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 0 1-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 0 1-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 0 1 2.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0 0 12.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 0 0 5.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 0 0-3.48-8.413z"/></svg>
                       Share via WhatsApp
                   </a>
               </div>
           </div>
       )}

    </div>
  );
}

export default App;