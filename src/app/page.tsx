import Link from 'next/link';
import InstallButton from './install-button';

export default function Landing() {
  return (
    <div className="hero">
      <div className="hero-header row">
        <img src="/dropin-icon.svg" alt="" width={32} height={32} />dropin
      </div>
      <main className="hero-main">
        <div className="hero-copy">
          <h1>Drop it here. It lands there.</h1>
          <p>Send files, text and your clipboard between any phone and computer. No account needed.</p>
          <div><Link className="btn" href="/app">Open dropin</Link></div>
        </div>
        <svg className="transfer-art" viewBox="0 0 680 420" role="img" aria-labelledby="transfer-title">
          <title id="transfer-title">Animated transfer from a computer to a phone</title>
          <defs>
            <linearGradient id="screen-fill" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="#fff" stopOpacity=".16" />
              <stop offset="1" stopColor="#fff" stopOpacity=".04" />
            </linearGradient>
          </defs>
          <rect x="20" y="20" width="640" height="380" rx="32" fill="#fff" fillOpacity=".04" stroke="#fff" strokeOpacity=".12" />
          <g fill="none" stroke="#fff" strokeLinecap="round" strokeLinejoin="round" strokeWidth="4">
            <rect x="74" y="102" width="258" height="174" rx="14" fill="url(#screen-fill)" strokeOpacity=".8" />
            <path d="M188 277v28m-46 12h138l-14-12h-110z" fill="#fff" fillOpacity=".12" strokeOpacity=".7" />
            <rect x="478" y="100" width="112" height="224" rx="22" fill="url(#screen-fill)" strokeOpacity=".8" />
            <path d="M522 118h24m-10 188h-4" strokeOpacity=".8" />
            <path d="M332 194c46-66 96 66 146 0" strokeDasharray="8 12" strokeOpacity=".55" />
          </g>
          <g className="transfer-motion">
            {[0, 0.8, 1.6].map((delay) => (
              <circle key={delay} r="8" fill={delay === 0.8 ? '#FCA5A5' : '#fff'}>
                <animateMotion dur="2.4s" repeatCount="indefinite" begin={`${delay}s`}>
                  <mpath href="#transfer-path" />
                </animateMotion>
              </circle>
            ))}
          </g>
          <path id="transfer-path" d="M332 194c46-66 96 66 146 0" fill="none" />
          <circle className="transfer-static" cx="406" cy="194" r="8" fill="#FCA5A5" />
        </svg>
      </main>
      <nav className="hero-footer row" aria-label="Footer">
        <Link href="/privacy">Privacy</Link><Link href="/terms">Terms</Link>
      </nav>
      <InstallButton />
    </div>
  );
}
