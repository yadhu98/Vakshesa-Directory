import type { Skill, SkillContext, SkillResult } from './types';

/**
 * Every assistant skill, grouped by app feature.
 *
 * To teach the assistant a new feature, add src/assistant/skills/<feature>.ts that
 * calls registerSkills('<feature>', [...]) and import it from skills/index.ts.
 * The generic screen skills (read_screen, click, type_text) already let it use any
 * screen, so a new feature works on day one; dedicated skills make it faster.
 */
const registry = new Map<string, { feature: string; skill: Skill }>();

export const registerSkills = (feature: string, skills: Skill[]) => {
  for (const skill of skills) {
    if (process.env.NODE_ENV !== 'production' && registry.has(skill.name) && registry.get(skill.name)!.feature !== feature) {
      console.warn(`[assistant] Skill "${skill.name}" is registered by both "${registry.get(skill.name)!.feature}" and "${feature}".`);
    }
    registry.set(skill.name, { feature, skill });
  }
};

export const skillsFor = (isAdmin: boolean): Skill[] =>
  Array.from(registry.values()).map((entry) => entry.skill).filter((skill) => isAdmin || !skill.adminOnly);

export const featureOf = (name: string) => registry.get(name)?.feature || null;

/** The tool list sent to the model. */
export const toolDeclarations = (isAdmin: boolean) =>
  skillsFor(isAdmin).map((skill) => ({
    name: skill.name,
    description: skill.description,
    ...(skill.parameters ? { parameters: skill.parameters } : {}),
  }));

export const runSkill = async (name: string, args: any, ctx: SkillContext): Promise<SkillResult> => {
  const entry = registry.get(name);
  if (!entry || (entry.skill.adminOnly && !ctx.isAdmin)) return { data: { error: `Unknown skill ${name}` } };
  const { skill } = entry;
  try {
    const question = skill.confirm ? await skill.confirm(args || {}, ctx) : null;
    if (question) {
      const ok = await ctx.confirm(question);
      if (!ok) return { data: { declined: true, note: 'The member said no. Do not retry unless they ask again.' } };
    }
    return await skill.run(args || {}, ctx);
  } catch (error: any) {
    const message = error?.response?.data?.message || error?.message || 'Something went wrong';
    return { data: { error: String(message).slice(0, 300) } };
  }
};
