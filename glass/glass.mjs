/**
 * GeminiGlass — Minimal Frosted-Glass UI + 30 FPS Ambient Canvas + Interactive Snowman for Antigravity
 * Zero npm deps | Zero HTTP daemon/ports | Zero auto-updater | Zero DOM translation
 *
 * Features:
 *   - Left sidebar: single GPU-cached blurred static backdrop (0 per-frame blur cost!)
 *   - Composer & User Bubble: sleek translucent frosted glass + 1px specular hairline
 *   - Minimal slim scrollbars + optional subtle time-of-day sidebar tint
 *   - Lightweight 30 FPS <canvas> ambient layer inside chat view:
 *       * 2-layer parallax gentle snowfall (drifts right with subtle winter breeze)
 *       * Delicate occasional shooting star (Dark modes only)
 *       * Ultra-soft breathing aurora veil (Winter Dark only)
 *       * Auto-pauses completely when window is hidden/minimized (0% background CPU!)
 *
 * Usage:
 *   node glass.mjs            # Inject / hot-reload once into running Antigravity
 *   node glass.mjs --watch    # Stay attached silently & auto-inject on restart/reload
 *   node glass.mjs --remove   # Cleanly remove CSS, canvas, observers & timers
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const CONFIG_PATH = path.join(__dirname, 'config.json');
const LOCK_PATH = path.join(__dirname, '.glass-watch.lock');
const LOG_PATH = path.join(__dirname, 'glass.log');

function logLine(msg) {
  const line = `[${new Date().toISOString()}] ${msg}`;
  console.log(line);
  try { fs.appendFileSync(LOG_PATH, line + '\n', 'utf8'); } catch {}
}

const DEFAULT_CONFIG = {
  blurPx: 18,
  saturation: 138,
  darkOpacity: 0.50,
  lightOpacity: 0.58,
  brightnessDark: 0.78,
  brightnessLight: 1.02,
  borderAlphaDark: 0.14,
  borderAlphaLight: 0.11,
  scene: 'auto',
  glassComposer: true,
  glassUserBubble: true,
  slimScrollbars: true,
  autoTimeTint: true,
  ambientCanvas: true,
  targetFps: 30,
  snowCount: 96,
  shootingStars: true,
  canvasAuroraVeil: true,
  snowToy: true,
  assetsDir: fs.existsSync(path.join(__dirname, '..', 'assets'))
    ? path.join(__dirname, '..', 'assets')
    : path.join(os.homedir(), '.gemini', 'config', 'plugins', 'gemini-pixel-noel', 'assets'),
};

function loadConfig() {
  try {
    if (fs.existsSync(CONFIG_PATH)) {
      return { ...DEFAULT_CONFIG, ...JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8')) };
    }
  } catch {}
  return { ...DEFAULT_CONFIG };
}

function loadStaticBackdropDataUris(assetsDir) {
  const map = {
    'winter-dark': 'chat-winter-static-dark.webp',
    'winter-light': 'chat-winter-static-light.webp',
    'noel-dark': 'chat-noel-static-dark.webp',
    'noel-light': 'chat-noel-static-light.webp',
  };
  const uris = {};
  for (const [key, fname] of Object.entries(map)) {
    const fp = path.join(assetsDir, fname);
    uris[key] = fs.existsSync(fp) ? `data:image/webp;base64,${fs.readFileSync(fp).toString('base64')}` : '';
  }
  return uris;
}

function buildCss(cfg, uris) {
  const blur = Math.max(0, Math.min(36, Number(cfg.blurPx) || 18));
  const sat = Math.max(50, Math.min(220, Number(cfg.saturation) || 138));
  const dOp = Math.max(0.15, Math.min(0.92, Number(cfg.darkOpacity) || 0.50));
  const lOp = Math.max(0.15, Math.min(0.95, Number(cfg.lightOpacity) || 0.58));
  const dBr = Math.max(0.35, Math.min(1.4, Number(cfg.brightnessDark) || 0.78));
  const lBr = Math.max(0.6, Math.min(1.3, Number(cfg.brightnessLight) || 1.02));
  const dBd = Math.max(0, Math.min(0.45, Number(cfg.borderAlphaDark) || 0.14));
  const lBd = Math.max(0, Math.min(0.45, Number(cfg.borderAlphaLight) || 0.11));
  const pad = Math.max(12, Math.round(blur * 1.4));

  const composerCss = cfg.glassComposer ? `
/* Frosted glass Composer pill */
html[data-gg-active="1"] .surface-composer-card,
html[data-gg-active="1"] .agy-composer {
  background: var(--gg-composer-bg) !important;
  backdrop-filter: blur(12px) saturate(140%) !important;
  -webkit-backdrop-filter: blur(12px) saturate(140%) !important;
  border: 1px solid var(--gg-border) !important;
  box-shadow: inset 0 1px 0 var(--gg-top-hilite), 0 10px 28px -10px rgba(0, 0, 0, 0.42) !important;
}
html[data-gg-active="1"][data-gg-scene$="light"] .surface-composer-card,
html[data-gg-active="1"][data-gg-scene$="light"] .agy-composer {
  box-shadow: inset 0 1px 0 var(--gg-top-hilite), 0 10px 24px -10px rgba(37, 47, 69, 0.14) !important;
}` : '';

  const bubbleCss = cfg.glassUserBubble ? `
/* Frosted glass User Message Bubble (stays crisp even over aurora!) */
html[data-gg-active="1"] [data-testid="user-message-bubble"],
html[data-gg-active="1"] .agy-user-bubble {
  background: var(--gg-bubble-bg) !important;
  backdrop-filter: blur(10px) saturate(135%) !important;
  -webkit-backdrop-filter: blur(10px) saturate(135%) !important;
  border: 1px solid var(--gg-border) !important;
  box-shadow: inset 0 1px 0 var(--gg-top-hilite) !important;
}` : '';

  const scrollCss = cfg.slimScrollbars ? `
/* Minimal slim frosted scrollbars */
html[data-gg-active="1"] ::-webkit-scrollbar { width: 6px; height: 6px; }
html[data-gg-active="1"] ::-webkit-scrollbar-track { background: transparent; }
html[data-gg-active="1"] ::-webkit-scrollbar-thumb {
  background: var(--gg-scroll-thumb);
  border-radius: 999px;
}
html[data-gg-active="1"] ::-webkit-scrollbar-thumb:hover {
  background: var(--gg-scroll-thumb-hover);
}` : '';

  return `/* GeminiGlass — Minimal Frosted UI + 30 FPS Ambient Canvas + Interactive Snowman */
html[data-gg-active="1"][data-gg-snow-toy="1"] [data-testid="holiday-snow-overlay"] {
  display: none !important;
}
html[data-gg-active="1"] {
  --gg-tint: rgba(14, 19, 34, ${dOp});
  --gg-composer-bg: rgba(18, 24, 42, 0.64);
  --gg-bubble-bg: rgba(20, 26, 46, 0.62);
  --gg-border: rgba(186, 214, 255, ${dBd});
  --gg-top-hilite: rgba(255, 255, 255, 0.08);
  --gg-row-active: rgba(255, 255, 255, 0.10);
  --gg-row-hover: rgba(255, 255, 255, 0.055);
  --gg-btn-bg: rgba(255, 255, 255, 0.075);
  --gg-btn-bg-hover: rgba(255, 255, 255, 0.12);
  --gg-btn-border: rgba(196, 222, 255, 0.13);
  --gg-scroll-thumb: rgba(186, 214, 255, 0.18);
  --gg-scroll-thumb-hover: rgba(186, 214, 255, 0.32);
  --gg-filter: blur(${blur}px) saturate(${sat}%) brightness(${dBr});
}
html[data-gg-scene="winter-dark"] {
  --gg-bg: url("${uris['winter-dark']}");
  --gg-tint: rgba(14, 19, 34, ${dOp});
  --gg-composer-bg: rgba(18, 24, 42, 0.64);
  --gg-bubble-bg: rgba(18, 25, 44, 0.66);
}
html[data-gg-scene="noel-dark"] {
  --gg-bg: url("${uris['noel-dark']}");
  --gg-tint: rgba(22, 17, 34, ${Math.min(0.92, dOp + 0.02)});
  --gg-composer-bg: rgba(26, 20, 40, 0.66);
  --gg-bubble-bg: rgba(28, 22, 44, 0.66);
  --gg-border: rgba(220, 196, 248, ${dBd});
  --gg-btn-border: rgba(224, 200, 250, 0.13);
  --gg-scroll-thumb: rgba(220, 196, 248, 0.18);
  --gg-scroll-thumb-hover: rgba(220, 196, 248, 0.32);
}
html[data-gg-scene="winter-light"] {
  --gg-bg: url("${uris['winter-light']}");
  --gg-tint: rgba(242, 247, 253, ${lOp});
  --gg-composer-bg: rgba(250, 253, 255, 0.72);
  --gg-bubble-bg: rgba(248, 251, 255, 0.74);
  --gg-border: rgba(37, 47, 69, ${lBd});
  --gg-top-hilite: rgba(255, 255, 255, 0.72);
  --gg-row-active: rgba(37, 47, 69, 0.085);
  --gg-row-hover: rgba(37, 47, 69, 0.048);
  --gg-btn-bg: rgba(255, 255, 255, 0.56);
  --gg-btn-bg-hover: rgba(255, 255, 255, 0.78);
  --gg-btn-border: rgba(37, 47, 69, 0.11);
  --gg-scroll-thumb: rgba(37, 47, 69, 0.16);
  --gg-scroll-thumb-hover: rgba(37, 47, 69, 0.28);
  --gg-filter: blur(${blur}px) saturate(${sat}%) brightness(${lBr});
}
html[data-gg-scene="noel-light"] {
  --gg-bg: url("${uris['noel-light']}");
  --gg-tint: rgba(250, 244, 246, ${lOp});
  --gg-composer-bg: rgba(255, 251, 253, 0.74);
  --gg-bubble-bg: rgba(255, 250, 252, 0.76);
  --gg-border: rgba(54, 42, 64, ${lBd});
  --gg-top-hilite: rgba(255, 255, 255, 0.74);
  --gg-row-active: rgba(54, 42, 64, 0.08);
  --gg-row-hover: rgba(54, 42, 64, 0.045);
  --gg-btn-bg: rgba(255, 252, 254, 0.58);
  --gg-btn-bg-hover: rgba(255, 255, 255, 0.80);
  --gg-btn-border: rgba(54, 42, 64, 0.11);
  --gg-scroll-thumb: rgba(54, 42, 64, 0.16);
  --gg-scroll-thumb-hover: rgba(54, 42, 64, 0.28);
  --gg-filter: blur(${blur}px) saturate(${sat}%) brightness(${lBr});
}

/* Subtle optional time-of-day atmospheric tint on sidebar glass */
html[data-gg-tod="night"][data-gg-scene$="dark"] { --gg-filter: blur(${blur}px) saturate(${Math.max(80, sat - 8)}%) brightness(${(dBr * 0.88).toFixed(2)}); }
html[data-gg-tod="dawn"][data-gg-scene$="dark"] { --gg-filter: blur(${blur}px) saturate(${sat + 6}%) brightness(${(dBr * 1.04).toFixed(2)}); }
html[data-gg-tod="dusk"][data-gg-scene$="dark"] { --gg-filter: blur(${blur}px) saturate(${sat + 4}%) brightness(${(dBr * 0.96).toFixed(2)}); }

/* Single GPU-cached frosted-glass layer behind the left sidebar */
html[data-gg-active="1"] :is(
  aside,
  [data-testid="sidebar-split"] > div:first-child
):not([data-has-browser-hole="true"]):not([data-has-drawer-browser-hole="true"]) {
  position: relative !important;
  isolation: isolate !important;
  background: var(--gg-tint) !important;
  border-right: 1px solid var(--gg-border) !important;
  box-shadow: inset 0 1px 0 var(--gg-top-hilite) !important;
}
html[data-gg-active="1"] :is(
  aside,
  [data-testid="sidebar-split"] > div:first-child
):not([data-has-browser-hole="true"]):not([data-has-drawer-browser-hole="true"])::before {
  content: "" !important;
  position: absolute !important;
  inset: -${pad}px !important;
  z-index: -1 !important;
  pointer-events: none !important;
  background-image: var(--gg-bg) !important;
  background-size: cover !important;
  background-position: left center !important;
  background-repeat: no-repeat !important;
  filter: var(--gg-filter) !important;
  clip-path: inset(${pad}px) !important;
  transform: translateZ(0) !important;
  opacity: 0.92 !important;
}
html[data-gg-active="1"] [data-testid="conversation-list-sidebar"],
html[data-gg-active="1"] [data-testid="conversation-list-sidebar"] > div,
html[data-gg-active="1"] [data-testid="sidebar-split"] > div:first-child > div,
html[data-gg-active="1"] [data-testid="sidebar-split"] .bg-sidebar:not([data-testid="project-header"]),
html[data-gg-active="1"] [data-testid="sidebar-split"] > div:first-child [data-testid="title-menu-bar"] {
  background: transparent !important;
  box-shadow: none !important;
}
html[data-gg-active="1"] [data-testid="new-conversation-button"] {
  background: var(--gg-btn-bg) !important;
  border: 1px solid var(--gg-btn-border) !important;
  box-shadow: inset 0 1px 0 var(--gg-top-hilite) !important;
}
html[data-gg-active="1"] [data-testid="new-conversation-button"]:hover {
  background: var(--gg-btn-bg-hover) !important;
}
html[data-gg-active="1"] [data-testid="conversation-row-sidebar"][data-selected="true"] {
  background: var(--gg-row-active) !important;
  --row-bg: var(--gg-row-active) !important;
  box-shadow: inset 0 1px 0 var(--gg-top-hilite) !important;
}
html[data-gg-active="1"] [data-testid="conversation-row-sidebar"]:not([data-selected="true"]):hover {
  background: var(--gg-row-hover) !important;
  --row-bg: transparent !important;
}
html[data-gg-active="1"] [data-testid="project-header"] { background: transparent !important; }
html[data-gg-active="1"] [data-testid="project-header"]:hover { background: var(--gg-row-hover) !important; }
html[data-gg-active="1"] [data-testid="sidebar-navigation-items"] :is(button, a, [data-testid="automations-button"], [href="/customizations"]):is(:hover, [aria-current="page"], [data-status="active"]) {
  background: var(--gg-row-hover) !important;
}
html[data-gg-active="1"] :is(.agy-sidebar-row, [data-testid="conversation-row-history"]) :is(.agy-row-actions, .agy-row-shortcut-badge, .agy-status-overflow),
html[data-gg-active="1"] :is(.agy-sidebar-row, [data-testid="conversation-row-history"]) :is(.agy-row-actions, .agy-row-shortcut-badge)::before {
  background: transparent !important;
  background-image: none !important;
}

/* 30 FPS ambient canvas sits strictly behind chat prose & composer inside conversation-view */
#gg-ambient-canvas {
  position: absolute !important;
  inset: 0 !important;
  width: 100% !important;
  height: 100% !important;
  z-index: 0 !important;
  pointer-events: none !important;
  display: block !important;
}
${composerCss}
${bubbleCss}
${scrollCss}`;
}

function buildInjectExpression(cssText, cfg, snowmanJs) {
  const opts = {
    scene: cfg.scene || 'auto',
    autoTimeTint: Boolean(cfg.autoTimeTint),
    ambientCanvas: Boolean(cfg.ambientCanvas),
    targetFps: Math.max(10, Math.min(60, Number(cfg.targetFps) || 30)),
    snowCount: Math.max(0, Math.min(180, Number(cfg.snowCount) || 96)),
    shootingStars: Boolean(cfg.shootingStars),
    canvasAuroraVeil: Boolean(cfg.canvasAuroraVeil),
    snowToy: Boolean(cfg.snowToy && snowmanJs),
  };
  const snowmanBlock = opts.snowToy ? `if(OPTS.snowToy){try{${snowmanJs}\n}catch(_){}}` : '';
  return `(function(){try{
    if(typeof window.__GG_CLEANUP__==='function'){try{window.__GG_CLEANUP__();}catch(_){}}
    var ID='gg-sidebar-glass-css', CID='gg-ambient-canvas';
    var OPTS=${JSON.stringify(opts)};
    var CSS=${JSON.stringify(cssText)};

    function parseRgb(str){
      if(!str)return null;
      var s=str.trim().toLowerCase();
      var m=/^#([0-9a-f]{6})$/i.exec(s);
      if(m){var h=m[1];return[parseInt(h.slice(0,2),16),parseInt(h.slice(2,4),16),parseInt(h.slice(4,6),16)];}
      var m2=/rgba?\\(\\s*(\\d+)[,\\s]+(\\d+)[,\\s]+(\\d+)/i.exec(s);
      if(m2)return[+m2[1],+m2[2],+m2[3]];
      return null;
    }
    function detectScene(){
      if(OPTS.scene&&OPTS.scene!=='auto')return OPTS.scene;
      var root=document.documentElement, cs=getComputedStyle(root);
      var rgb=parseRgb(cs.getPropertyValue('--background'))||parseRgb(cs.backgroundColor)||parseRgb(getComputedStyle(document.body||root).backgroundColor);
      if(!rgb)return 'winter-dark';
      var lum=0.2126*rgb[0]+0.7152*rgb[1]+0.0722*rgb[2];
      return (rgb[0]>=rgb[2]?'noel':'winter')+'-'+(lum<128?'dark':'light');
    }
    function detectTod(){
      if(!OPTS.autoTimeTint)return 'day';
      var h=new Date().getHours();
      if(h>=22||h<5)return 'night';
      if(h<8)return 'dawn';
      if(h>=17)return 'dusk';
      return 'day';
    }
    function applyStyle(){
      var head=document.head||document.documentElement;
      if(!head)return;
      var el=document.getElementById(ID);
      if(!el){el=document.createElement('style');el.id=ID;head.appendChild(el);}
      if(el.textContent!==CSS)el.textContent=CSS;
      document.documentElement.setAttribute('data-gg-active','1');
      if(OPTS.snowToy)document.documentElement.setAttribute('data-gg-snow-toy','1');
      else document.documentElement.removeAttribute('data-gg-snow-toy');
      document.documentElement.setAttribute('data-gg-scene',detectScene());
      document.documentElement.setAttribute('data-gg-tod',detectTod());
    }
    applyStyle();
    if(document.readyState==='loading'){
      document.addEventListener('DOMContentLoaded',applyStyle,{once:true});
    }

    // ---- Lightweight 30 FPS ambient <canvas> (auto-pauses on hidden!) ----
    var rafId=0, resizeObs=null, hostEl=null, canvas=null, ctx=null, flakes=[], meteor=null, nextMeteorAt=0, lastFrame=0, dead=false, mountTimer=null, compBounds=null;
    function updateCompBounds(){
      if(!hostEl||!OPTS.snowToy){compBounds=null;return;}
      var c=document.querySelector('.surface-composer')||document.querySelector('.surface-composer-card');
      if(!c){compBounds=null;return;}
      var hr=hostEl.getBoundingClientRect(), cr=c.getBoundingClientRect();
      if(cr.width<80){compBounds=null;return;}
      compBounds={left:cr.left-hr.left,right:cr.right-hr.left,top:cr.top-hr.top};
    }
    function initFlakes(w,h){
      flakes=[];
      for(var i=0;i<OPTS.snowCount;i++){
        var near=i>=Math.floor(OPTS.snowCount*0.62);
        flakes.push({
          x:Math.random()*w,
          y:Math.random()*h,
          r:near?(1.2+Math.random()*1.1):(0.6+Math.random()*0.65),
          vy:near?(20+Math.random()*14):(9+Math.random()*7),
          vx:near?(8+Math.random()*5):(3.5+Math.random()*3),
          ph:Math.random()*6.283,
          a:near?(0.42+Math.random()*0.26):(0.18+Math.random()*0.18)
        });
      }
    }
    function resizeCanvas(){
      if(!canvas||!hostEl)return;
      var r=hostEl.getBoundingClientRect();
      var w=Math.max(1,Math.round(r.width)), h=Math.max(1,Math.round(r.height));
      var dpr=Math.min(1.5,window.devicePixelRatio||1);
      if(canvas.width!==Math.round(w*dpr)||canvas.height!==Math.round(h*dpr)){
        canvas.width=Math.round(w*dpr); canvas.height=Math.round(h*dpr);
        if(ctx)ctx.setTransform(dpr,0,0,dpr,0,0);
        initFlakes(w,h);
      }
      updateCompBounds();
    }
    function ensureCanvas(){
      if(!OPTS.ambientCanvas||dead)return false;
      var target=document.querySelector('[data-testid="conversation-view"]');
      if(!target)return false;
      if(target===hostEl&&canvas&&canvas.isConnected)return true;
      detachCanvas();
      hostEl=target;
      canvas=document.createElement('canvas');
      canvas.id=CID;
      canvas.setAttribute('aria-hidden','true');
      target.insertBefore(canvas,target.firstChild);
      ctx=canvas.getContext('2d');
      resizeCanvas();
      if(typeof ResizeObserver==='function'){
        resizeObs=new ResizeObserver(resizeCanvas);
        resizeObs.observe(target);
      }
      nextMeteorAt=performance.now()+6000+Math.random()*9000;
      return true;
    }
    function detachCanvas(){
      if(resizeObs){try{resizeObs.disconnect();}catch(_){}resizeObs=null;}
      if(canvas&&canvas.parentNode)canvas.parentNode.removeChild(canvas);
      canvas=null; ctx=null; hostEl=null;
    }
    var frameInterval=1000/OPTS.targetFps;
    function tick(now){
      rafId=0;
      if(dead||document.hidden)return;
      if(!ensureCanvas()){return;}
      if(now-lastFrame>=frameInterval){
        var dt=Math.min(0.1,(now-(lastFrame||now))/1000);
        lastFrame=now;
        var w=canvas.clientWidth||1, h=canvas.clientHeight||1;
        var scene=document.documentElement.getAttribute('data-gg-scene')||'winter-dark';
        var isDark=scene.indexOf('dark')!==-1;
        var isWinter=scene.indexOf('winter')===0;
        ctx.clearRect(0,0,w,h);

        // 1) Ultra-soft breathing aurora veil (Winter Dark only, keeps text crystal clear!)
        if(OPTS.canvasAuroraVeil&&isDark&&isWinter){
          var t=now*0.00022;
          var cx=w*(0.46+0.09*Math.sin(t));
          var cy=h*(0.10+0.025*Math.cos(t*1.3));
          var grad=ctx.createRadialGradient(cx,cy,10,cx,cy,w*0.38);
          var pulse=0.055+0.022*Math.sin(t*1.7);
          grad.addColorStop(0,'rgba(72,212,172,'+pulse.toFixed(4)+')');
          grad.addColorStop(0.5,'rgba(49,137,166,'+(pulse*0.45).toFixed(4)+')');
          grad.addColorStop(1,'rgba(49,137,166,0)');
          ctx.fillStyle=grad;
          ctx.fillRect(0,0,w,h*0.36);
        }

        // 2) Delicate parallax 2-layer snowfall (drifting softly right with winter breeze)
        var snowRgb=isDark?'232,240,255':(isWinter?'142,174,214':'186,158,188');
        var canFeed=OPTS.snowToy&&compBounds&&typeof window.__GG_ADD_SNOW__==='function';
        for(var i=0;i<flakes.length;i++){
          var f=flakes[i];
          var prevY=f.y;
          f.y+=f.vy*dt;
          f.x+=(f.vx+Math.sin(now*0.0007+f.ph)*5)*dt;
          if(canFeed&&prevY<compBounds.top&&f.y>=compBounds.top&&f.x>=compBounds.left+8&&f.x<=compBounds.right-8){
            var nx=(f.x-compBounds.left)/Math.max(1,compBounds.right-compBounds.left);
            window.__GG_ADD_SNOW__(nx,f.r>1.0?1.20:0.65);
            f.y=-4; f.x=Math.random()*w;
          }
          if(f.y>h+4){f.y=-4;f.x=Math.random()*w;}
          if(f.x>w+4)f.x=-4;
          else if(f.x<-4)f.x=w+4;
          ctx.fillStyle='rgba('+snowRgb+','+(isDark?f.a:f.a*0.66).toFixed(3)+')';
          var sz=Math.round(f.r*2);
          ctx.fillRect(Math.round(f.x),Math.round(f.y),sz,sz);
        }

        // 3) Rare delicate shooting star (Dark mode only, ~every 14-22s)
        if(OPTS.shootingStars&&isDark){
          if(!meteor&&now>=nextMeteorAt){
            var sx=w*(0.45+Math.random()*0.40), sy=h*(0.05+Math.random()*0.16);
            meteor={x:sx,y:sy,vx:-260-Math.random()*90,vy:105+Math.random()*45,life:0,max:0.55};
          }
          if(meteor){
            meteor.life+=dt;
            var p=meteor.life/meteor.max;
            if(p>=1){meteor=null;nextMeteorAt=now+14000+Math.random()*8000;}
            else{
              var mx=meteor.x+meteor.vx*meteor.life, my=meteor.y+meteor.vy*meteor.life;
              var fade=Math.sin(p*Math.PI);
              var tx=mx-meteor.vx*0.18*fade, ty=my-meteor.vy*0.18*fade;
              var mg=ctx.createLinearGradient(mx,my,tx,ty);
              var col=isWinter?'226,246,255':'255,238,200';
              mg.addColorStop(0,'rgba('+col+','+(0.85*fade).toFixed(3)+')');
              mg.addColorStop(1,'rgba('+col+',0)');
              ctx.strokeStyle=mg; ctx.lineWidth=1.4;
              ctx.beginPath(); ctx.moveTo(mx,my); ctx.lineTo(tx,ty); ctx.stroke();
            }
          }
        }
      }
      rafId=requestAnimationFrame(tick);
    }
    function startLoop(){
      if(!OPTS.ambientCanvas||dead||document.hidden||rafId)return;
      if(ensureCanvas()){lastFrame=0;rafId=requestAnimationFrame(tick);}
    }
    function stopLoop(){if(rafId){cancelAnimationFrame(rafId);rafId=0;}}
    function onVis(){if(document.hidden)stopLoop();else startLoop();}
    document.addEventListener('visibilitychange',onVis);
    // Lightweight timer (every 2s) catches SPA navigation from Home <-> Chat without observing body DOM!
    if(OPTS.ambientCanvas){
      startLoop();
      mountTimer=setInterval(function(){
        if(dead)return;
        if(!document.hidden&&!rafId)startLoop();
        updateCompBounds();
        if(OPTS.autoTimeTint){
          var t=detectTod();
          if(document.documentElement.getAttribute('data-gg-tod')!==t)document.documentElement.setAttribute('data-gg-tod',t);
        }
      },2000);
    }

    // Watch ONLY <html> style/class/data-theme (0 cost while chatting; instant preset switching!)
    var mo=new MutationObserver(function(){
      var s=detectScene();
      if(document.documentElement.getAttribute('data-gg-scene')!==s)document.documentElement.setAttribute('data-gg-scene',s);
      if(!document.getElementById(ID))applyStyle();
    });
    mo.observe(document.documentElement,{attributes:true,attributeFilter:['style','class','data-theme']});

    ${snowmanBlock}

    window.__GG_CLEANUP__=function(){
      dead=true; stopLoop();
      if(typeof window.__GG_SNOW_CLEANUP__==='function'){try{window.__GG_SNOW_CLEANUP__();delete window.__GG_SNOW_CLEANUP__;}catch(_){}}
      if(mountTimer){clearInterval(mountTimer);mountTimer=null;}
      document.removeEventListener('visibilitychange',onVis);
      try{mo.disconnect();}catch(_){}
      detachCanvas();
      var el=document.getElementById(ID);
      if(el&&el.parentNode)el.parentNode.removeChild(el);
      document.documentElement.removeAttribute('data-gg-active');
      document.documentElement.removeAttribute('data-gg-snow-toy');
      document.documentElement.removeAttribute('data-gg-scene');
      document.documentElement.removeAttribute('data-gg-tod');
    };
    return 'ok:'+document.documentElement.getAttribute('data-gg-scene')+':canvas='+(canvas?'on':'off')+':snow='+(OPTS.snowToy?'on':'off');
  }catch(e){return 'err:'+(e&&e.message||e);}})();`;
}

const REMOVE_EXPR = `(function(){try{if(typeof window.__GG_SNOW_CLEANUP__==='function'){try{window.__GG_SNOW_CLEANUP__();delete window.__GG_SNOW_CLEANUP__;}catch(_){}}if(typeof window.__GG_CLEANUP__==='function'){window.__GG_CLEANUP__();delete window.__GG_CLEANUP__;}document.documentElement.removeAttribute('data-gg-snow-toy');return 'removed';}catch(e){return 'err:'+e;}})();`;

function getActivePortFile() {
  return path.join(process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming'), 'Antigravity', 'DevToolsActivePort');
}
function readCdpPort() {
  const fp = getActivePortFile();
  try {
    if (!fs.existsSync(fp)) return null;
    const p = Number(fs.readFileSync(fp, 'utf8').split(/\r?\n/)[0]?.trim());
    return Number.isInteger(p) && p >= 1024 && p <= 65535 ? p : null;
  } catch { return null; }
}
function isMainAntigravityTarget(t) {
  if (!t || t.type !== 'page' || !t.webSocketDebuggerUrl) return false;
  const u = String(t.url || '').toLowerCase();
  if (!u || /^(devtools|data|about|chrome|chrome-extension|edge|blob|plugin):/.test(u)) return false;
  if (u.startsWith('vscode-file://') || u.startsWith('app://')) return true;
  if (u.startsWith('file://')) return /workbench|antigravity/i.test(u);
  if (/^https?:\/\/(127\.0\.0\.1|localhost|\[::1\])(:\d+)?\//.test(u)) {
    return /\bantigravity\b/i.test(String(t.title || '')) || u.startsWith('https://');
  }
  return false;
}
async function listTargets(port) {
  const res = await fetch(`http://127.0.0.1:${port}/json/list`, { signal: AbortSignal.timeout(1500) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const arr = await res.json();
  return Array.isArray(arr) ? arr.filter(isMainAntigravityTarget) : [];
}
function cdpSend(wsUrl, calls) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(wsUrl);
    const pending = new Map(), results = [];
    let nextId = 1, settled = false;
    const timer = setTimeout(() => { if (!settled) { settled = true; try { ws.close(); } catch {} reject(new Error('CDP timeout')); } }, 3500);
    timer.unref?.();
    const finish = (err) => { if (settled) return; settled = true; clearTimeout(timer); try { ws.close(); } catch {} err ? reject(err) : resolve(results); };
    ws.addEventListener('open', async () => {
      try {
        for (const [method, params] of calls) {
          const id = nextId++;
          results.push(await new Promise((res, rej) => { pending.set(id, { res, rej }); ws.send(JSON.stringify({ id, method, params })); }));
        }
        finish(null);
      } catch (e) { finish(e); }
    });
    ws.addEventListener('message', (ev) => {
      try {
        const msg = JSON.parse(String(ev.data)), p = pending.get(msg.id);
        if (!p) return; pending.delete(msg.id);
        msg.error ? p.rej(new Error(msg.error.message || 'CDP error')) : p.res(msg.result);
      } catch {}
    });
    ws.addEventListener('error', () => finish(new Error('CDP socket error')));
    ws.addEventListener('close', () => { if (!settled) finish(new Error('CDP closed early')); });
  });
}

const persistentScriptIds = new Map();
async function applyOnce(expr, remove = false, onlyNewTargets = false) {
  const port = readCdpPort();
  if (!port) return { ok: false, reason: 'no-port', count: 0 };
  let targets = [];
  try { targets = await listTargets(port); } catch (e) { return { ok: false, reason: e.message, count: 0 }; }
  if (!targets.length) return { ok: false, reason: 'no-targets', count: 0 };
  const liveIds = new Set(targets.map((t) => t.id));
  for (const id of Array.from(persistentScriptIds.keys())) if (!liveIds.has(id)) persistentScriptIds.delete(id);
  let okCount = 0;
  let lastVal = '';
  for (const t of targets) {
    if (!remove && onlyNewTargets && persistentScriptIds.has(t.id)) { okCount++; continue; }
    try {
      const calls = [], prevId = persistentScriptIds.get(t.id);
      if (prevId) calls.push(['Page.removeScriptToEvaluateOnNewDocument', { identifier: prevId }]);
      if (remove) {
        calls.push(['Runtime.evaluate', { expression: REMOVE_EXPR, returnByValue: true }]);
        const res = await cdpSend(t.webSocketDebuggerUrl, calls);
        lastVal = String(res[res.length - 1]?.result?.value || '');
        persistentScriptIds.delete(t.id);
      } else {
        calls.push(['Page.addScriptToEvaluateOnNewDocument', { source: expr }]);
        calls.push(['Runtime.evaluate', { expression: expr, returnByValue: true }]);
        const res = await cdpSend(t.webSocketDebuggerUrl, calls);
        const addIdx = prevId ? 1 : 0;
        if (res[addIdx]?.identifier) persistentScriptIds.set(t.id, res[addIdx].identifier);
        lastVal = String(res[addIdx + 1]?.result?.value || '');
      }
      okCount++;
    } catch {}
  }
  return { ok: okCount > 0, port, count: okCount, total: targets.length, val: lastVal };
}

function isPidAlive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try { process.kill(pid, 0); return true; } catch (e) { return e?.code === 'EPERM'; }
}
function acquireWatchLock() {
  try {
    if (fs.existsSync(LOCK_PATH)) {
      const pid = Number(fs.readFileSync(LOCK_PATH, 'utf8').trim());
      if (pid !== process.pid && isPidAlive(pid)) return null;
    }
    fs.writeFileSync(LOCK_PATH, String(process.pid), 'utf8');
    const release = () => { try { if (fs.existsSync(LOCK_PATH) && Number(fs.readFileSync(LOCK_PATH, 'utf8').trim()) === process.pid) fs.rmSync(LOCK_PATH, { force: true }); } catch {} };
    process.once('exit', release);
    return release;
  } catch { return () => {}; }
}

async function main() {
  const args = new Set(process.argv.slice(2));
  const cfg = loadConfig();
  if (args.has('--remove')) {
    const r = await applyOnce('', true);
    console.log(r.ok ? `[GeminiGlass] Removed (${r.count} window(s)).` : `[GeminiGlass] Nothing to remove (${r.reason}).`);
    return;
  }
  const uris = loadStaticBackdropDataUris(cfg.assetsDir);
  if (!uris['winter-dark'] && !uris['noel-dark']) {
    console.error(`[GeminiGlass] Missing static assets in ${cfg.assetsDir}`);
    process.exit(1);
  }
  let snowmanJs = '';
  if (cfg.snowToy) {
    const snowPath = path.join(__dirname, 'snowman.js');
    if (fs.existsSync(snowPath)) snowmanJs = fs.readFileSync(snowPath, 'utf8');
    else console.warn(`[GeminiGlass] snowToy enabled but missing ${snowPath}`);
  }
  const expr = buildInjectExpression(buildCss(cfg, uris), cfg, snowmanJs);
  if (!args.has('--watch')) {
    const r = await applyOnce(expr, false);
    if (r.ok) console.log(`[GeminiGlass] Applied to ${r.count}/${r.total} window(s) (port ${r.port}, ${r.val}).`);
    else { console.error(`[GeminiGlass] Not attached (${r.reason}).`); process.exit(1); }
    return;
  }
  const release = acquireWatchLock();
  if (!release) { console.log('[GeminiGlass] Watcher already running; exiting.'); return; }
  let appliedPort = null, busy = false;
  const trySync = async (force = false) => {
    if (busy) return; busy = true;
    try {
      const port = readCdpPort();
      if (!port) { appliedPort = null; persistentScriptIds.clear(); return; }
      if (appliedPort !== port) { persistentScriptIds.clear(); appliedPort = null; }
      const prev = persistentScriptIds.size;
      const r = await applyOnce(expr, false, !force && appliedPort === port);
      if (r.ok) {
        appliedPort = port;
        if (force || persistentScriptIds.size !== prev) logLine(`Synced (${r.count}/${r.total}, port ${port}, ${r.val}).`);
      } else if (force) logLine(`Sync pending on port ${port}: ${r.reason}`);
    } finally { busy = false; }
  };
  logLine('Watcher started.');
  for (let i = 0; i < 16; i++) { await trySync(true); if (appliedPort) break; await new Promise((r) => setTimeout(r, 500)); }
  const portDir = path.dirname(getActivePortFile());
  let watcher = null;
  try {
    if (fs.existsSync(portDir)) {
      watcher = fs.watch(portDir, { persistent: true }, (_ev, fn) => {
        if (!fn || String(fn).toLowerCase().includes('devtoolsactiveport')) setTimeout(() => trySync(true), 250).unref?.();
      });
      watcher.on('error', () => {});
    }
  } catch {}
  const interval = setInterval(() => { trySync(false); }, 15000);
  const stop = () => { clearInterval(interval); try { watcher?.close(); } catch {} release(); process.exit(0); };
  process.on('SIGINT', stop); process.on('SIGTERM', stop);
  await new Promise(() => {});
}

main().catch((e) => { console.error('[GeminiGlass] Error:', e.message); process.exit(1); });
