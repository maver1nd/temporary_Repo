import { NextRequest, NextResponse } from 'next/server';
import { randomUUID } from 'node:crypto';
import { isAdmin } from '@/lib/auth/session';
import { prisma } from '@/lib/db/prisma';
import { uploadPhoto } from '@/lib/storage/supabase';

const individualEvents = ['tech-talk', 'debugging-war'];
const groupEvents = ['tech-debate', 'startup-pitch-battle'];
const events = [...individualEvents, ...groupEvents];

export async function GET() {
  if (!await isAdmin()) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const winners = await prisma.winner.findMany({ orderBy: [{ eventSlug: 'asc' }, { position: 'asc' }] });
  return NextResponse.json({ winners });
}

export async function POST(req: NextRequest) {
  if (!await isAdmin()) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const origin = req.headers.get('origin');
  if (origin && new URL(origin).host !== req.nextUrl.host) return NextResponse.json({ error: 'Invalid origin' }, { status: 403 });

  const f = await req.formData();
  const eventSlug = String(f.get('eventSlug') || '');
  const position = Number(f.get('position'));
  const prize = String(f.get('prize') || '').trim();
  const photo = f.get('photo');
  const isIndividual = individualEvents.includes(eventSlug);
  const isGroup = groupEvents.includes(eventSlug);

  let name: string | null = null;
  let className: string | null = null;
  let teamName: string | null = null;
  let members: { name: string; className: string }[] = [];

  if (isIndividual) {
    name = String(f.get('name') || '').trim();
    className = String(f.get('className') || '').trim();
    if (position !== 1 || !name || !className) {
      return NextResponse.json({ error: 'Individual events have one winner: 1st place. Enter name and class.' }, { status: 400 });
    }
  } else if (isGroup) {
    teamName = String(f.get('teamName') || '').trim();
    members = [1, 2, 3].map((i) => ({
      name: String(f.get('member' + i + 'Name') || '').trim(),
      className: String(f.get('member' + i + 'Class') || '').trim(),
    }));
    if (![1, 2, 3].includes(position) || !teamName || members.some(m => !m.name || !m.className)) {
      return NextResponse.json({ error: 'Enter team name and exactly three members with their classes.' }, { status: 400 });
    }
  } else {
    return NextResponse.json({ error: 'Select a valid event.' }, { status: 400 });
  }

  if (!prize || !(photo instanceof File)) return NextResponse.json({ error: 'Enter a prize and select a team/student photo.' }, { status: 400 });
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(photo.type) || photo.size > 5 * 1024 * 1024) {
    return NextResponse.json({ error: 'Use JPG, PNG or WebP up to 5 MB' }, { status: 400 });
  }

  const id = randomUUID();
  const ext = photo.type === 'image/png' ? 'png' : photo.type === 'image/webp' ? 'webp' : 'jpg';
  const photoPath = 'winners/' + id + '.' + ext;

  try {
    await uploadPhoto(photoPath, photo);
    const winner = await prisma.winner.upsert({
      where: { eventSlug_position: { eventSlug, position } },
      create: { id, eventSlug, position, name, className, teamName, members, prize, photoPath },
      update: { name, className, teamName, members, prize, photoPath },
    });
    return NextResponse.json({ winner }, { status: 201 });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : 'Unable to save winner' }, { status: 500 });
  }
}