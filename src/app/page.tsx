import Link from 'next/link';
import InstallButton from './install-button';

export default function Landing() {
  return (
    <div className="hero">
      <svg className="bg" aria-hidden="true" viewBox="0 0 1440 800" preserveAspectRatio="xMidYMid slice">
        <g fill="none" stroke="#fff" strokeOpacity=".25" strokeWidth="2">
          <rect x="700" y="300" width="320" height="200" rx="14" /><path d="M660 520h400" />
          <rect x="1210" y="320" width="100" height="190" rx="18" />
          <path id="p" d="M1020 400C1100 300 1140 500 1210 420" strokeDasharray="6 8" />
        </g>
        {[0, 0.8, 1.6].map((b) => (
          <circle key={b} r="7" fill={b === 0.8 ? '#FCA5A5' : '#fff'}>
            <animateMotion dur="2.4s" repeatCount="indefinite" begin={`${b}s`}><mpath href="#p" /></animateMotion>
          </circle>
        ))}
      </svg>
      <div className="row" style={{ gap: 10, fontWeight: 700, fontSize: 20 }}>
        <img src="/icon.svg" alt="" width={32} height={32} />DropLink
      </div>
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: 20 }}>
        <h1>Drop it here. It lands there.</h1>
        <p>Send files, text and your clipboard between any phone and computer. No account needed..</p>
        <div><Link className="btn" href="/app">Open DropLink</Link></div>
      </div>
      <div className="row" style={{ gap: 24, fontSize: 14 }}>
        <Link href="/privacy">Privacy</Link><Link href="/terms">Terms</Link>
      </div>
      <InstallButton />
    </div>
  );
}
