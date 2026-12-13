// Rounded top plates. Keep the face quiet behind riders, with a separate hue,
// silhouette and surface pattern for each tier at phone size.
const palettes = [
 ['#536cec','#374aca','#252b98','#c5e9ff'],
 ['#c491ff','#9e64ee','#6339ae','#ffddff'],
 ['#8aeaff','#52c7ed','#2584c3','#dcffff'],
 ['#a9f881','#5adb92','#229f75','#eefeba'],
 ['#ffec89','#ffbd50','#ec7847','#fffed2'],
];
function rock(x,y,s){
 return `<g transform="translate(${x} ${y}) scale(${s})">
 <path d="M-14 -4L-6 -13L7 -10L15 -2L11 9L0 14L-12 9Z" fill="#7045bb"/>
 <path d="M-14 -6L-6 -15L7 -12L15 -4L10 5L0 9L-12 5Z" fill="#d5abff"/>
 <path d="M-14 -6L-6 -15L7 -12L1 -6L-9 -2Z" fill="#f5d7ff"/>
 <path d="M1 -6L7 -12L15 -4L10 5L0 9Z" fill="#b080ef"/>
 <ellipse cx="-4" cy="1" rx="3.8" ry="2.7" fill="#9561d8"/>
 </g>`;
}
function plant(x,y,s){
 return `<g transform="translate(${x} ${y}) scale(${s})">
 <ellipse cy="8" rx="15" ry="5" fill="#288b68" opacity=".34"/>
 <path d="M0 8Q-8 -12 17 -15Q19 6 0 8" fill="#269669"/>
 <path d="M0 8Q-8 -12 17 -15Q8 -11 0 8" fill="#4cbc62"/>
 <path d="M1 9Q-16 10 -19 -8Q1 -11 1 9" fill="#33ad66"/>
 <path d="M1 9Q-16 10 -19 -8Q-9 -6 1 9" fill="#d3fa73"/>
 <path d="M0 9L9 -6" stroke="#85e963" stroke-width="2.5" stroke-linecap="round"/>
 </g>`;
}
function flower(x,y,s){
 return `<g transform="translate(${x} ${y}) scale(${s})">
 <path d="M0 12Q-20 22 -22 3Q-6 1 0 12Q4 0 20 0Q18 20 0 12" fill="#6bbc64"/>
 ${[0,72,144,216,288].map(a=>`<ellipse transform="rotate(${a})" cy="-9" rx="7" ry="9" fill="#fffce6"/>`).join('')}
 <circle r="7" fill="#ff8d43"/><circle r="5" cy="-1" fill="#ffcf48"/></g>`;
}
const faces=[
 `<g fill="#a2ceff"><path d="M42 23Q46 46 63 49Q46 52 42 75Q38 52 21 49Q38 46 42 23Z"/>
 <path d="M90 50Q92 66 105 69Q92 71 90 87Q88 71 75 69Q88 66 90 50Z"/>
 <circle cx="77" cy="28" r="4"/><circle cx="25" cy="81" r="3"/><circle cx="104" cy="38" r="2.5"/><circle cx="57" cy="87" r="2"/></g>`,
 rock(43,48,1.25)+rock(87,72,.9)+rock(88,31,.52)+rock(29,85,.41)+rock(68,23,.26),
 `<g fill="none" stroke="#299dd1" stroke-width="4" opacity=".44" stroke-linejoin="round">
 <path d="M64 28L89 42V71L64 85L39 71V42Z M39 42L17 30 M89 42L111 30 M64 85V103"/>
 </g><path d="M43 45L64 33L85 45" stroke="#c5f8ff" stroke-width="4" fill="none"/>
 <g fill="#d2fbff"><circle cx="23" cy="82" r="4"/><circle cx="105" cy="82" r="4"/></g>`,
 plant(40,46,1.05)+plant(85,85,.84)+plant(91,32,.55)+plant(30,85,.45),
 flower(43,45,1.08)+flower(88,78,.88)+flower(93,30,.5)+flower(32,87,.45)
];
export function terrainSvg(i){
 const [top,bottom,lip,shine]=palettes[i];
 return Buffer.from(`<svg width="320" height="320" viewBox="0 0 128 128" xmlns="http://www.w3.org/2000/svg">
 <defs><linearGradient id="face" x2="0" y2="1"><stop stop-color="${top}"/><stop offset="1" stop-color="${bottom}"/></linearGradient></defs>
 <rect width="128" height="128" rx="21" fill="#151956"/>
 <rect x="1" y="1" width="126" height="124" rx="20" fill="${lip}"/>
 <rect x="1" y="1" width="126" height="115" rx="20" fill="url(#face)"/>
 <path d="M5 48V23Q5 5 23 5H105Q123 5 123 23V50" stroke="${shine}" opacity=".58" fill="none" stroke-width="6"/>
 <path d="M10 23Q11 11 27 11" stroke="#fff" stroke-width="5" stroke-linecap="round" opacity=".64" fill="none"/>
 <path d="M11 96Q13 110 31 110H97Q115 110 117 96" stroke="${shine}" stroke-width="4" opacity=".2" fill="none"/>
 ${faces[i]}</svg>`);
}
