import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db/prisma';
export const dynamic = 'force-dynamic';

export async function GET() {
  const setting = await prisma.releaseSetting.findUnique({ where: { id: 'global' } });
  if (!setting?.releaseAt || setting.releaseAt.getTime() > Date.now()) {
    return NextResponse.json({ error: 'Results are locked' }, { status: 423, headers: { 'Cache-Control': 'no-store' } });
  }
  const winners = await prisma.winner.findMany({ orderBy: [{ eventSlug: 'asc' }, { position: 'asc' }] });
  return NextResponse.json({
    winners: winners.map(({ id, eventSlug, position, name, className, teamName, members, prize }) => ({
      id, eventSlug, position, name, className, teamName,
      members: Array.isArray(members) ? (members as { name: string; className: string }[]).map((member, index) => ({
        name: member.name, className: member.className, photoUrl: '/api/winner-photo/' + id + '?member=' + index,
      })) : [],
      prize, photoUrl: '/api/winner-photo/' + id,
    })),
  }, { headers: { 'Cache-Control': 'no-store' } });
}