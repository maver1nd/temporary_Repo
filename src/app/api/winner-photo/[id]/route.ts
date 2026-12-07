import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db/prisma';
import { getPhoto } from '@/lib/storage/supabase';

export const dynamic = 'force-dynamic';

export async function GET(req: Request, c: { params: Promise<{ id: string }> }) {
  const { id } = await c.params;
  const setting = await prisma.releaseSetting.findUnique({ where: { id: 'global' } });
  if (!setting?.releaseAt || setting.releaseAt.getTime() > Date.now()) return new NextResponse('Not found', { status: 404 });

  const url = new URL(req.url);
  const memberIndex = url.searchParams.get('member');
  const winner = await prisma.winner.findUnique({ where: { id }, select: { photoPath: true, members: true } });
  if (!winner) return new NextResponse('Not found', { status: 404 });

  let photoPath = winner.photoPath;
  if (memberIndex !== null) {
    const index = Number(memberIndex);
    const members = Array.isArray(winner.members) ? winner.members as { photoPath?: string }[] : [];
    if (!Number.isInteger(index) || index < 0 || index > 2 || !members[index]?.photoPath) return new NextResponse('Not found', { status: 404 });
    photoPath = members[index].photoPath!;
  }

  const photo = await getPhoto(photoPath);
  if (!photo) return new NextResponse('Not found', { status: 404 });
  return new NextResponse(photo.body, { headers: { 'Content-Type': photo.type, 'Cache-Control': 'no-store' } });
}