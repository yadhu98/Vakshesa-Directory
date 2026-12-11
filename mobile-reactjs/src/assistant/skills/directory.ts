import { userService } from '../../services/api';
import { registerSkills } from '../registry';
import { fullName, nameScore, settle } from '../text';

interface Member { _id: string; firstName?: string; lastName?: string; house?: string; profilePicture?: string | null }

let cache: { at: number; members: Member[] } | null = null;

const allMembers = async (): Promise<Member[]> => {
  if (cache && Date.now() - cache.at < 120_000) return cache.members;
  const res = await userService.searchUsers('', 1000);
  cache = { at: Date.now(), members: res.data.results || [] };
  return cache.members;
};

/** Everyone's name, as hints for voice transcription. */
export const memberNames = async (): Promise<string[]> => {
  try {
    return (await allMembers()).map((m) => fullName(m)).filter((n) => n && n !== 'Member');
  } catch {
    return [];
  }
};

export const findMembers = async (name: string, house?: string) => {
  const members = await allMembers();
  const houseQuery = (house || '').trim().toLowerCase();
  const scored = members
    .filter((m) => !houseQuery || String(m.house || '').toLowerCase().includes(houseQuery))
    .map((m) => ({ member: m, score: name ? nameScore(name, fullName(m)) : 0.5 }))
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score || fullName(a.member).localeCompare(fullName(b.member)));
  const best = scored[0]?.score || 0;
  // Keep only matches close to the best one, so "Arjun" doesn't also list "Arjunan Nair" last.
  return scored.filter((item) => item.score >= best - 0.2).map((item) => item.member);
};

/** The member's phone number, if their privacy settings let this member see it. */
export const phoneFor = async (memberId: string): Promise<string | null> => {
  const res = await userService.getUserProfile(memberId);
  const profile = res.data?.user || res.data;
  if (!profile?.phone) return null;
  const code = String(profile.countryCode || '').trim();
  const phone = String(profile.phone).replace(/[^\d+]/g, '');
  return phone.startsWith('+') || !code ? phone : `${code}${phone}`;
};

const ageFrom = (dob: Date) => {
  const now = new Date();
  let age = now.getFullYear() - dob.getFullYear();
  if (now < new Date(now.getFullYear(), dob.getMonth(), dob.getDate())) age -= 1;
  return age;
};

/** What this member may see of another member's profile (the server applies privacy settings). */
export const memberDetails = async (memberId: string) => {
  const res = await userService.getUserProfile(memberId);
  const p = res.data?.user || res.data || {};
  const dob = p.dateOfBirth ? new Date(p.dateOfBirth) : null;
  const valid = dob && !Number.isNaN(dob.getTime());
  const alive = p.isAlive !== false;
  const phone = await phoneFor(memberId).catch(() => null);
  return {
    member_id: memberId,
    name: fullName(p),
    house: p.house || null,
    occupation: p.occupation || null,
    birthday: valid ? dob!.toISOString().slice(0, 10) : null,
    age: valid && alive ? ageFrom(dob!) : null,
    address: typeof p.address === 'string' ? p.address || null : null,
    phone,
  };
};

export const dial = (phone: string) => {
  window.location.href = `tel:${phone}`;
};

registerSkills('directory', [
  {
    name: 'find_member',
    description: 'Find family members by name (any spelling, English or Malayalam) and/or kovilakam (house). Returns member_id, name and house. Leave name empty to list a whole kovilakam.',
    parameters: {
      type: 'object',
      properties: {
        name: { type: 'string', description: 'Name or part of it' },
        house: { type: 'string', description: 'Kovilakam: Kadannamanna, Mankada, Ayiranazhi or Aripra' },
      },
    },
    run: async (args) => {
      const matches = await findMembers(String(args.name || ''), args.house);
      const top = matches.slice(0, args.name ? 8 : 40);
      return {
        data: { count: matches.length, members: top.map((m) => ({ member_id: m._id, name: fullName(m), house: m.house || null })) },
        display: { kind: 'contacts', items: top.slice(0, 8).map((m) => ({ id: m._id, name: fullName(m), house: m.house || null, photo: m.profilePicture || null })) },
      };
    },
  },
  {
    name: 'count_members',
    description: 'How many members the directory has, in total and per kovilakam.',
    run: async () => {
      const members = await allMembers();
      const perHouse: Record<string, number> = {};
      for (const m of members) perHouse[m.house || 'Other'] = (perHouse[m.house || 'Other'] || 0) + 1;
      return { data: { total: members.length, perHouse } };
    },
  },
  {
    name: 'open_member_profile',
    description: "Open a member's profile page.",
    parameters: { type: 'object', properties: { member_id: { type: 'string' } }, required: ['member_id'] },
    run: async (args, ctx) => {
      ctx.navigate(`/profile/${encodeURIComponent(String(args.member_id))}`);
      await settle(700);
      return { data: { opened: true } };
    },
  },
  {
    name: 'member_details',
    description: "A member's kovilakam (house), occupation, birthday and age, and address — only what their privacy settings let this member see. Says whether a phone number is shared, without the number.",
    parameters: { type: 'object', properties: { member_id: { type: 'string' } }, required: ['member_id'] },
    run: async (args) => {
      const details = await memberDetails(String(args.member_id));
      const { phone, ...rest } = details;
      return { data: { ...rest, phone_shared: !!phone } };
    },
  },
  {
    name: 'call_member',
    description: 'Phone a member (find them first with find_member). The app asks the member to confirm, then dials. The number is never shown to you.',
    parameters: { type: 'object', properties: { member_id: { type: 'string' } }, required: ['member_id'] },
    confirm: async (args, ctx) => {
      const member = (await allMembers()).find((m) => m._id === args.member_id);
      const name = member ? fullName(member) : '';
      return ctx.language === 'ml' ? `${name}-നെ വിളിക്കട്ടെ?` : `Call ${name}?`;
    },
    run: async (args) => {
      const member = (await allMembers()).find((m) => m._id === args.member_id);
      if (!member) return { data: { error: 'Member not found' } };
      const phone = await phoneFor(member._id);
      if (!phone) return { data: { error: 'phone_not_shared', note: `${fullName(member)} has not shared a phone number with family members.` } };
      dial(phone);
      return { data: { calling: fullName(member) } };
    },
  },
]);
