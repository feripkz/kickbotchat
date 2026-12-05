const DESIGN_CSS = `
.connection-strip{
  background:linear-gradient(135deg,color-mix(in srgb,var(--panel-raised) 92%,var(--accent) 8%),var(--panel));
  box-shadow:0 16px 42px #00000018;
}
.platform-tabs button{transition:.2s ease}
.platform-tabs button:hover{transform:translateY(-1px)}
.channel-input{min-height:44px;background:var(--panel-raised)}
.connection-strip>.button{min-height:44px}
.card{border-radius:16px;box-shadow:0 18px 55px #00000020}
.card:hover{border-color:color-mix(in srgb,var(--line-strong) 70%,var(--accent) 30%)}
.now-playing{background:linear-gradient(135deg,var(--panel-raised),color-mix(in srgb,var(--accent) 5%,var(--panel)))}
.voice-choice,.toggle-row,.activity-row,.queued-messages>div{transition:.18s ease}
.voice-choice:hover{transform:translateY(-2px)}
.toast{border-radius:12px;box-shadow:0 18px 50px #00000045}
@media(max-width:680px){.connection-strip{border-radius:16px}.card{border-radius:14px}}
`;

if (!document.getElementById('kivoz-modern-design')) {
  const style = document.createElement('style');
  style.id = 'kivoz-modern-design';
  style.textContent = DESIGN_CSS;
  document.head.append(style);
}
