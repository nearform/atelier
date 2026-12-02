# Skills

Atelier's taste and house rules, written down once.

These serve two audiences, deliberately. They are instructions for anyone
working on this repository in Claude Code, **and** they are the source for the
product's own agent instructions — `apps/engine` imports them at build time
rather than keeping a second copy. A rule that exists in two places is two rules
by next month.

| Skill | Use it when |
| --- | --- |
| [`design-charter`](design-charter/SKILL.md) | Authoring, reviewing or changing a Design Charter; tokens, type scales, palettes, spacing, shape, motion |
| [`component-critique`](component-critique/SKILL.md) | Judging a component; writing a check in `packages/critic`; interpreting a verdict or a severity |
| [`ui-sdk-primitive`](ui-sdk-primitive/SKILL.md) | Writing or reviewing a `definePrimitive`; choosing behaviours; adapter templates |
| [`mastra-workflow`](mastra-workflow/SKILL.md) | Writing or changing an agent, tool, step, workflow or scorer in `apps/engine` |

## Changing one of these is a product change

Because the engine compiles these into agent instructions, a pull request that
edits a skill changes how the product behaves. Review it as you would a change
to a workflow.

If the change alters the critique rubric, the golden-set scorer run is expected
to move. **If it does not move, either the change did nothing or the golden set
is too small** — both are worth knowing.

## Credit

`design-charter` and `component-critique` are informed by
[Impeccable](https://impeccable.style/) by Paul Bakaus
([`pbakaus/impeccable`](https://github.com/pbakaus/impeccable)), which builds on
Anthropic's frontend-design skill: the two-tier source/rendered/judgement split,
the Hierarchy · Clarity · Craft rubric, the tinted-neutral rule, and the idea of
a catalogue of named anti-patterns.

These files are written from scratch for Atelier and adapted to a token-governed
system. Nothing is copied from that repository, and its LICENSE has not been
reviewed — check it before copying any text in.

For general frontend design review outside Atelier, use Impeccable itself. It is
better at that, because that is what it is for.
