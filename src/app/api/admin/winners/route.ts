import { NextRequest, NextResponse } from 'next/server';
import { randomUUID } from 'node:crypto';
import { isAdmin } from '@/lib/auth/session';
import { prisma } from '@/lib/db/prisma';
import { uploadPhoto } from '@/lib/storage/supabase';

const individualEvents = ['tech-talk', 'debugging-war'];
const groupEvents = ['tech-debate', 'startup-pitch-battle'];

function validPhoto(file: FormDataEntryValue | null): file is File {
  return file instanceof File && ['image/jpeg', 'image/png', 'image/webp'].includes(file.type) && file.size > 0 && file.size <= 5 * 1024 * 1024;
}
function extension(file: File) {
  return file.type === 'image/png' ? 'png' : file.type === 'image/webp' ? 'webp' : 'jpg';
}

export async function GET() {
  if (!await isAdmin()) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const winners = await prisma.winner.findMany({ orderBy: [{ eventSlug: 'asc' }, { position: 'asc' }] });
  return NextResponse.json({ winners });
}

export async function POST(req: NextRequest) {
  if (!await isAdmin()) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const origin = req.headers.get('origin');
  if (origin && process.env.NODE_ENV === 'production' && new URL(origin).host !== req.nextUrl.host) return NextResponse.json({ error: 'Invalid origin' }, { status: 403 });

  const f = await req.formData();
  const eventSlug = String(f.get('eventSlug') || '');
  const position = Number(f.get('position'));
  const prize = String(f.get('prize') || '').trim();
  const isIndividual = individualEvents.includes(eventSlug);
  const isGroup = groupEvents.includes(eventSlug);

  let name: string | null = null;
  let className: string | null = null;
  let teamName: string | null = null;
  let members: { name: string; className: string; photoPath: string }[] = [];
  let mainPhoto: File | null = null;

  if (isIndividual) {
    name = String(f.get('name') || '').trim();
    className = String(f.get('className') || '').trim();
    const photo = f.get('photo');
    if (![1, 2, 3].includes(position) || !name || !className) {
      return NextResponse.json({ error: 'Enter the student name, class and a valid 1st, 2nd or 3rd place.' }, { status: 400 });
    }
    if (!validPhoto(photo)) return NextResponse.json({ error: 'Upload a JPG, PNG or WebP student photo up to 5 MB.' }, { status: 400 });
    mainPhoto = photo;
  } else if (isGroup) {
    teamName = String(f.get('teamName') || '').trim();
    members = [1, 2, 3].map((i) => ({
      name: String(f.get('member' + i + 'Name') || '').trim(),
      className: String(f.get('member' + i + 'Class') || '').trim(),
      photoPath: '',
    }));
    const photos = [1, 2, 3].map(i => f.get('member' + i + 'Photo'));
    if (![1, 2, 3].includes(position) || !teamName || members.some(m => !m.name || !m.className)) {
      return NextResponse.json({ error: 'Enter the team name and all three members with their classes.' }, { status: 400 });
    }
    if (photos.some(p => !validPhoto(p))) return NextResponse.json({ error: 'Upload a separate JPG, PNG or WebP photo for each team member (max 5 MB each).' }, { status: 400 });
    try {
      for (let i = 0; i < 3; i++) {
        const photo = photos[i] as File;
        const photoPath = 'winners/' + randomUUID() + '.' + extension(photo);
        await uploadPhoto(photoPath, photo);
        members[i]!.photoPath = photoPath;
      }
      mainPhoto = photos[0] as File;
    } catch (error) {
      const detail = error instanceof Error ? error.message : 'Unknown storage error';
      return NextResponse.json({ error: detail }, { status: 500 });
    }
  } else {
    return NextResponse.json({ error: 'Select a valid event.' }, { status: 400 });
  }

  if (!prize || !mainPhoto) return NextResponse.json({ error: 'Enter the prize and upload the required photo(s).' }, { status: 400 });

  const id = randomUUID();
  let photoPath: string;
  if (isGroup) {
    photoPath = members[0]!.photoPath;
  } else {
    photoPath = 'winners/' + id + '.' + extension(mainPhoto);
    try {
      await uploadPhoto(photoPath, mainPhoto);
    } catch (error) {
      const detail = error instanceof Error ? error.message : 'Unknown storage error';
      return NextResponse.json({ error: detail }, { status: 500 });
    }
  }

  try {
    const winner = await prisma.winner.upsert({
      where: { eventSlug_position: { eventSlug, position } },
      create: { id, eventSlug, position, name, className, teamName, members, prize, photoPath },
      update: { name, className, teamName, members, prize, photoPath },
    });
    return NextResponse.json({ winner }, { status: 201 });
  } catch {
    return NextResponse.json({ error: 'Unable to save winner.' }, { status: 500 });
  }
}