import 'dotenv/config';
import { PrismaClient, EntryMode, EventState, AdminRole, ReleaseScope, ReleaseStatus } from '@prisma/client';
import { encryptSecret, hashPassword } from '../src/lib/auth/crypto';

const prisma = new PrismaClient();

async function main() {
  console.log('Seeding TeckTrek\'26 database...');

  // 1. Site settings (branding + feature flags per Appendix A Q-01 & Q-10)
  await prisma.siteSetting.upsert({
    where: { key: 'branding' },
    update: {},
    create: {
      key: 'branding',
      value: {
        event_name: "TeckTrek'26",
        tagline: 'Inter-College Technical Competition',
        intro_text:
          'Official competition results portal for TeckTrek\'26. Results unlock automatically at the scheduled announcement time.',
        announcement_pre_title: 'THE RESULTS ARE ALMOST HERE',
        announcement_pre_subtitle: 'Get ready to discover the winners!',
        announcement_post_title: 'THE RESULTS ARE OFFICIALLY OUT!',
        announcement_post_subtitle:
          'Explore the winners, cash prizes, and participant directory for each event.',
        logo_image_id: null,
      },
    },
  });

  await prisma.siteSetting.upsert({
    where: { key: 'features' },
    update: {},
    create: {
      key: 'features',
      value: {
        gallery_about_enabled: false,
      },
    },
  });

  await prisma.siteSetting.upsert({
    where: { key: 'static_pages' },
    update: {},
    create: {
      key: 'static_pages',
      value: {
        about_markdown:
          "TeckTrek'26 brings together student engineers, speakers, debaters, and founders across four flagship competitions.",
        gallery_markdown: 'Event highlights will be curated here after the announcement.',
      },
    },
  });

  // 2. Administrators (Super Admin, scoped Event Manager, Auditor)
  const superEmail = process.env.SEED_SUPER_ADMIN_EMAIL ?? 'admin@tecktrek26.local';
  const superPass = process.env.SEED_SUPER_ADMIN_PASSWORD ?? 'TeckTrek!2026SuperAdmin';
  const managerEmail = process.env.SEED_EVENT_MANAGER_EMAIL ?? 'manager@tecktrek26.local';
  const managerPass = process.env.SEED_EVENT_MANAGER_PASSWORD ?? 'TeckTrek!2026EventMgr';
  const auditorEmail = process.env.SEED_AUDITOR_EMAIL ?? 'auditor@tecktrek26.local';
  const auditorPass = process.env.SEED_AUDITOR_PASSWORD ?? 'TeckTrek!2026Auditor!';
  const totpSecret = process.env.SEED_TOTP_SECRET ?? 'JBSWY3DPEHPK3PXP';

  const superAdmin = await prisma.administrator.upsert({
    where: { email: superEmail },
    update: {},
    create: {
      email: superEmail,
      displayName: 'Committee Lead (Super Admin)',
      passwordHash: await hashPassword(superPass),
      role: AdminRole.SUPER_ADMIN,
      totpSecretEnc: encryptSecret(totpSecret),
      totpEnabled: true,
      isActive: true,
    },
  });

  const eventManager = await prisma.administrator.upsert({
    where: { email: managerEmail },
    update: {},
    create: {
      email: managerEmail,
      displayName: 'Tech Talk & Debugging Coordinator',
      passwordHash: await hashPassword(managerPass),
      role: AdminRole.EVENT_MANAGER,
      totpEnabled: false,
      isActive: true,
    },
  });

  await prisma.administrator.upsert({
    where: { email: auditorEmail },
    update: {},
    create: {
      email: auditorEmail,
      displayName: 'Faculty Auditor',
      passwordHash: await hashPassword(auditorPass),
      role: AdminRole.AUDITOR,
      totpEnabled: false,
      isActive: true,
    },
  });

  // 3. Four Official Events (SRS Section 5.2 & Appendix C)
  const seedEvents = [
    {
      slug: 'tech-talk',
      name: 'Tech Talk',
      eventType: 'Technical Presentation',
      shortDescription: 'Concise technical talks presenting architecture, systems, and applied engineering.',
      description:
        'Participants present original technical deep-dives before a panel of industry engineers and faculty reviewers.',
      eventDate: new Date('2026-12-06T09:30:00.000Z'),
      venue: 'Main Auditorium, Block A',
      entryMode: EntryMode.INDIVIDUAL,
      teamSizeMin: null,
      teamSizeMax: null,
      eventState: EventState.COMPLETED,
      displayOrder: 1,
    },
    {
      slug: 'debugging-war',
      name: 'Debugging War',
      eventType: 'Programming / Debugging Competition',
      shortDescription: 'High-pressure defect triage, root-cause analysis, and live code patching.',
      description:
        'Contestants diagnose subtle concurrency, memory, and logic faults across multi-module repositories under strict time limits.',
      eventDate: new Date('2026-12-06T11:30:00.000Z'),
      venue: 'Systems Lab 2, CS Block',
      entryMode: EntryMode.INDIVIDUAL,
      teamSizeMin: null,
      teamSizeMax: null,
      eventState: EventState.COMPLETED,
      displayOrder: 2,
    },
    {
      slug: 'tech-debate',
      name: 'Tech Debate',
      eventType: 'Technical Debate',
      shortDescription: 'Structured parliamentary debates on engineering ethics, AI, and open systems.',
      description:
        'Individuals and paired squads argue opposing technical policy motions with rebuttal and cross-examination rounds.',
      eventDate: new Date('2026-12-06T14:00:00.000Z'),
      venue: 'Seminar Hall 1',
      entryMode: EntryMode.MIXED,
      teamSizeMin: 1,
      teamSizeMax: 2,
      eventState: EventState.COMPLETED,
      displayOrder: 3,
    },
    {
      slug: 'startup-pitch-battle',
      name: 'StartUp Pitch Battle',
      eventType: 'Startup Idea / Business Pitch Competition',
      shortDescription: 'Student founding teams pitching validated technical products to angel mentors.',
      description:
        'Cross-functional teams deliver 7-minute product and unit-economics pitches followed by live Q&A.',
      eventDate: new Date('2026-12-06T16:00:00.000Z'),
      venue: 'Innovation Studio',
      entryMode: EntryMode.TEAM,
      teamSizeMin: 2,
      teamSizeMax: 5,
      eventState: EventState.COMPLETED,
      displayOrder: 4,
    },
  ];

  const prizeTemplates = [
    { position: 1, amountInr: '15000.00', label: 'Winner' },
    { position: 2, amountInr: '10000.00', label: 'Runner-up' },
    { position: 3, amountInr: '6000.00', label: 'Second Runner-up' },
  ];

  const eventMap = new Map<string, string>();

  for (const ev of seedEvents) {
    const record = await prisma.event.upsert({
      where: { slug: ev.slug },
      update: {},
      create: ev,
    });
    eventMap.set(ev.slug, record.id);

    for (const pz of prizeTemplates) {
      await prisma.prizeConfig.upsert({
        where: {
          eventId_position: {
            eventId: record.id,
            position: pz.position,
          },
        },
        update: {},
        create: {
          eventId: record.id,
          position: pz.position,
          amountInr: pz.amountInr,
          label: pz.label,
          isAwarded: true,
        },
      });
    }

    await prisma.resultReleaseSetting.upsert({
      where: { eventId: record.id },
      update: {},
      create: {
        scope: ReleaseScope.EVENT,
        eventId: record.id,
        releaseAt: null, // Inherits GLOBAL release_at
        status: ReleaseStatus.SCHEDULED,
        isLocked: false,
        version: 1,
        updatedBy: superAdmin.id,
        reason: 'Initial development seed',
      },
    });
  }

  // Scope Event Manager to tech-talk and debugging-war only (for RBAC/IDOR testing)
  for (const slug of ['tech-talk', 'debugging-war']) {
    const evId = eventMap.get(slug);
    if (evId) {
      await prisma.adminEventAccess.upsert({
        where: { adminId_eventId: { adminId: eventManager.id, eventId: evId } },
        update: {},
        create: { adminId: eventManager.id, eventId: evId, accessLevel: 'MANAGE' },
      });
    }
  }

  // 4. Global release setting (+2d 3h 4m from seed time for TC-001)
  const existingGlobal = await prisma.resultReleaseSetting.findFirst({
    where: { scope: ReleaseScope.GLOBAL },
  });
  if (!existingGlobal) {
    const futureReleaseAt = new Date(Date.now() + ((2 * 24 + 3) * 60 + 4) * 60 * 1000);
    await prisma.resultReleaseSetting.create({
      data: {
        scope: ReleaseScope.GLOBAL,
        eventId: null,
        releaseAt: futureReleaseAt,
        status: ReleaseStatus.SCHEDULED,
        isLocked: false,
        version: 1,
        updatedBy: superAdmin.id,
        reason: 'Initial TeckTrek\'26 announcement schedule',
      },
    });
  }

  // 5. Sample Participants, Teams, and Winners per Event (idempotent check by winners count)
  const techTalkId = eventMap.get('tech-talk')!;
  const debuggingWarId = eventMap.get('debugging-war')!;
  const techDebateId = eventMap.get('tech-debate')!;
  const startupId = eventMap.get('startup-pitch-battle')!;

  async function upsertParticipant(data: {
    eventId: string;
    registrationId: string;
    fullName: string;
    collegeName: string;
    email?: string;
    phone?: string;
    photoConsent: boolean;
    isPublic: boolean;
  }) {
    return prisma.participant.upsert({
      where: {
        eventId_registrationId: {
          eventId: data.eventId,
          registrationId: data.registrationId,
        },
      },
      update: {},
      create: data,
    });
  }

  // Tech Talk (INDIVIDUAL)
  const tt1 = await upsertParticipant({
    eventId: techTalkId,
    registrationId: 'TT26-101',
    fullName: 'Ananya Deshmukh',
    collegeName: 'PSG College of Technology',
    email: 'ananya.private@example.edu',
    phone: '+91-90000-00101',
    photoConsent: true,
    isPublic: true,
  });
  const tt2 = await upsertParticipant({
    eventId: techTalkId,
    registrationId: 'TT26-102',
    fullName: 'Anand Subramanian',
    collegeName: 'NIT Tiruchirappalli',
    email: 'anand.private@example.edu',
    phone: '+91-90000-00102',
    photoConsent: true,
    isPublic: true,
  });
  const tt3 = await upsertParticipant({
    eventId: techTalkId,
    registrationId: 'TT26-103',
    fullName: 'Diana Joseph',
    collegeName: 'CEG Anna University',
    email: 'diana.private@example.edu',
    phone: '+91-90000-00103',
    photoConsent: true,
    isPublic: true,
  });
  await upsertParticipant({
    eventId: techTalkId,
    registrationId: 'TT26-104',
    fullName: 'Private Candidate One',
    collegeName: 'VIT Vellore',
    email: 'private1@example.edu',
    phone: '+91-90000-00104',
    photoConsent: false,
    isPublic: false,
  });

  // Debugging War (INDIVIDUAL)
  const dw1 = await upsertParticipant({
    eventId: debuggingWarId,
    registrationId: 'DW26-201',
    fullName: 'Karthik Raghavan',
    collegeName: 'IIIT Hyderabad',
    email: 'karthik.private@example.edu',
    photoConsent: true,
    isPublic: true,
  });
  const dw2 = await upsertParticipant({
    eventId: debuggingWarId,
    registrationId: 'DW26-202',
    fullName: 'Meera Krishnan',
    collegeName: 'SSN College of Engineering',
    email: 'meera.private@example.edu',
    photoConsent: true,
    isPublic: true,
  });
  const dw3 = await upsertParticipant({
    eventId: debuggingWarId,
    registrationId: 'DW26-203',
    fullName: 'Rohan Kulkarni',
    collegeName: 'COEP Technological University',
    email: 'rohan.private@example.edu',
    photoConsent: true,
    isPublic: true,
  });

  // Tech Debate (MIXED: 1st Individual, 2nd Team, 3rd Individual)
  const td1 = await upsertParticipant({
    eventId: techDebateId,
    registrationId: 'TD26-301',
    fullName: 'Siddharth Menon',
    collegeName: 'BITS Pilani',
    photoConsent: true,
    isPublic: true,
  });
  const td2a = await upsertParticipant({
    eventId: techDebateId,
    registrationId: 'TD26-302',
    fullName: 'Priya Nair',
    collegeName: 'CET Trivandrum',
    photoConsent: true,
    isPublic: true,
  });
  const td2b = await upsertParticipant({
    eventId: techDebateId,
    registrationId: 'TD26-303',
    fullName: 'Vikramaditya Rao',
    collegeName: 'CET Trivandrum',
    photoConsent: true,
    isPublic: true,
  });
  const td3 = await upsertParticipant({
    eventId: techDebateId,
    registrationId: 'TD26-304',
    fullName: 'Nandini Iyer',
    collegeName: 'RV College of Engineering',
    photoConsent: true,
    isPublic: true,
  });

  let tdTeam = await prisma.team.findFirst({
    where: { eventId: techDebateId, teamName: 'Quorum Duo' },
  });
  if (!tdTeam) {
    tdTeam = await prisma.team.create({
      data: {
        eventId: techDebateId,
        teamName: 'Quorum Duo',
        collegeName: 'CET Trivandrum',
        members: {
          create: [
            { participantId: td2a.id, roleLabel: 'Captain', displayOrder: 1 },
            { participantId: td2b.id, roleLabel: 'Member', displayOrder: 2 },
          ],
        },
      },
    });
  }

  // StartUp Pitch Battle (TEAM — 1st place has 4 members for TC-013)
  const sp1Members = await Promise.all([
    upsertParticipant({
      eventId: startupId,
      registrationId: 'SP26-401',
      fullName: 'Aarav Sharma',
      collegeName: 'IIT Madras',
      photoConsent: true,
      isPublic: true,
    }),
    upsertParticipant({
      eventId: startupId,
      registrationId: 'SP26-402',
      fullName: 'Divya Balaji',
      collegeName: 'IIT Madras',
      photoConsent: true,
      isPublic: true,
    }),
    upsertParticipant({
      eventId: startupId,
      registrationId: 'SP26-403',
      fullName: 'Pranav Joshi',
      collegeName: 'IIT Madras',
      photoConsent: true,
      isPublic: true,
    }),
    upsertParticipant({
      eventId: startupId,
      registrationId: 'SP26-404',
      fullName: 'Sneha Varghese',
      collegeName: 'IIT Madras',
      photoConsent: true,
      isPublic: true,
    }),
  ]);
  const sp2Members = await Promise.all([
    upsertParticipant({
      eventId: startupId,
      registrationId: 'SP26-405',
      fullName: 'Harishankar P',
      collegeName: 'NIT Calicut',
      photoConsent: true,
      isPublic: true,
    }),
    upsertParticipant({
      eventId: startupId,
      registrationId: 'SP26-406',
      fullName: 'Lakshmi Narayanan',
      collegeName: 'NIT Calicut',
      photoConsent: true,
      isPublic: true,
    }),
  ]);
  const sp3Members = await Promise.all([
    upsertParticipant({
      eventId: startupId,
      registrationId: 'SP26-407',
      fullName: 'Kabir Verma',
      collegeName: 'DTU Delhi',
      photoConsent: true,
      isPublic: true,
    }),
    upsertParticipant({
      eventId: startupId,
      registrationId: 'SP26-408',
      fullName: 'Tara Sundaram',
      collegeName: 'DTU Delhi',
      photoConsent: true,
      isPublic: true,
    }),
  ]);

  async function ensureTeam(
    eventId: string,
    teamName: string,
    collegeName: string,
    members: Array<{ id: string }>,
  ) {
    const existing = await prisma.team.findFirst({ where: { eventId, teamName } });
    if (existing) return existing;
    return prisma.team.create({
      data: {
        eventId,
        teamName,
        collegeName,
        members: {
          create: members.map((m, idx) => ({
            participantId: m.id,
            roleLabel: idx === 0 ? 'Captain' : 'Member',
            displayOrder: idx + 1,
          })),
        },
      },
    });
  }

  const spTeam1 = await ensureTeam(startupId, 'GridPulse Labs', 'IIT Madras', sp1Members);
  const spTeam2 = await ensureTeam(startupId, 'AgroSense AI', 'NIT Calicut', sp2Members);
  const spTeam3 = await ensureTeam(startupId, 'FinLedger Core', 'DTU Delhi', sp3Members);

  // Assign winners if event has none yet
  const existingWinners = await prisma.winner.count();
  if (existingWinners === 0) {
    await prisma.winner.createMany({
      data: [
        // Tech Talk
        {
          eventId: techTalkId,
          position: 1,
          participantId: tt1.id,
          prizeAwardedInr: '15000.00',
          placeholderAcknowledged: true,
          createdBy: superAdmin.id,
        },
        {
          eventId: techTalkId,
          position: 2,
          participantId: tt2.id,
          prizeAwardedInr: '10000.00',
          placeholderAcknowledged: true,
          createdBy: superAdmin.id,
        },
        {
          eventId: techTalkId,
          position: 3,
          participantId: tt3.id,
          prizeAwardedInr: '6000.00',
          placeholderAcknowledged: true,
          createdBy: superAdmin.id,
        },
        // Debugging War
        {
          eventId: debuggingWarId,
          position: 1,
          participantId: dw1.id,
          prizeAwardedInr: '15000.00',
          placeholderAcknowledged: true,
          createdBy: superAdmin.id,
        },
        {
          eventId: debuggingWarId,
          position: 2,
          participantId: dw2.id,
          prizeAwardedInr: '10000.00',
          placeholderAcknowledged: true,
          createdBy: superAdmin.id,
        },
        {
          eventId: debuggingWarId,
          position: 3,
          participantId: dw3.id,
          prizeAwardedInr: '6000.00',
          placeholderAcknowledged: true,
          createdBy: superAdmin.id,
        },
        // Tech Debate (MIXED)
        {
          eventId: techDebateId,
          position: 1,
          participantId: td1.id,
          prizeAwardedInr: '15000.00',
          placeholderAcknowledged: true,
          createdBy: superAdmin.id,
        },
        {
          eventId: techDebateId,
          position: 2,
          teamId: tdTeam.id,
          prizeAwardedInr: '10000.00',
          placeholderAcknowledged: true,
          createdBy: superAdmin.id,
        },
        {
          eventId: techDebateId,
          position: 3,
          participantId: td3.id,
          prizeAwardedInr: '6000.00',
          placeholderAcknowledged: true,
          createdBy: superAdmin.id,
        },
        // StartUp Pitch Battle (TEAM)
        {
          eventId: startupId,
          position: 1,
          teamId: spTeam1.id,
          prizeAwardedInr: '15000.00',
          placeholderAcknowledged: true,
          createdBy: superAdmin.id,
        },
        {
          eventId: startupId,
          position: 2,
          teamId: spTeam2.id,
          prizeAwardedInr: '10000.00',
          placeholderAcknowledged: true,
          createdBy: superAdmin.id,
        },
        {
          eventId: startupId,
          position: 3,
          teamId: spTeam3.id,
          prizeAwardedInr: '6000.00',
          placeholderAcknowledged: true,
          createdBy: superAdmin.id,
        },
      ],
    });
  }

  console.log('Seed complete.');
}

main()
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
