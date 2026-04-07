import React, { useState, useRef, useEffect } from "react";
import { socket } from "../socket";
import { X, Send, Smile, Paperclip, Type, Image as ImageIcon, AtSign, Video, AlignLeft, Phone } from "lucide-react";

const DirectChat = ({ chatUser, users, meId, messages, onClose, onCall }) => {
  const [msg, setMsg] = useState("");
  const bottomRef = useRef(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleSend = () => {
    if (!msg.trim() || !chatUser) return;
    socket.emit("sendDirectMessage", { to: chatUser.userId, message: msg });
    setMsg("");
  };

  const getDayLabel = () => {
    const today = new Date();
    return `Today ${today.toLocaleDateString('en-US', {weekday: 'short', month: 'short', day: 'numeric'})}`;
  };

  return (
    <div className="absolute inset-0 bg-white flex flex-col z-40 text-gray-900 shadow-[-10px_0_30px_rgba(0,0,0,0.1)]">
        
       {/* Top Header */}
       <div className="h-[60px] border-b border-gray-100 flex items-center justify-between px-6 bg-white shrink-0 z-10 shadow-[0_4px_20px_rgba(0,0,0,0.02)]">
           <div className="flex items-center gap-3">
               <div className="relative">
                   <div className="w-8 h-8 rounded-full shadow-sm" style={{backgroundColor: chatUser.color || '#ccc'}}></div>
                   <div className="absolute -bottom-0.5 -right-0.5 w-3 h-3 bg-green-500 border-2 border-white rounded-full"></div>
               </div>
               <h2 className="font-bold text-[15px]">{chatUser.username}</h2>
           </div>
           
           <div className="flex items-center gap-4 text-gray-500">
               <div className="flex bg-gray-100 rounded-lg p-1 mr-4 border border-gray-200">
                  <div className="px-4 py-1.5 bg-white shadow-sm rounded-md text-[11px] font-bold text-gray-800 uppercase tracking-wide flex items-center gap-2">
                      <AtSign size={12}/> Space
                  </div>
                  <div className="px-4 py-1.5 rounded-md text-[11px] font-bold text-gray-500 hover:text-indigo-600 cursor-pointer transition-colors uppercase tracking-wide flex items-center gap-2" onClick={onCall}>
                      <Video size={12}/> Call
                  </div>
               </div>
               <button onClick={onClose} className="p-1.5 hover:bg-gray-100 hover:text-red-500 rounded-lg transition-colors">
                   <X size={20} />
               </button>
           </div>
       </div>

       {/* Chat Body */}
       <div className="flex-1 overflow-y-auto p-6 bg-white space-y-6 custom-scrollbar pb-10">
           
           <div className="flex items-center gap-4 my-8 pb-4">
               <div className="flex-1 h-px bg-gray-200/60"></div>
               <span className="text-[11px] font-bold text-gray-400 capitalize tracking-wider px-2 bg-white">{getDayLabel()}</span>
               <div className="flex-1 h-px bg-gray-200/60"></div>
           </div>

           {messages.length === 0 ? (
               <div className="text-center flex flex-col items-center justify-center mt-20 opacity-60">
                   <div className="w-20 h-20 rounded-full bg-gray-100 flex items-center justify-center mb-4">
                       <Smile size={32} className="text-gray-400" />
                   </div>
                   <h3 className="font-bold text-gray-700 text-lg">No messages yet</h3>
                   <p className="text-gray-400 text-sm mt-1 max-w-xs leading-relaxed">
                       This is the beginning of your direct message history with {chatUser.username}.
                   </p>
               </div>
           ) : (
               messages.map((m, i) => {
                   const isMe = m.from === meId;
                   const sender = isMe ? users[meId] : users[m.from];
                   const showHeader = i === 0 || messages[i-1].from !== m.from;
                   
                   return (
                       <div key={i} className={`flex gap-4 group ${!showHeader ? 'mt-1' : ''}`}>
                           {showHeader ? (
                               <div className="w-10 h-10 rounded-full shrink-0 mt-1 shadow-[0_2px_10px_rgba(0,0,0,0.05)] border border-gray-100" style={{backgroundColor: sender?.color || '#ccc'}}></div>
                           ) : (
                               <div className="w-10 shrink-0"></div>
                           )}
                           
                           <div className="flex flex-col flex-1">
                               {showHeader && (
                                   <div className="flex items-baseline gap-2 mb-0.5">
                                       <span className="font-bold text-[14.5px] text-gray-900">{sender?.username || "Unknown"}</span>
                                       <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wide">
                                            {m.timestamp ? new Date(m.timestamp).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'}) : "JUST NOW"}
                                       </span>
                                   </div>
                               )}
                               <div className="text-[14px] text-gray-700 leading-relaxed font-medium">
                                   {m.message}
                               </div>
                           </div>
                       </div>
                   )
               })
           )}
           <div ref={bottomRef} className="h-4"/>
       </div>

       {/* Input Area */}
       <div className="px-6 pb-6 pt-2 bg-white shrink-0 relative z-10">
           <div className="border border-gray-200 rounded-xl overflow-hidden shadow-[0_2px_20px_rgba(0,0,0,0.04)] focus-within:ring-2 focus-within:ring-indigo-500/20 focus-within:border-indigo-400 transition-all bg-gray-50 flex flex-col">
               <input
                   autoFocus
                   className="w-full bg-white px-4 py-3.5 outline-none text-[14.5px] placeholder-gray-400 font-medium"
                   placeholder={`Message ${chatUser.username}...`}
                   value={msg}
                   onChange={e => setMsg(e.target.value)}
                   onKeyDown={e => {
                       if(e.key === 'Enter') handleSend();
                   }}
               />
               <div className="flex items-center justify-between px-3 py-2 bg-white border-t border-gray-100">
                   <div className="flex items-center gap-1 text-gray-400">
                       <button className="p-1.5 hover:bg-gray-100 hover:text-gray-700 rounded-lg transition-colors"><Smile size={18} /></button>
                       <button className="p-1.5 hover:bg-gray-100 hover:text-gray-700 rounded-lg transition-colors"><Paperclip size={18} /></button>
                       <button className="p-1.5 hover:bg-gray-100 hover:text-gray-700 rounded-lg transition-colors"><Type size={18} /></button>
                       <button className="p-1.5 hover:bg-gray-100 hover:text-gray-700 rounded-lg transition-colors"><ImageIcon size={18} /></button>
                   </div>
                   <div className="flex items-center gap-2">
                       <button 
                           onClick={handleSend}
                           disabled={!msg.trim()}
                           className="px-4 py-1.5 bg-indigo-600 text-white font-bold text-xs uppercase tracking-wide rounded-lg hover:bg-indigo-500 transition-all disabled:opacity-50 disabled:hover:bg-indigo-600 shadow-sm flex items-center gap-2"
                       >
                           Send <Send size={12} className="-mt-0.5" />
                       </button>
                   </div>
               </div>
           </div>
       </div>

    </div>
  );
};
export default DirectChat;
