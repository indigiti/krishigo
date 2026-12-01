export default function PlantArtwork({ small = false }: { small?: boolean }) {
  return <svg className={small ? 'plant-svg small' : 'plant-svg'} viewBox="0 0 560 480" role="img" aria-label="Stylized healthy green crop plant">
    <defs>
      <linearGradient id="leafA" x1="0" x2="1" y1="0" y2="1"><stop stopColor="#e6f3a2"/><stop offset=".5" stopColor="#a9d971"/><stop offset="1" stopColor="#4c9e65"/></linearGradient>
      <linearGradient id="leafB" x1="0" x2="1" y1="0" y2="1"><stop stopColor="#6cbe72"/><stop offset="1" stopColor="#135d3e"/></linearGradient>
      <linearGradient id="leafC" x1="0" x2="1"><stop stopColor="#d3e999"/><stop offset="1" stopColor="#699d49"/></linearGradient>
      <linearGradient id="pot" x1="0" x2="1"><stop stopColor="#efdfb5"/><stop offset="1" stopColor="#bc9a65"/></linearGradient>
      <filter id="shadow"><feDropShadow dx="0" dy="15" stdDeviation="12" floodOpacity=".23"/></filter>
    </defs>
    <circle cx="292" cy="242" r="205" fill="none" stroke="#c5edaa" strokeOpacity=".25" strokeWidth="1"/>
    <circle cx="292" cy="242" r="152" fill="none" stroke="#c5edaa" strokeOpacity=".23" strokeWidth="1"/>
    <path d="M286 400C283 320 278 223 293 117M289 302C229 254 210 210 185 177M289 258C351 220 369 170 387 144M288 345C340 304 367 299 406 286" fill="none" stroke="#91be79" strokeWidth="12" strokeLinecap="round"/>
    <path d="M280 293C160 288 113 199 143 121C253 118 305 218 280 293Z" fill="url(#leafA)" stroke="#d6eda3" strokeWidth="2"/>
    <path d="M281 291C239 220 199 167 151 132M247 236l-68-13M225 206l4-53" fill="none" stroke="#457e43" strokeOpacity=".5" strokeWidth="3"/>
    <path d="M301 247C287 137 341 67 444 74C461 162 394 239 301 247Z" fill="url(#leafB)" stroke="#93cc83" strokeWidth="2"/>
    <path d="M306 243C339 168 394 110 435 81M362 170l53 1M373 153l-8-50" fill="none" stroke="#d0edaf" strokeOpacity=".65" strokeWidth="3"/>
    <path d="M287 184C231 118 251 55 306 22C377 75 359 147 287 184Z" fill="url(#leafC)" stroke="#d0e69c" strokeWidth="2"/>
    <path d="M289 178C300 119 304 79 307 32M302 115l32-32M295 130l-24-36" fill="none" stroke="#5b8c50" strokeOpacity=".62" strokeWidth="3"/>
    <path d="M296 349C326 278 404 252 477 289C455 379 371 404 296 349Z" fill="url(#leafA)" stroke="#d6eda3" strokeWidth="2"/>
    <path d="M300 350c56-37 118-53 169-58M390 318l19 38" fill="none" stroke="#457e43" strokeOpacity=".56" strokeWidth="3"/>
    <ellipse cx="288" cy="399" rx="93" ry="21" fill="#153a29" opacity=".32"/>
    <path d="M208 384h167l-21 73H232Z" fill="url(#pot)" filter="url(#shadow)"/>
    <ellipse cx="291" cy="383" rx="83" ry="17" fill="#efdca9"/>
    <ellipse cx="291" cy="382" rx="70" ry="11" fill="#54482e"/>
    <circle cx="461" cy="145" r="6" fill="#ddffa6"/><circle cx="461" cy="145" r="15" fill="none" stroke="#ddffa6" strokeOpacity=".7"/>
    <circle cx="137" cy="299" r="5" fill="#ddffa6"/><circle cx="137" cy="299" r="14" fill="none" stroke="#ddffa6" strokeOpacity=".6"/>
  </svg>;
}
