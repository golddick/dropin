const BASE = process.env.DROPAPHI_URL ?? 'https://dropaphi.xyz';

export async function uploadToDropaphi(file: { name: string; type: string; bytes: Buffer }) {
  const res = await fetch(`${BASE}/api/v1/files/upload`, {
    method: 'POST',
    headers: { 'DROP-API-Key': process.env.DROPAPHI_API_KEY!, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: file.name,
      type: file.type,
      data: file.bytes.toString('base64'),
      metadata: { visibility: process.env.DROPAPHI_VISIBILITY ?? 'PUBLIC' },
    }),
  });
  if (!res.ok) throw new Error(`DropAphi upload failed (${res.status})`);
  const json = await res.json();
  // The response shape was not confirmed. Adjust these field names to match your DropAphi response.
  const d = json.data ?? json;
  const url = d.url ?? d.publicUrl ?? d.fileUrl;
  const id = d.id ?? d.fileId ?? d.key ?? null;
  if (!url) throw new Error('DropAphi response had no file URL. Check src/lib/dropaphi.ts');
  return { url: String(url), id: id ? String(id) : null };
}

/** Returns true if deleted, false if it failed, null if deletion is not configured. */
export async function deleteFromDropaphi(id: string): Promise<boolean | null> {
  const path = process.env.DROPAPHI_DELETE_PATH;
  if (!path) return null;
  const res = await fetch(`${BASE}${path.replace('{id}', encodeURIComponent(id))}`, {
    method: 'DELETE',
    headers: { 'DROP-API-Key': process.env.DROPAPHI_API_KEY! },
  });
  return res.ok || res.status === 404;
}
