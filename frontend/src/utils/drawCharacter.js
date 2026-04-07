import * as PIXI from "pixi.js";

export const drawCharacter = (g, x, y, colorHex, username, isMe, inProxy, isMicActive, isGhost = false) => {
    const colorNum = typeof colorHex === 'string' ? PIXI.Color.shared.setValue(colorHex).toNumber() : colorHex;
    const alpha = isGhost ? 0.3 : 1;
    
    if (!isGhost && isMe) {
        g.circle(x, y, 150).fill({ color: 0xffffff, alpha: 0.05 }).stroke({ color: 0xffffff, width: 2, alpha: 0.2 });
        g.roundRect(x - 60, y - 50, 120, 100, 16).fill({ color: 0xffffff, alpha: 0.1 });
    }

    if (inProxy && !isGhost) {
        g.roundRect(x - 55, y - 120, 110, 85, 10).fill({ color: 0xffffff, alpha: 1 });
        g.circle(x + 45, y - 45, 6).fill({ color: isMicActive ? 0x22c55e : 0xef4444, alpha: 1 }).stroke({ color: 0xffffff, width: 2 });
    }

    // Shadow
    g.ellipse(x, y + 20, 14, 5).fill({ color: 0x000000, alpha: isGhost ? 0.1 : 0.3 });
    
    // Shoulders / Torso
    g.roundRect(x - 14, y + 2, 28, 16, 6).fill({ color: colorNum, alpha });
    
    // Head Base
    g.circle(x, y - 8, 14).fill({ color: 0xffcd94, alpha });
    
    // Hat (simple semi-circle representation)
    // Fix: Moved the brush directly to the start position to prevent lines tracing from origin (0,0)
    g.moveTo(x - 14, y - 8).arc(x, y - 8, 14, Math.PI, 0).fill({ color: colorNum, alpha });
    
    // Eyes
    g.circle(x - 4, y - 6, 2).fill({ color: 0x000000, alpha: isGhost ? 0.2 : 0.7 });
    g.circle(x + 4, y - 6, 2).fill({ color: 0x000000, alpha: isGhost ? 0.2 : 0.7 });

    // Username shadow pill
    if (!isGhost) {
         g.roundRect(x - 20, y + 26, 40, 12, 4).fill({ color: 0x000000, alpha: 0.6 });
    }
};
