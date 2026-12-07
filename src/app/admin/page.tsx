'use client';

import Link from 'next/link';
import { useEffect, useState, type FormEvent } from 'react';

const events = [
  { slug: 'tech-talk', title: 'Tech Talk', type: 'individual' },
  { slug: 'debugging-war', title: 'Debugging War', type: 'individual' },
  { slug: 'tech-debate', title: 'Tech Debate', type: 'group' },
  { slug: 'startup-pitch-battle', title: 'StartUp Pitch Battle', type: 'group' },
] as const;

type Member = { name: string; className: string };
type Winner = {
  id: string; eventSlug: string; position: number; name: string | null;
  className: string | null; teamName: string | null; members: Member[]; prize: string;
};

export default function Admin() {
  const [auth, setAuth] = useState(false);
  const [checking, setChecking] = useState(true);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [items, setItems] = useState<Winner[]>([]);
  const [releaseAt, setReleaseAt] = useState('');
  const [eventSlug, setEventSlug] = useState('tech-talk');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const selectedEvent = events.find(e => e.slug === eventSlug)!;

  async function load() {
    const me = await fetch('/api/auth/me').then(r => r.json());
    setAuth(me.authenticated);
    if (me.authenticated) {
      const [w, s] = await Promise.all([
        fetch('/api/admin/winners').then(r => r.json()),
        fetch('/api/admin/release').then(r => r.json()),
      ]);
      setItems(w.winners || []);
      setReleaseAt(s.releaseAt ? new Date(s.releaseAt).toISOString().slice(0, 16) : '');
    }
    setChecking(false);
  }

  useEffect(() => { load().catch(() => setChecking(false)); }, []);

  async function login(e: FormEvent) {
    e.preventDefault(); setBusy(true);
    const r = await fetch('/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password }) });
    const d = await r.json();
    if (!r.ok) setMessage(d.error); else await load();
    setBusy(false);
  }

  async function schedule(e: FormEvent) {
    e.preventDefault(); setBusy(true);
    const r = await fetch('/api/admin/release', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ releaseAt: releaseAt ? new Date(releaseAt).toISOString() : null }) });
    const d = await r.json();
    setMessage(r.ok ? 'Global reveal schedule saved.' : d.error);
    setBusy(false);
  }

  async function add(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); setBusy(true);
    const form = e.currentTarget;
    const r = await fetch('/api/admin/winners', { method: 'POST', body: new FormData(form) });
    const d = await r.json();
    if (r.ok) {
      setItems(v => [...v.filter(x => !(x.eventSlug === d.winner.eventSlug && x.position === d.winner.position)), d.winner]);
      setMessage('Saved privately until announcement.');
      form.reset();
      setEventSlug('tech-talk');
    } else setMessage(d.error || 'Unable to save result.');
    setBusy(false);
  }

  async function remove(id: string) {
    if (!confirm('Delete this result?')) return;
    const r = await fetch('/api/admin/winners/' + id, { method: 'DELETE' });
    if (r.ok) setItems(v => v.filter(x => x.id !== id));
  }

  if (checking) return <main className="p-10">Loading…</main>;

  if (!auth) return (
    <main className="flex min-h-screen items-center justify-center px-5">
      <form onSubmit={login} className="w-full max-w-md rounded-3xl border border-white/10 bg-white/[.04] p-8">
        <Link href="/" className="text-xs tracking-widest text-amber-300">TECKTREK&apos;26</Link>
        <h1 className="my-5 text-3xl font-black">Admin login</h1>
        <label className="block text-sm">Email<input required type="email" value={email} onChange={e => setEmail(e.target.value)} className="mt-2 w-full rounded-xl bg-slate-950 p-3" /></label>
        <label className="mt-4 block text-sm">Password<input required type="password" value={password} onChange={e => setPassword(e.target.value)} className="mt-2 w-full rounded-xl bg-slate-950 p-3" /></label>
        <button className="mt-6 w-full rounded-xl bg-amber-300 p-3 font-bold text-slate-950">{busy ? 'Please wait' : 'Sign in'}</button>
        <p className="mt-3 text-sm text-rose-300">{message}</p>
      </form>
    </main>
  );

  return (
    <main className="mx-auto min-h-screen max-w-5xl px-5 py-10">
      <header className="flex justify-between"><div><Link href="/" className="text-xs tracking-widest text-amber-300">TECKTREK&apos;26</Link><h1 className="mt-2 text-3xl font-black">Results control room</h1></div><button onClick={async () => { await fetch('/api/auth/logout', { method: 'POST' }); setAuth(false); }}>Log out</button></header>

      <section className="mt-8 rounded-2xl border border-amber-300/20 p-6">
        <h2 className="text-xl font-bold">Global reveal timer</h2>
        <p className="my-2 text-sm text-slate-400">Clear the date to keep all results locked.</p>
        <form onSubmit={schedule} className="flex flex-wrap gap-3"><input type="datetime-local" value={releaseAt} onChange={e => setReleaseAt(e.target.value)} className="rounded-xl bg-slate-950 p-3" /><button disabled={busy} className="rounded-xl bg-amber-300 px-5 font-bold text-slate-950">Save schedule</button></form>
      </section>

      <section className="mt-8 rounded-2xl border border-white/10 p-6">
        <h2 className="text-xl font-bold">Add competition result</h2>
        <form onSubmit={add} className="mt-5 grid gap-4 md:grid-cols-2">
          <label>Event<select name="eventSlug" value={eventSlug} onChange={e => setEventSlug(e.target.value)} className="mt-2 w-full rounded-xl bg-slate-950 p-3">{events.map(e => <option key={e.slug} value={e.slug}>{e.title} — {e.type === 'group' ? '3-member team' : 'individual'}</option>)}</select></label>
          <label>Position<select name="position" className="mt-2 w-full rounded-xl bg-slate-950 p-3">{[1, 2, 3].map(p => <option key={p} value={p}>{p === 1 ? '1st' : p === 2 ? '2nd' : '3rd'} place</option>)}</select></label>

          {selectedEvent.type === 'individual' ? <>
            <label>Student name<input name="name" required className="mt-2 w-full rounded-xl bg-slate-950 p-3" /></label>
            <label>Class<input name="className" required placeholder="II BCA A" className="mt-2 w-full rounded-xl bg-slate-950 p-3" /></label>
          </> : <>
            <label className="md:col-span-2">Team name<input name="teamName" required className="mt-2 w-full rounded-xl bg-slate-950 p-3" /></label>
            {[1, 2, 3].map(n => <div key={n} className="rounded-xl border border-white/10 p-4 md:col-span-2"><h3 className="mb-3 font-semibold">Team member {n}</h3><div className="grid gap-3 md:grid-cols-2"><label>Name<input name={'member' + n + 'Name'} required className="mt-2 w-full rounded-xl bg-slate-950 p-3" /></label><label>Class<input name={'member' + n + 'Class'} required placeholder="II BCA A" className="mt-2 w-full rounded-xl bg-slate-950 p-3" /></label><label className="md:col-span-2">Member {n} photograph<input name={'member' + n + 'Photo'} type="file" required accept="image/jpeg,image/png,image/webp" className="mt-2 w-full" /></label></div></div>)}
          </>}

          <label>Prize<input name="prize" required placeholder="₹5,000" className="mt-2 w-full rounded-xl bg-slate-950 p-3" /></label>
          {selectedEvent.type === 'individual' && <label>Student photograph<input name="photo" type="file" required accept="image/jpeg,image/png,image/webp" className="mt-2 w-full" /></label>}
          <button disabled={busy} className="rounded-xl bg-amber-300 p-3 font-bold text-slate-950 md:col-span-2">{busy ? 'Saving…' : 'Save result'}</button>
        </form>
      </section>

      <section className="mt-8">
        <h2 className="text-xl font-bold">Saved results ({items.length})</h2>
        {items.map(w => <div key={w.id} className="mt-3 flex items-center justify-between gap-4 rounded-xl border border-white/10 p-4"><div><p className="font-semibold">{w.teamName || w.name} · {w.position}{w.position === 1 ? 'st' : w.position === 2 ? 'nd' : 'rd'} · {w.prize}</p><p className="text-sm text-slate-400">{w.teamName ? (w.members || []).map(m => m.name).join(', ') : w.className}</p></div><button onClick={() => remove(w.id)} className="text-rose-300">Delete</button></div>)}
      </section>
      <p className="mt-6 text-sm text-amber-200">{message}</p>
    </main>
  );
}
