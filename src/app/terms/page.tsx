import Link from 'next/link';
export default function Page() {
  return (
    <main className="wrap">
      <Link href="/">Back</Link>
      <h1>Terms</h1>
      <p className="muted">Draft. Replace with reviewed text before launch. Last updated: [DATE].</p>
      <p className="muted">[Describe acceptable use, session limits, file size limits and liability.]</p>
      <p className="muted">[YOUR COMPANY NAME], [CONTACT EMAIL]</p>
    </main>
  );
}
