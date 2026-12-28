/* Bruker fargene fra hus/stil.css når de finnes, ellers tilsvarende verdier. */
export const STIL = `
.h3d{--f:var(--surface,#fff);--i:var(--ink,#17202b);--i2:var(--ink-2,#465262);--l:var(--line-strong,#b2bbc6);--a:var(--accent,#1d4f91);--v:var(--warn,#8f5b00);
position:relative;width:100%;height:100%;min-height:300px;overflow:hidden;border-radius:inherit;background:radial-gradient(120% 90% at 50% 35%,#fbfaf8 0,#e9ebec 60%,#d8dcdf 100%);color:var(--i);font:14px/1.35 var(--font-body,system-ui,-apple-system,"Segoe UI",sans-serif);isolation:isolate}
.h3d[data-tema=mork]{--f:var(--surface,#1a2029);--i:var(--ink,#e8ecf1);--i2:var(--ink-2,#b3bcc8);--l:var(--line-strong,#4a5665);--a:var(--accent,#82b3f2);--v:var(--warn,#f0b84e);background:radial-gradient(120% 90% at 50% 35%,#2a313b 0,#1a1f27 60%,#12161c 100%)}
.h3d *{box-sizing:border-box}.h3d [hidden]{display:none!important}
.h3d-flate{position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none;cursor:grab;-webkit-tap-highlight-color:transparent;user-select:none;-webkit-user-select:none}
.h3d-flate:active{cursor:grabbing}.h3d-flate{outline:0}.h3d-flate.tast:focus{outline:2px solid var(--a);outline-offset:-3px}
.h3d-navn{position:absolute;inset:0;pointer-events:none;overflow:hidden;transition:opacity .2s}.h3d-navn.borte{opacity:0;transition:none}
.h3d-rom,.h3d-kort,.h3d-tid{position:absolute;left:0;top:0;margin:0;will-change:transform;white-space:nowrap;text-align:center}
.h3d-rom{display:block;padding:1px 6px;border:0;border-radius:5px;background:none;color:#1c2024;font:inherit;pointer-events:none;text-shadow:0 0 3px rgba(255,250,240,.95),0 0 8px rgba(255,250,240,.8),0 0 1px rgba(255,250,240,1)}
.h3d-rom b{display:block;font:600 16px/1.15 var(--font-display,"Barlow Semi Condensed","Arial Narrow",system-ui,sans-serif);letter-spacing:.01em}
.h3d-rom span,.h3d-rom i{display:block;font-size:12px;line-height:1.25;color:#3c434b;font-style:normal}.h3d-rom i{color:#7a4a00;font-weight:600;font-size:11px}
.liten .h3d-rom i{display:none}.h3d-etasje b{font-size:14px;color:var(--i)}.h3d-rom.h3d-etasje{pointer-events:auto;cursor:pointer;min-height:32px;padding:3px 9px;border-radius:7px;background:var(--f);text-shadow:none;box-shadow:0 1px 3px rgba(0,0,0,.2)}.h3d-rom.dempet{opacity:.5}.h3d-rom.hull span{font-style:italic}.h3d-rom[aria-pressed=true]{background:var(--a);text-shadow:none}.h3d-rom[aria-pressed=true] *{color:var(--accent-ink,#fff)}
.h3d[data-tema=mork] .h3d-rom[aria-pressed=true] *{color:var(--accent-ink,#0b1522)}
.h3d-rom.trang{padding:0 5px;background:rgba(255,253,248,.88);text-shadow:none;box-shadow:0 1px 2px rgba(0,0,0,.25)}.h3d-rom.trang b{font-size:13px;line-height:18px}.h3d-rom.trang b{display:inline}.h3d-rom.trang span{display:none}.h3d .h3d-rom.trang i{display:inline;font-size:0}.h3d-rom.trang i::after{content:attr(data-n);margin-left:5px;padding:0 5px;border:1.5px dashed #626a75;border-radius:9px;background:#fff;color:#3c434b;font-size:11px;font-weight:700}
.h3d-rom span.grader{font-size:15px;font-weight:700;color:inherit}.h3d-rom.trang span.grader{display:inline;margin-left:4px;font-size:12px}
.h3d-rom.trang.brytes{white-space:normal;padding:0 2px;background:none;box-shadow:none;text-shadow:0 0 3px rgba(255,250,240,.95),0 0 8px rgba(255,250,240,.8)}.h3d-rom.trang.brytes b{font-size:12px;line-height:13px}.h3d[data-natt='1'] .h3d-rom.trang.brytes{text-shadow:0 0 3px rgba(10,16,32,.95),0 0 9px rgba(10,16,32,.8)}.h3d[data-natt='1'] .h3d-rom.trang.brytes b{color:#f6f1e4}
.h3d .h3d-rom.trang.brytes i{display:block;line-height:16px}.h3d .h3d-rom.trang.brytes i::after{margin-left:0;display:inline-block;line-height:14px}.h3d .h3d-rom.trang.brytes span.grader{display:block;margin:0;line-height:14px}
.h3d-rom span.tilstand,.h3d .h3d-rom.trang.brytes span.tilstand{font-size:12.5px;line-height:15px}
.h3d-lampe{position:absolute;left:0;top:0;width:44px;height:44px;margin:0;padding:0;border:0;background:none;cursor:pointer;pointer-events:auto;will-change:transform}.h3d-lampe svg{display:block;width:32px;height:32px;margin:6px;box-sizing:border-box;padding:5px;border-radius:50%;background:rgba(20,26,40,.86);color:#c3ccda;box-shadow:0 0 0 1.5px rgba(255,255,255,.35)}.h3d-lampe[aria-pressed=true] svg{background:#ffd98a;color:#5a3a00;box-shadow:0 0 0 1.5px #fff,0 0 16px 5px rgba(255,205,120,.6)}.h3d-lampe.skjult{opacity:0;pointer-events:none}
.h3d-hvor label{display:flex;align-items:center;gap:8px;min-width:0}.h3d-lysknapp{height:36px;margin:0;padding:0 10px;border:0;border-radius:6px;background:rgba(127,127,127,.18);color:inherit;font:inherit;font-weight:600;cursor:pointer}.h3d-lysknapp[aria-pressed=true]{background:#ffd98a;color:#4a3000}.h3d-lysknapp[hidden]{display:none}
.h3d-rom:focus-visible{outline:2px solid var(--a);outline-offset:2px;background:rgba(255,255,255,.75)}
.h3d-rom.skjult,.h3d-tid.skjult{opacity:0}.h3d-rom.skjult:focus-visible{opacity:1}
.h3d[data-natt='1'] .h3d-rom:not(.trang):not(.h3d-etasje):not([aria-pressed=true]) *{color:#f6f1e4}.h3d[data-natt='1'] .h3d-rom:not(.trang):not(.h3d-etasje){text-shadow:0 0 2px #0a1020,0 0 4px rgba(10,16,32,.95),0 0 10px rgba(10,16,32,.9),0 1px 14px rgba(10,16,32,.8)}
.h3d-tid{padding:0 4px;border-radius:4px;background:var(--f);font-size:11px;font-weight:600;color:var(--v);opacity:.9}
.h3d-kort{padding:7px 11px;border-radius:7px;background:var(--f);box-shadow:0 1px 2px rgba(0,0,0,.2),0 6px 18px rgba(0,0,0,.2);z-index:2;max-width:260px}
.h3d-prikk{display:inline-block;width:9px;height:9px;border-radius:50%;margin-right:4px}.h3d-kort b{display:block;overflow:hidden;text-overflow:ellipsis}.h3d-kort span{display:block;font-size:12.5px;color:var(--i2);overflow:hidden;text-overflow:ellipsis}.h3d-kort em{font-style:normal;font-weight:600}.h3d .varsel{color:var(--v);font-weight:600}
.h3d-melding{position:absolute;left:50%;top:calc(12px + var(--topp,0px));transform:translateX(-50%);margin:0;width:max-content;max-width:calc(100% - 24px);padding:7px 13px;border-radius:8px;background:var(--f);box-shadow:0 1px 3px rgba(0,0,0,.22);font-size:13.5px;text-align:center;pointer-events:none;text-wrap:balance}
.h3d-om{position:absolute;left:12px;bottom:calc(12px + var(--bunn,0px));max-width:min(340px,calc(100% - 24px));border-radius:8px;background:var(--f);box-shadow:0 1px 3px rgba(0,0,0,.22);font-size:13px;z-index:3}
.h3d-om summary{padding:9px 13px;cursor:pointer;color:var(--i2);font-weight:500;border-radius:8px;min-height:36px}.h3d-om summary:focus-visible,.h3d button:focus-visible{outline:2px solid var(--a);outline-offset:1px}
.h3d-om-inn{padding:0 13px 11px;max-height:min(300px,45vh);overflow:auto}.h3d-om h3{margin:6px 0 3px;font:600 13px/1.3 inherit;font-size:13px}.h3d-om ul{margin:0;padding:0 0 0 17px}.h3d-om li{margin:3px 0;color:var(--i2)}
.h3d-om li button{padding:3px 0;border:0;background:none;font:inherit;font-weight:600;color:var(--a);cursor:pointer;text-decoration:underline;text-underline-offset:2px}
.h3d-tilbake{position:absolute;right:12px;bottom:calc(12px + var(--bunn,0px));min-height:36px;padding:0 13px;border:0;border-radius:8px;background:var(--f);color:var(--i);box-shadow:0 1px 3px rgba(0,0,0,.22);font:inherit;font-size:13px;font-weight:500;cursor:pointer}
.h3d-vipp{position:absolute;left:50%;top:calc(12px + var(--topp,0px));transform:translateX(-50%);display:flex;align-items:center;gap:10px;padding:0 14px;height:44px;width:max-content;border-radius:8px;background:var(--f);box-shadow:0 1px 3px rgba(0,0,0,.22);font-size:13.5px;font-weight:600;color:var(--i2)}
.h3d-hvor{position:absolute;left:50%;top:calc(12px + var(--topp,0px));transform:translateX(-50%);display:flex;align-items:center;gap:8px;padding:0 6px 0 14px;height:44px;width:max-content;max-width:calc(100% - 24px);border-radius:8px;background:var(--f);box-shadow:0 1px 3px rgba(0,0,0,.22);font-size:13.5px;color:var(--i2);white-space:nowrap}
.h3d-hvor select{height:36px;min-width:0;max-width:52vw;padding:0 6px;border:0;border-radius:6px;background:none;color:inherit;font:inherit;font-size:16px;font-weight:600}
.h3d-hvor option{background:var(--f)}
.h3d-vipp[hidden],.h3d-hvor[hidden]{display:none}
.h3d-vipp input{width:min(190px,38vw);height:44px;margin:0;padding:0;border:0;background:none;accent-color:var(--a);touch-action:none}
.h3d.lav .h3d-vipp{left:auto;right:8px;top:8px;transform:none;padding:0 10px;gap:8px;font-size:12.5px}.h3d.lav .h3d-vipp input{width:78px}
.h3d:is([data-ferd=kart],[data-ferd=gaa]) .h3d-melding{top:calc(64px + var(--topp,0px))}
.h3d-om[open]~.h3d-tilbake{z-index:1}
.h3d-tomt{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:min(380px,calc(100% - 32px));padding:18px 22px;border-radius:10px;background:var(--f);box-shadow:0 2px 6px rgba(0,0,0,.12),0 14px 40px rgba(0,0,0,.2);text-align:center;pointer-events:none}
.h3d-tomt h2{margin:0 0 6px;font:700 21px/1.2 var(--font-display,"Barlow Semi Condensed","Arial Narrow",system-ui,sans-serif)}.h3d-tomt p{margin:0;text-wrap:pretty}.h3d-tomt .svak{margin-top:9px;font-size:13px;color:var(--i2)}
@media (max-width:480px){.h3d-rom b{font-size:14.5px}.h3d-rom.trang b{font-size:12px;line-height:16px}.h3d-rom span{font-size:11.5px}.h3d-om{max-width:calc(100% - 24px)}}
@media (prefers-reduced-motion:reduce){.h3d-navn{transition:none}}`;
