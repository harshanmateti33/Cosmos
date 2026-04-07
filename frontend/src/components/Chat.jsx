import React, { useEffect, useState, useRef } from "react";
import { socket } from "../socket";
import { Send, MessageSquareText, Bell } from "lucide-react";

const Chat = ({ connections, users, meId }) => {
  const [msg, setMsg] = useState("");
  const [messages, setMessages] = useState([]);
  const bottomRef = useRef(null);
  const prevConnectionsRef = useRef(connections);

  useEffect(() => {
    const handleRecv = (data) => {
      setMessages((prev) => [...prev, data]);
    };
    
    socket.on("receiveMessage", handleRecv);
    
    return () => {
      socket.off("receiveMessage", handleRecv);
    };
  }, []);

  // System messages for connection/disconnection
  useEffect(() => {
    const prev = prevConnectionsRef.current;
    
    const added = connections.filter(id => !prev.includes(id));
    const removed = prev.filter(id => !connections.includes(id));

    added.forEach(id => {
       const u = users[id];
       if (u) {
          setMessages(m => [...m, { 
              type: 'system', 
              text: `${u.username} entered proximity`
          }]);
       }
    });

    removed.forEach(id => {
       const u = users[id];
       // If user disconnected globally, they might not be in `users` anymore, 
       // but we can try to show their name or fallback to "A user".
       const name = u ? u.username : "A user";
       setMessages(m => [...m, { 
           type: 'system', 
           text: `${name} left proximity`
       }]);
    });

    prevConnectionsRef.current = connections;

  }, [connections, users]);

  useEffect(() => {
    // Smooth scroll to bottom on new message
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleSend = () => {
    if (!msg.trim()) return;
    socket.emit("sendMessage", { message: msg });
    setMsg("");
  };

  return (
    <div className="flex flex-col h-full bg-gray-900 w-full absolute inset-0">
      
      {/* Header */}
      <div className="p-5 border-b border-gray-800 bg-gray-900/90 backdrop-blur-md flex items-center gap-3 z-10">
        <div className="w-9 h-9 rounded-full bg-indigo-500/20 flex items-center justify-center">
            <MessageSquareText size={18} className="text-indigo-400" />
        </div>
        <div>
            <h2 className="font-bold text-gray-100 text-sm tracking-wide">Proximity Zone</h2>
            <p className="text-xs text-indigo-400/80 font-medium">
                {connections.length} {connections.length === 1 ? 'user' : 'users'} nearby
            </p>
        </div>
      </div>

      {/* Messages Area */}
      <div className="flex-1 overflow-y-auto p-5 space-y-5 custom-scrollbar bg-gray-950/30">
        {messages.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center px-4 opacity-50">
                <MessageSquareText size={48} className="text-gray-600 mb-4" />
                <p className="text-sm font-medium text-gray-400">You are in proximity!</p>
                <p className="text-xs text-gray-500 mt-1">Say hi to start a conversation.</p>
            </div>
        ) : (
            messages.map((m, i) => {
            
            if (m.type === 'system') {
                return (
                    <div key={`sys-${i}`} className="flex justify-center my-1.5 w-full">
                        <div className="flex items-center gap-1.5 text-[10px] font-medium bg-gray-800/60 text-gray-400 px-3 py-1 rounded-full border border-gray-700/50">
                            <Bell size={10} className="text-indigo-400/70" />
                            {m.text}
                        </div>
                    </div>
                );
            }

            const isSelf = m.isSelf;
            const senderInfo = users[m.from];
            const color = m.color || '#fff';
            
            // Group messages conceptually
            const showAvatarAndName = i === 0 || messages[i-1]?.from !== m.from || messages[i-1]?.type === 'system';

            return (
                <div key={`msg-${i}`} className={`flex ${isSelf ? 'justify-end' : 'justify-start'} group`}>
                <div className={`max-w-[85%] flex flex-col gap-1 ${isSelf ? 'items-end' : 'items-start'}`}>
                    
                    {showAvatarAndName && !isSelf && (
                        <span className="text-xs font-semibold text-gray-400 flex items-center gap-2 ml-1 mb-0.5">
                            <span className="w-2.5 h-2.5 rounded-full inline-block shadow-sm" style={{ backgroundColor: color }}></span>
                            {senderInfo ? `${senderInfo.username}` : `User ${(m.from || "").substring(0,5)}`}
                        </span>
                    )}

                    <div 
                        className={`px-4 py-2.5 text-[0.9rem] shadow-sm transform transition-transform group-hover:scale-[1.01] ${
                            isSelf 
                            ? 'bg-gradient-to-br from-indigo-600 to-indigo-700 text-white rounded-2xl rounded-tr-sm border border-indigo-500/50' 
                            : 'bg-gray-800 text-gray-100 rounded-2xl rounded-tl-sm border border-gray-700/80'
                        }`}
                        style={{ wordBreak: 'break-word' }}
                    >
                    {m.message}
                    </div>
                </div>
                </div>
            );
            })
        )}
        <div ref={bottomRef} className="h-2" />
      </div>

      {/* Input Area */}
      <div className="p-4 bg-gray-900 border-t border-gray-800">
        <div className="flex items-center gap-2 bg-gray-800/80 rounded-2xl pr-2 pl-4 py-2 border border-gray-700 focus-within:border-indigo-500/70 focus-within:ring-1 focus-within:ring-indigo-500/30 transition-all shadow-inner">
          <input
            className="flex-1 bg-transparent border-none outline-none text-sm text-gray-100 placeholder-gray-500"
            placeholder="Type a message..."
            value={msg}
            onChange={(e) => setMsg(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") handleSend();
            }}
          />
          <button 
            onClick={handleSend}
            className="bg-indigo-600 hover:bg-indigo-500 text-white w-9 h-9 rounded-xl transition-all shadow-md flex items-center justify-center disabled:opacity-50 disabled:hover:bg-indigo-600"
            disabled={!msg.trim()}
          >
            <Send size={16} className="-ml-0.5" />
          </button>
        </div>
      </div>
    </div>
  );
};

export default Chat;