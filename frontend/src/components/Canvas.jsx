import React, { useEffect, useRef, useState } from "react";
import * as PIXI from "pixi.js";
import { socket } from "../socket";
import { drawCharacter } from "../utils/drawCharacter";

const Canvas = ({ users, meId, myConnections, localStream, remoteStreams, isCamOn, isMicOn }) => {
  const containerRef = useRef(null);
  const videoOverlayRef = useRef(null);
  const appRef = useRef(null);
  const graphicsRef = useRef(null);
  const mouseGhostRef = useRef(null);
  const keysRef = useRef({ w: false, a: false, s: false, d: false });
  const videoNodesRef = useRef({});
  const targetPosRef = useRef(null);

  const handleZoomCommandRef = useRef(null);
  const handleLocateMeEventRef = useRef(null);

  // References for avoiding stale closures
  const stateRef = useRef({ users: {}, myConnections: [], meId: null, isMicOn: false });

  useEffect(() => {
    stateRef.current = { users, myConnections, meId, isMicOn };
  }, [users, myConnections, meId, isMicOn]);

  useEffect(() => {
    Object.entries(remoteStreams).forEach(([id, stream]) => {
      const videoEl = videoNodesRef.current[id];
      if (videoEl && videoEl.srcObject !== stream) {
        videoEl.srcObject = stream;
        videoEl.play().catch(e => console.warn(e));
      }
    });
  }, [remoteStreams]);

  useEffect(() => {
    const localVideoEl = videoNodesRef.current[meId];
    if (localVideoEl && localStream && localVideoEl.srcObject !== localStream) {
      localVideoEl.srcObject = localStream;
      localVideoEl.play().catch(e => console.warn(e));
    }
  }, [localStream, meId]);


  useEffect(() => {
    let isMounted = true;

    const initPixi = async () => {
      const app = new PIXI.Application();
      await app.init({
        background: '#1A211D',
        resizeTo: containerRef.current,
        resolution: window.devicePixelRatio || 1,
        autoDensity: true,
      });

      if (!isMounted) {
        app.destroy(true);
        return;
      }

      appRef.current = app;
      if (containerRef.current.firstChild) {
        containerRef.current.innerHTML = "";
      }
      containerRef.current.appendChild(app.canvas);

      // Load background map container
      const mapContainer = new PIXI.Container();
      app.stage.addChild(mapContainer);

      try {
        const mapTexture = await PIXI.Assets.load('/newoffice.png');
        const mapSprite = new PIXI.Sprite(mapTexture);
        mapSprite.width = 4000;
        mapSprite.height = 3000;
        mapContainer.addChild(mapSprite);

        // Make interactive to capture mouse events globally
        mapSprite.eventMode = 'dynamic';
        mapSprite.on('pointermove', (e) => {
          mouseGhostRef.current = e.getLocalPosition(app.stage);
        });
        mapSprite.on('pointerout', () => {
          mouseGhostRef.current = null;
        });

      } catch (e) {
        console.warn("Could not load image. Drawing grid fallback.", e);
      }

      // Users container
      const graphics = new PIXI.Graphics();
      app.stage.addChild(graphics);
      graphicsRef.current = graphics;

      // Zoom Logic Helper
      const setZoom = (newScale) => {
        newScale = Math.max(0.4, Math.min(newScale, 3.0));
        app.stage.scale.set(newScale);
        window.dispatchEvent(new CustomEvent('zoomUpdate', { detail: newScale }));
      };

      // Mouse Wheel Zoom
      app.canvas.addEventListener('wheel', (e) => {
        e.preventDefault();
        const scaleFactor = 1.05;
        const direction = e.deltaY > 0 ? 1 / scaleFactor : scaleFactor;
        setZoom(app.stage.scale.x * direction);
      });

      // UI Widget Zoom Events
      handleZoomCommandRef.current = (e) => setZoom(app.stage.scale.x * e.detail);
      window.addEventListener('zoomCommand', handleZoomCommandRef.current);

      // Locate Me Indicator Logic
      let pingAlpha = 0;
      handleLocateMeEventRef.current = () => { pingAlpha = 1; };
      window.addEventListener('locateMe', handleLocateMeEventRef.current);

      // Double Click to Move
      app.canvas.addEventListener('dblclick', (e) => {
        const { meId: curMe, users: curUsers } = stateRef.current;
        if (!curMe || !curUsers[curMe]) return;

        const rect = app.canvas.getBoundingClientRect();
        const screenX = e.clientX - rect.left;
        const screenY = e.clientY - rect.top;

        const worldX = (screenX - app.stage.x) / app.stage.scale.x;
        const worldY = (screenY - app.stage.y) / app.stage.scale.y;

        targetPosRef.current = { x: worldX, y: worldY };
      });

      app.stage.x = -1500;
      app.stage.y = -1000;

      app.ticker.add((ticker) => {
        const { meId: curMe, users: curUsers, myConnections: curConns, isMicOn: curMic } = stateRef.current;
        if (!curMe || !curUsers[curMe]) return;

        // --- Movement Logic ---
        let moved = false;
        let p = { x: curUsers[curMe].x, y: curUsers[curMe].y };
        const speed = 7 * ticker.deltaTime;

        if (targetPosRef.current) {
          const dx = targetPosRef.current.x - p.x;
          const dy = targetPosRef.current.y - p.y;
          const dist = Math.sqrt(dx * dx + dy * dy);

          if (dist > speed) {
            p.x += (dx / dist) * speed;
            p.y += (dy / dist) * speed;
            moved = true;
          } else {
            targetPosRef.current = null;
          }
        }

        let manualMove = false;
        if (keysRef.current.w) { p.y -= speed; manualMove = true; }
        if (keysRef.current.s) { p.y += speed; manualMove = true; }
        if (keysRef.current.a) { p.x -= speed; manualMove = true; }
        if (keysRef.current.d) { p.x += speed; manualMove = true; }

        if (manualMove) {
          targetPosRef.current = null;
          moved = true;
        }

        p.x = Math.max(50, Math.min(p.x, 3950));
        p.y = Math.max(50, Math.min(p.y, 2950));

        if (moved) {
          socket.emit("move", p);
        }

        // --- Camera Logic ---
        const scale = app.stage.scale.x;
        const cx = app.screen.width / 2;
        const cy = app.screen.height / 2;
        const targetX = cx - (p.x * scale);
        const targetY = cy - (p.y * scale);

        app.stage.x += (targetX - app.stage.x) * 0.08 * ticker.deltaTime;
        app.stage.y += (targetY - app.stage.y) * 0.08 * ticker.deltaTime;

        // --- Graphic Drawing ---
        const g = graphicsRef.current;
        g.clear();

        // 1. Draw Mouse Ghost Avatar if not walking
        if (!manualMove && mouseGhostRef.current) {
          drawCharacter(g, mouseGhostRef.current.x, mouseGhostRef.current.y, curUsers[curMe].color, "Ghost", false, false, false, true);
        }

        // 2. Locate Me Ping
        if (pingAlpha > 0) {
          g.circle(p.x, p.y, 80 + (1 - pingAlpha) * 60).stroke({ color: 0x3B82F6, width: 6, alpha: Math.max(0, pingAlpha) });
          pingAlpha -= 0.02 * ticker.deltaTime;
        }

        // 3. Draw active target pip if walking
        if (targetPosRef.current) {
          g.circle(targetPosRef.current.x, targetPosRef.current.y, 6).fill({ color: 0x3B82F6, alpha: 0.5 }).stroke({ color: 0xffffff, width: 2, alpha: 0.8 });
        }

        // --- Interactive Zones ---
        // We assume 4 zones for tasks for now
        const computerZones = [
          { id: 'desk1', x: 800, y: 1500, label: "Frontend Engineering" },
          { id: 'desk2', x: 1200, y: 1500, label: "Backend Engineering" },
          { id: 'desk3', x: 1600, y: 1500, label: "UI/UX Design" },
          { id: 'desk4', x: 2000, y: 1500, label: "DevOps & Cloud" },
          { id: 'desk5', x: 2400, y: 1500, label: "Data Science" },
        ];

        // Draw computer markers
        computerZones.forEach(zone => {
           g.circle(zone.x, zone.y, 60).stroke({ color: 0x10B981, width: 2, alpha: 0.8 }).fill({ color: 0x10B981, alpha: 0.1 });
           
           // Simple text for the zone
           // Wait, Pixi.js text is expensive inside ticker, but since it's just a UI overlay, we only render geometry in tick
        });

        const sortedUsers = Object.values(curUsers).sort((a, b) => a.y - b.y);

        sortedUsers.forEach(u => {
          const isMe = u.userId === curMe;
          const inProxy = (isMe && curConns.length > 0) || curConns.includes(u.userId);
          const charMic = isMe ? curMic : true;

          drawCharacter(g, u.x, u.y, u.color, u.username, isMe, inProxy, charMic, false);
        });

        // Zone Detection
        let activeZone = null;
        computerZones.forEach(zone => {
           if (Math.hypot(p.x - zone.x, p.y - zone.y) < 100) {
              activeZone = zone;
           }
        });

        // Trigger Event for React DOM
        if (activeZone) {
            window.dispatchEvent(new CustomEvent('zoneEnter', { detail: activeZone }));
        } else {
            window.dispatchEvent(new CustomEvent('zoneLeave'));
        }

        // --- DOM Wrapper Sync ---
        Object.keys(curUsers).forEach(id => {
          const u = curUsers[id];
          const wrapperEl = videoNodesRef.current[id];
          const isMe = id === curMe;
          // Display proxy elements only for connected remote users, not me (since me is in PIP)
          const inProxy = curConns.includes(id) && !isMe;

          if (wrapperEl) {
            if (inProxy) {
              wrapperEl.style.display = "flex"; // Must be flex to align text underneath

              const baseW = 102;
              const baseH = 77;
              wrapperEl.style.width = `${baseW * scale}px`;

              // Find child video and scale it too
              const videoChild = wrapperEl.querySelector('video');
              if (videoChild) {
                videoChild.style.height = `${baseH * scale}px`;
              }

              const screenX = (u.x * scale + app.stage.x) - (51 * scale);
              const screenY = (u.y * scale + app.stage.y) - (116 * scale);

              wrapperEl.style.transform = `translate(${screenX}px, ${screenY}px)`;
            } else {
              wrapperEl.style.display = "none";
            }
          }
        });

      });
    };

    initPixi();

    const handleKeyDown = (e) => {
      const key = e.key.toLowerCase();
      if (keysRef.current.hasOwnProperty(key)) {
        if (document.activeElement && document.activeElement.tagName === "INPUT") return;
        keysRef.current[key] = true;
      }
    };

    const handleKeyUp = (e) => {
      const key = e.key.toLowerCase();
      if (keysRef.current.hasOwnProperty(key)) {
        keysRef.current[key] = false;
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("keyup", handleKeyUp);

    const handleTeleport = (pos) => {
       const jitterX = Math.random() * 80 - 40;
       const jitterY = Math.random() * 80 - 40;
       
       targetPosRef.current = { x: pos.x + jitterX, y: pos.y + jitterY };
    };

    socket.on("teleportToDevClub", handleTeleport);

    return () => {
      isMounted = false;
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("keyup", handleKeyUp);

      socket.off("teleportToDevClub", handleTeleport);

      if (handleZoomCommandRef.current) window.removeEventListener('zoomCommand', handleZoomCommandRef.current);
      if (handleLocateMeEventRef.current) window.removeEventListener('locateMe', handleLocateMeEventRef.current);

      if (appRef.current) {
         appRef.current.destroy(true);
         appRef.current = null;
      }
    };
  }, []);

  const [zoomLevel, setZoomLevel] = useState(100);
  const [activeTaskZone, setActiveTaskZone] = useState(null);

  useEffect(() => {
    const handleZoomUpdate = (e) => setZoomLevel(Math.round(e.detail * 100));
    window.addEventListener('zoomUpdate', handleZoomUpdate);
    return () => window.removeEventListener('zoomUpdate', handleZoomUpdate);
  }, []);

  useEffect(() => {
     let debounceTimer;
     const handleZoneEnter = (e) => {
         clearTimeout(debounceTimer);
         setActiveTaskZone(e.detail);
     };
     const handleZoneLeave = () => {
         clearTimeout(debounceTimer);
         debounceTimer = setTimeout(() => {
             setActiveTaskZone(null);
         }, 100);
     };

     window.addEventListener('zoneEnter', handleZoneEnter);
     window.addEventListener('zoneLeave', handleZoneLeave);

     return () => {
         window.removeEventListener('zoneEnter', handleZoneEnter);
         window.removeEventListener('zoneLeave', handleZoneLeave);
         clearTimeout(debounceTimer);
     };
  }, []);

  const handleZoom = (factor) => {
    window.dispatchEvent(new CustomEvent('zoomCommand', { detail: factor }));
  };

  const handleLocateMe = () => {
    window.dispatchEvent(new CustomEvent('locateMe'));
  };

  return (
    <div className="absolute inset-0 w-full h-full bg-[#1A211D]">
      {/* Pixi Canvas */}
      <div ref={containerRef} className="absolute inset-0 w-full h-full outline-none z-0" />

      {/* Zoom and Locate UI Controls */}
      <div className="absolute right-6 top-1/2 -translate-y-1/2 flex flex-col gap-3 z-30 pointer-events-none">
        <div className="bg-white/90 backdrop-blur-md rounded-2xl shadow-[0_5px_15px_rgba(0,0,0,0.1)] p-1.5 flex flex-col items-center pointer-events-auto border border-gray-200/50">
          <button onClick={handleLocateMe} className="w-10 h-10 hover:bg-gray-100 rounded-xl flex items-center justify-center text-gray-700 transition-colors" title="Locate Me">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"></circle><circle cx="12" cy="12" r="3"></circle><line x1="12" y1="2" x2="12" y2="5"></line><line x1="12" y1="19" x2="12" y2="22"></line><line x1="2" y1="12" x2="5" y2="12"></line><line x1="19" y1="12" x2="22" y2="12"></line></svg>
          </button>
        </div>

        <div className="bg-white/90 backdrop-blur-md rounded-2xl shadow-[0_5px_15px_rgba(0,0,0,0.1)] p-1.5 flex flex-col items-center pointer-events-auto border border-gray-200/50">
          <button onClick={() => handleZoom(1.1)} className="w-10 h-10 hover:bg-gray-100 rounded-xl flex items-center justify-center text-gray-700 transition-colors">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line></svg>
          </button>

          <div className="py-2 text-[10px] font-bold text-gray-500 border-y border-gray-100 my-0.5 w-full text-center">
            {zoomLevel}%
          </div>

          <button onClick={() => handleZoom(1 / 1.1)} className="w-10 h-10 hover:bg-gray-100 rounded-xl flex items-center justify-center text-gray-700 transition-colors">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="5" y1="12" x2="19" y2="12"></line></svg>
          </button>
        </div>
      </div>

      {/* DOM Video Overlay Layer */}
      <div ref={videoOverlayRef} className="absolute inset-0 w-full h-full pointer-events-none z-10 overflow-hidden">
        {Object.values(users).map(u => {
          const isMe = u.userId === meId;
          return (
            <div
              key={u.userId}
              className="absolute top-0 left-0 pointer-events-auto transition-transform duration-75 flex-col items-center"
              style={{ display: "none" }}
              ref={el => {
                videoNodesRef.current[u.userId] = el;
              }}
            >
              <video
                id={`vid-${u.userId}`}
                className="w-full object-cover rounded-lg bg-[#22242B] border-2 border-indigo-400 shadow-xl"
                autoPlay
                playsInline
                muted={isMe}
                ref={el => {
                  if (el && remoteStreams[u.userId] && el.srcObject !== remoteStreams[u.userId]) {
                    el.srcObject = remoteStreams[u.userId];
                  } else if (el && isMe && localStream && el.srcObject !== localStream) {
                    el.srcObject = localStream;
                  }
                }}
              />
              <div className="mt-1 bg-black/70 backdrop-blur top-full absolute px-2 py-0.5 rounded-full text-white text-[10px] font-bold tracking-wider truncate max-w-[100px]">
                {u.username}
              </div>
            </div>
          )
        })}
      </div>

      {/* Task Interaction UI Overlay */}
      {activeTaskZone && (
        <div className="absolute bottom-6 left-1/2 -translate-x-1/2 bg-[#1C1F26] border border-indigo-500/60 px-6 py-4 rounded-3xl shadow-[0_15px_40px_rgba(79,70,229,0.25)] flex items-center gap-5 z-40 animate-in slide-in-from-bottom-5 fade-in duration-300 pointer-events-auto">
           <div>
               <p className="font-bold text-sm text-white mb-0.5">{activeTaskZone.label}</p>
               <p className="text-[11px] text-gray-400 font-medium">Press <kbd className="mx-1 bg-gray-800 border border-gray-700 px-1.5 py-0.5 rounded text-white font-mono shadow-sm">E</kbd> to interact with computer</p>
           </div>
           <button className="w-10 h-10 bg-indigo-600 hover:bg-indigo-500 rounded-xl flex items-center justify-center font-bold text-white shadow shadow-indigo-500/20 transition-colors">
              E
           </button>
        </div>
      )}
    </div>
  );
};

export default Canvas;