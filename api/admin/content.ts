/**
 * Website content for owners and administrators (Manager app foundation).
 *
 *   GET    /api/admin/content                      all records, published or not
 *   POST   { type, values }                        new record, unpublished
 *   PATCH  { type, id, values?, published? }       edit and/or publish / unpublish
 *   DELETE { type: 'announcement', id }
 *
 * type: menu_category | menu_item | package | add_on | faq | announcement
 */
import { apiHandler } from '../../server/api/handler.ts';
import { parse, v, type Validator } from '../../server/api/validate.ts';
import { CONTENT_TYPES, changeContent, createContent, deleteAnnouncement, listContent, type ContentTypeName } from '../../server/content/manage.ts';

const type = v.oneOf(CONTENT_TYPES) as Validator<ContentTypeName>;
/** Checked field by field in the service. */
const values: Validator<object> = {
  run(x, path, issues) {
    if (typeof x === 'object' && x !== null && !Array.isArray(x)) return x;
    issues.push({ field: path, issue: 'must be an object' });
    return undefined;
  },
};
const createInput = v.object({ type, values });
const changeInput = v.object({ type, id: v.uuid(), values: v.optional(values), published: v.optional(v.boolean()) });
const deleteInput = v.object({ type: v.oneOf(['announcement']), id: v.uuid() });

export default apiHandler(['GET', 'POST', 'PATCH', 'DELETE'], async (ctx) => {
  const db = await ctx.db();
  const p = ctx.principal!;
  switch (ctx.req.method) {
    case 'POST': {
      const input = parse(createInput, await ctx.json());
      return { status: 201, body: { record: await createContent(db, p, input.type, input.values, ctx.requestId) } };
    }
    case 'PATCH': {
      const { type: name, id, ...change } = parse(changeInput, await ctx.json());
      return { body: { record: await changeContent(db, p, name, id, change, ctx.requestId) } };
    }
    case 'DELETE': {
      const input = parse(deleteInput, await ctx.json());
      await deleteAnnouncement(db, p, input.id, ctx.requestId);
      return { body: { ok: true } };
    }
    default:
      return { body: await listContent(db, p, ctx.requestId) };
  }
}, { permission: 'content.manage' });
