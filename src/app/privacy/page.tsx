import Link from 'next/link';
export default function Page() {
  return (
    <main className="wrap">
      <Link href="/">Back</Link>
      <h1>Privacy</h1>
      <p className="muted">Draft. Replace with reviewed text before launch. Last updated: [DATE].</p>
      <p className="muted">[Describe what data is collected, how files are handled, and that files are deleted after 24 hours.]</p>
      <p className="muted">[YOUR COMPANY NAME], [CONTACT EMAIL]</p>
    </main>
  );
}
