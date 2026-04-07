import React, { useEffect, useState, useRef } from "react";
import { socket } from "../socket";
import { Send, MessageSquareText } from "lucide-react";

const Chat = ({ connections, users, meId }) => {
  const [msg, setMsg] = useState("");
  const [messages, setMessages] = useState([]);
  const bottomRef = useRef(null);

  useEffect(() => {
    const handleRecv = (data) => {
      setMessages((prev) => [...prev, data]);
    };
    
    socket.on("receiveMessage", handleRecv);
    
    return () => {
      socket.off("receiveMessage", handleRecv);
    };
  }, []);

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
            const isSelf = m.isSelf;
            const senderInfo = users[m.from];
            const color = m.color || '#fff';
            
            // Group messages conceptually
            const showAvatarAndName = i === 0 || messages[i-1].from !== m.from;

            return (
                <div key={i} className={`flex ${isSelf ? 'justify-end' : 'justify-start'} group`}>
                <div className={`max-w-[85%] flex flex-col gap-1 ${isSelf ? 'items-end' : 'items-start'}`}>
                    
                    {showAvatarAndName && !isSelf && (
                        <span className="text-xs font-semibold text-gray-400 flex items-center gap-2 ml-1 mb-0.5">
                            <span className="w-2.5 h-2.5 rounded-full inline-block shadow-sm" style={{ backgroundColor: color }}></span>
                            {senderInfo ? `User ${(m.from || "").substring(0,5)}` : "Unknown"}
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