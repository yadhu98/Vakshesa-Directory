import { getCurrentUser, relationshipService } from '../../services/api';
import { registerSkills } from '../registry';
import { fullName } from '../text';

const myId = () => String(getCurrentUser()?._id || getCurrentUser()?.id || '');

registerSkills('family', [
  {
    name: 'my_relatives',
    description: "The member's recorded relatives (father, mother, spouse, children, siblings and so on) with member_id.",
    run: async () => {
      const res = await relationshipService.getProfileRelationships(myId());
      const items: any[] = res.data?.relationships || [];
      return {
        data: { relatives: items.map((r) => ({ member_id: r.user?._id, name: fullName(r.user), relation: r.label || r.type, type: r.type })) },
        display: { kind: 'contacts', items: items.slice(0, 12).map((r) => ({ id: r.user?._id, name: fullName(r.user), house: r.user?.house || null, note: r.label || r.type })) },
      };
    },
  },
  {
    name: 'how_related',
    description: 'How the member is related to another member (find them first with find_member).',
    parameters: { type: 'object', properties: { member_id: { type: 'string' } }, required: ['member_id'] },
    run: async (args) => {
      const res = await relationshipService.howRelated(String(args.member_id));
      return { data: { related: res.data.related, relation: res.data.label, path: res.data.path } };
    },
  },
]);
