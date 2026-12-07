'use client';

import { useEffect, useState } from 'react';

const events = [
  ['tech-talk', 'Tech Talk'],
  ['debugging-war', 'Debugging War'],
  ['tech-debate', 'Tech Debate'],
  ['startup-pitch-battle', 'StartUp Pitch Battle'],
] as const;

type Member = { name: string; className: string; photoUrl?: string };
type Winner = {
  id: string; eventSlug: string; position: number; name: string | null;
  className: string | null; teamName: string | null; members: Member[];
  prize: string; photoUrl: string;
};

export default function Home() {
  const [at, setAt] = useState<string | null>(null);
  const [offset, setOffset] = useState(0);
  const [released, setReleased] = useState(false);
  const [winners, setWinners] = useState<Winner[]>([]);
  const [error, setError] = useState('');
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    let live = true;
    const poll = async () => {
      try {
        const r = await fetch('/api/release-status', { cache: 'no-store' });
        const d = await r.json();
        if (!live) return;
        setAt(d.releaseAt); setOffset(new Date(d.serverTime).getTime() - Date.now()); setReleased(d.released);
        if (d.released) {
          const x = await fetch('/api/results', { cache: 'no-store' });
          if (x.ok) setWinners((await x.json()).winners);
        }
        setError('');
      } catch {
        if (live) setError('Unable to check announcement status.');
      }
    };
    poll();
    const pollId = setInterval(poll, 5000);
    const clockId = setInterval(() => setNow(Date.now()), 1000);
    return () => { live = false; clearInterval(pollId); clearInterval(clockId); };
  }, []);

  const left = at ? Math.max(0, new Date(at).getTime() - (now + offset)) : null;
  const units = left === null ? ['--', '--', '--', '--'] : [
    String(Math.floor(left / 86400000)),
    String(Math.floor(left % 86400000 / 3600000)).padStart(2, '0'),
    String(Math.floor(left % 3600000 / 60000)).padStart(2, '0'),
    String(Math.floor(left % 60000 / 1000)).padStart(2, '0'),
  ];

  return (
    <main className="min-h-screen px-5 py-10 md:px-10">
      <header className="mx-auto flex max-w-6xl justify-between"><a className="text-sm font-bold tracking-[.25em] text-amber-300">TECKTREK&apos;26</a><a href="/admin" className="rounded-full border border-white/20 px-4 py-2 text-xs">ADMIN</a></header>
      <section className="mx-auto flex max-w-6xl flex-col items-center py-20 text-center md:py-28">
        <p className="text-xs uppercase tracking-[.4em] text-amber-300">The moment of recognition</p>
        <h1 className="mt-6 text-5xl font-black md:text-7xl">TECKTREK<span className="text-amber-300">&apos;26</span></h1>
        <p className="mt-5 text-slate-400">Four events. Brilliant minds. One unforgettable celebration.</p>
        {!released ? (
          <div className="mt-14 w-full max-w-2xl rounded-3xl border border-amber-300/20 bg-white/[.04] p-8">
            <p className="text-xs font-bold uppercase tracking-[.3em] text-amber-200">🔒 Results are locked</p>
            <h2 className="mt-5 text-2xl font-bold">The reveal begins in</h2>
            <div className="mt-8 grid grid-cols-4 gap-3">{['DAYS', 'HOURS', 'MINUTES', 'SECONDS'].map((l, i) => <div key={l} className="rounded-xl bg-slate-950 p-4"><div className="text-3xl font-black tabular-nums md:text-5xl">{units[i]}</div><div className="mt-2 text-[9px] tracking-widest text-slate-500">{l}</div></div>)}</div>
            <p className="mt-6 text-xs text-slate-500">{at ? 'All event results unlock together.' : 'Announcement time not scheduled yet.'}</p>
          </div>
        ) : (
          <div className="mt-14 w-full text-left">
            <div className="text-center"><p className="text-xs uppercase tracking-[.3em] text-amber-300">The results are in</p><h2 className="mt-3 text-4xl font-black">Meet the champions.</h2></div>
            <div className="mt-10 grid gap-6 md:grid-cols-2">
              {events.map(([slug, title], i) => {
                const positions = [1, 2, 3];
                return <section key={slug} className="rounded-2xl border border-white/10 bg-white/[.04] p-6">
                  <h3 className="text-xl font-bold"><span className="mr-3 text-amber-300">0{i + 1}</span>{title}</h3>
                  <div className="mt-5 space-y-3">{positions.map(pos => {
                    const w = winners.find(x => x.eventSlug === slug && x.position === pos);
                    return <div key={pos} className="rounded-xl bg-slate-950 p-3">
                      {w ? <div className="flex items-center gap-3"><img src={w.photoUrl} alt={w.teamName || w.name || 'Winner'} className="h-14 w-14 rounded-lg object-cover"/><div className="min-w-0 flex-1"><p className="text-[10px] uppercase text-amber-300">{['', '1ST', '2ND', '3RD'][pos]} PLACE</p><p className="truncate font-bold">{w.teamName || w.name}</p>{w.teamName ? <div className="mt-3 grid grid-cols-3 gap-2">{(w.members || []).map((m, idx) => <div key={idx} className="min-w-0 text-center"><img src={m.photoUrl} alt={m.name} className="mx-auto h-16 w-16 rounded-full object-cover"/><p className="mt-1 break-words text-xs font-semibold">{m.name}</p><p className="text-[10px] text-slate-400">{m.className}</p></div>)}</div> : <p className="text-xs text-slate-400">{w.className}</p>}</div><span className="text-xs text-amber-200">{w.prize}</span></div> : <p className="text-sm text-slate-500">{pos === 1 ? '1st' : pos === 2 ? '2nd' : '3rd'} place not announced</p>}
                    </div>;
                  })}</div>
                </section>;
              })}
            </div>
          </div>
        )}
        {error && <p className="mt-5 text-rose-300">{error}</p>}
      </section>
      <footer className="border-t border-white/10 py-6 text-center text-xs text-slate-600">TECKTREK&apos;26 · Celebrate talent. Honour excellence.</footer>
    </main>
  );
}
