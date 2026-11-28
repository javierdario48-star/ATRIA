// Original editable civilian sprite, deliberately separate from medical
// wardrobe. Same sprite compositor, depth/shadow and coordinate system.
const art=`<svg xmlns="http://www.w3.org/2000/svg" width="112" height="154" viewBox="0 0 112 154">
<defs>
<linearGradient id="coat" x1="0" y1="0" x2=".9" y2="1"><stop stop-color="#b2aa82"/><stop offset=".48" stop-color="#787e55"/><stop offset="1" stop-color="#3b4b3b"/></linearGradient>
<linearGradient id="jeans" x1="0" y1="0" x2=".8" y2="1"><stop stop-color="#718797"/><stop offset="1" stop-color="#344655"/></linearGradient>
<radialGradient id="skin" cx=".3" cy=".24" r=".85"><stop stop-color="#ffddba"/><stop offset=".65" stop-color="#deb08c"/><stop offset="1" stop-color="#a66f56"/></radialGradient>
<linearGradient id="hair" x1="0" y1="0" x2=".7" y2="1"><stop stop-color="#65564a"/><stop offset="1" stop-color="#322e2c"/></linearGradient>
</defs>
<g stroke="#333b40" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round">
<path fill="url(#jeans)" d="M36 99q19 6 40 0l-2 22-6 22-14-1 0-21-5 1-4 21-15-2 2-25z"/>
<path fill="#79604c" d="M30 137q9 4 15 1l3 8q-1 5-16 4l-10-2 1-5zM54 139q8 3 15-1l7 6 0 5q-12 5-25 0l1-6z"/>
<path fill="none" stroke="#9fa9a4" stroke-width="1.3" d="m30 143 11 1m15 1 11-1"/>
<path fill="url(#coat)" d="M38 60Q23 62 18 77l2 22 13 1 4-13-1 17q22 10 42 0l-1-21 7 16 12-4-4-22Q86 63 73 60z"/>
<path fill="#454c3c" d="M37 67l18 16 18-16-6-7-12 7-12-7z"/>
<path fill="#d5c5a9" d="m43 67 12 12 12-12-5 24H48z"/>
<path fill="url(#skin)" d="M20 94q8-4 13 3l0 9q-3 8-9 4l-5-9zM84 94l11-3 4 8q0 8-7 10l-7-4z"/>
<path fill="none" stroke="#c1b78d" stroke-width="1.4" d="M26 77l2 12M83 73l4 14M42 99q15 6 29 0"/>
<path fill="none" stroke="#4e5944" stroke-width="1.7" d="M55 83v21m-16-11 9-2m15 0 9 2"/>
<path fill="url(#skin)" d="M43 54l1 12 11 8 12-8-2-13z"/>
<path fill="url(#skin)" d="M28 32q-7-4-8 7 1 8 8 8l5 11q14 14 29 9 15-4 23-20 8 2 10-7 1-8-7-8L82 18 44 13z"/>
<path fill="url(#hair)" d="M25 38Q14 18 29 9 44-2 65 6 89 7 94 28l-6 17-7-14-6-11q-10 10-31 11l-11 10-3 11z"/>
<path fill="none" stroke="#817164" stroke-width="1.9" d="M27 23q16-16 36-11m-27 12q17-9 35-8m4 3q9 6 12 15"/>
<path fill="none" stroke="#765746" stroke-width="2" d="M37 38q5-3 10-1m15 0q6-1 10 2"/>
<ellipse fill="#343238" stroke="none" cx="42" cy="43" rx="3.5" ry="4.7"/><ellipse fill="#343238" stroke="none" cx="66" cy="43" rx="3.5" ry="4.7"/>
<circle fill="#fff1d7" stroke="none" cx="41" cy="41.5" r="1.1"/><circle fill="#fff1d7" stroke="none" cx="65" cy="41.5" r="1.1"/>
<path fill="none" stroke="#af795e" stroke-width="1.6" d="m54 44-2 7 4 1m-8 7q7 3 13-1"/>
<path fill="none" stroke="#bda18a" stroke-width="1.1" d="m33 50 5 2m33 0 5-2"/>
</g></svg>`;
export const civilianSpriteUrl='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(art);
