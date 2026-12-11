import { adminService, assistantService } from '../../services/api';
import { registerSkills } from '../registry';
import { fullName, nameScore } from '../text';

const pending = async () => {
  const res = await adminService.getRegistrationRequests('Pending');
  return (res.data?.requests || []) as any[];
};

registerSkills('admin', [
  {
    name: 'list_join_requests',
    description: 'Admins: people waiting for approval to join the app.',
    adminOnly: true,
    run: async () => {
      const items = await pending();
      return {
        data: { count: items.length, requests: items.map((r) => ({ request_id: r.id, name: fullName(r.applicant), house: r.applicant?.house || null, invited_by: r.invitedBy?.name || null, note: r.relationshipNote || null })) },
        display: { kind: 'list', items: items.map((r) => ({ title: fullName(r.applicant), subtitle: r.applicant?.house || '', link: '/admin' })) },
      };
    },
  },
  {
    name: 'review_join_request',
    description: 'Admins: approve or reject a join request (request_id from list_join_requests).',
    adminOnly: true,
    parameters: {
      type: 'object',
      properties: {
        request_id: { type: 'string' },
        action: { type: 'string', enum: ['approve', 'reject'] },
        reason: { type: 'string', description: 'Reason, for a rejection' },
      },
      required: ['request_id', 'action'],
    },
    confirm: async (args, ctx) => {
      const item = (await pending()).find((r) => String(r.id) === String(args.request_id));
      const name = item ? fullName(item.applicant) : '';
      if (ctx.language === 'ml') return args.action === 'approve' ? `${name}-ന്റെ അപേക്ഷ അംഗീകരിക്കട്ടെ?` : `${name}-ന്റെ അപേക്ഷ നിരസിക്കട്ടെ?`;
      return args.action === 'approve' ? `Approve ${name}?` : `Reject ${name}?`;
    },
    run: async (args) => {
      await adminService.reviewRegistrationRequest(String(args.request_id), args.action, args.reason);
      window.dispatchEvent(new Event('adminRequestsUpdated'));
      return { data: { done: args.action } };
    },
  },
  {
    name: 'set_assistant_plan',
    description: "Admins: set a member's assistant plan: monthly (extends one month), yearly (extends one year), free (complimentary), none (remove). Give the member's name.",
    adminOnly: true,
    parameters: {
      type: 'object',
      properties: { member_name: { type: 'string' }, plan: { type: 'string', enum: ['monthly', 'yearly', 'free', 'none'] } },
      required: ['member_name', 'plan'],
    },
    confirm: (args, ctx) => (ctx.language === 'ml'
      ? `${args.member_name}-ന് "${args.plan}" പ്ലാൻ നൽകട്ടെ?`
      : `Set ${args.member_name}'s assistant plan to ${args.plan}?`),
    run: async (args) => {
      const res = await assistantService.adminOverview();
      const ranked = res.data.members
        .map((m) => ({ m, score: nameScore(String(args.member_name), m.name) }))
        .filter((x) => x.score > 0)
        .sort((a, b) => b.score - a.score);
      if (!ranked.length) return { data: { error: 'No member with that name' } };
      if (ranked.length > 1 && ranked[1].score === ranked[0].score) {
        return { data: { error: 'More than one member matches', matches: ranked.slice(0, 5).map((x) => `${x.m.name} (${x.m.house || '-'})`) } };
      }
      const saved = await assistantService.setPlan(ranked[0].m._id, args.plan);
      window.dispatchEvent(new CustomEvent('sahayi:plans-changed'));
      return { data: { member: ranked[0].m.name, plan: saved.data.member.plan, expires: saved.data.member.expiresAt } };
    },
  },
]);
