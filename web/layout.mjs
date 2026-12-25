// Author-preview iframes may not inherit the phone UA or pointer capability.
// Recompute the compact viewport fallback on every resize so it is not sticky.
export function isMobileLayout(width,height,deviceHint=false,deviceType='unknown'){
 return Boolean(deviceHint||deviceType==='phone'||deviceType==='tablet'||(width<1100&&height<600));
}

// A landscape game viewport, except on portrait phones: forcing 16:9 there leaves the
// rotate hint as a 219px band between two black areas, so portrait keeps the native
// viewport shape and lets the engine fill the screen. Caps stay portrait-friendly.
export function stageMetrics(width,height,dpr=1,mobile=false){
 const w=Math.max(1,width),h=Math.max(1,height);
 const portrait=mobile&&h>w;
 const widePhone=mobile&&w/h>=16/9;
 const layoutWidth=portrait||widePhone?w:Math.min(w,h*16/9);
 const layoutHeight=portrait?h:widePhone?h:layoutWidth*9/16;
 const capWidth=mobile?1280:1920,capHeight=mobile?(portrait?1920:720):1080;
 const scale=Math.min(Math.max(1,dpr),mobile?1.5:2,capWidth/layoutWidth,capHeight/layoutHeight);
 return {width:layoutWidth,height:layoutHeight,pixelWidth:Math.max(1,Math.round(layoutWidth*scale)),pixelHeight:Math.max(1,Math.round(layoutHeight*scale))};
}
