# Reference — anti-pattern catalogue

Each entry: what it looks like, why it is wrong, and how it is detected. These
are not style preferences — each is a recognisable way generated UI goes wrong.

The honest caveat: several of these are defensible in the right context. The
catalogue exists so the agent does not *reach* for them by default, not to ban
them. Where the charter asks for one explicitly, the charter wins.

## Shape and surface

**Nested cards.** A bordered card inside a bordered card inside a panel. Each
level claims to be a separate object, so none reads as one. Flatten: use spacing
and a single container. *Detection: nested elements both carrying a background
and a border or shadow.*

**Border and shadow on the same edge.** A 1px hairline plus a wide soft shadow.
Two different claims about depth. Pick one. *Detection: an element with both a
border and a shadow of blur > 8px.*

**Radius that ignores the element.** A 44px radius on a 56px-tall card. A radius
above ~1/4 of the smaller dimension reads as extreme. *Detection: radius vs
computed box size.*

**Nested radii that match.** An inner element with the same radius as its
parent. The inner one should be smaller, or the corners visibly disagree.

**Decorative glassmorphism, glow borders.** Backdrop blur and glowing edges
where nothing is actually layered. Keep only when real depth exists.

## Colour

**Grey text on a coloured background.** Mid-grey is tuned for white. On a tinted
surface it fails contrast and looks washed. Use a darker tint of the surface hue
or light text. *Detection: computed contrast against the real background.*

**Untinted neutrals beside a saturated brand.** Pure `#808080` next to a
saturated accent reads as dirty. Tint toward the brand hue. *Detection:
`neutral.chroma` at or near zero.*

**Gradient text, radial glow halos, glowing accents on dark.** The visual
signature of generated UI. Specific, overused, rarely meaningful.

**Colour as the only carrier of meaning.** Error indicated by red text alone.
Fails for colour-blind users and in greyscale. Pair with an icon, a label or a
shape. *Detection: state differs only in hue.*

**Purple gradients, cream-as-a-personality.** Defaults that announce that nobody
chose. Pre-seeded into `intent.avoid`.

## Type

**One global line-height.** `line-height: 1.5` on everything — so headings are
loose and controls are mis-centred. Role-dependent, always. *Detection:
identical line-height across heading, body and control roles.*

**Body text under 16px.** Fine print at 13px is a caption; at 13px for a
paragraph it is a constraint violation. *Detection: computed font-size on prose.*

**Measure beyond 75ch.** The eye loses the line return. Cap prose containers.
*Detection: computed width in ch.*

**Flat heading hierarchy.** Heading and body differ only in size, or only by
2px. Needs at least two of size, weight and colour. *Detection: compare the
three properties.*

**All-caps paragraphs, justified text, loosened body letter-spacing, crushed
letter-spacing.** All measurably hurt reading. Wider tracking is for short
uppercase labels only.

**Overused defaults.** Inter and Geist are not bad typefaces; they are the
typefaces of everything generated in the last three years. Not banned — a team
whose brand is Inter should use Inter — but not reached for.

**Oversized hero type in product UI.** A 72px headline above a settings form.
**A small label above a heading that repeats the heading.**

## Spacing

**Monotonous spacing.** The same gap everywhere, so spacing conveys no grouping.
Related items closer, more space between groups. *Detection: variance of gap
values within a component.*

**Heading with more space below than above.** A heading belongs to what follows
it. More space above, less below. *Detection: compare margins.*

**Cramped padding.** 2–4px vertical padding on a control; it looks clipped and
the target falls below the minimum. *Detection: target-size check.*

**Text touching the viewport edge.** Missing container padding at small widths.
*Detection: the overflow check at 320px.*

## Motion

**Bounce or elastic easing on a routine action.** A dropdown that springs. Fine
once in an onboarding animation; wrong on something used forty times a day. Let
it settle. *Detection: overshoot in the easing curve.*

**Pulsing dots that signal nothing.** A pulsing indicator should mean live
activity. Decorative pulsing is noise that never stops.

**Blinking cursors where nobody types. Auto-scrolling marquees with no pause
control.**

**Entrance animations that leave content invisible on failure.** An element at
`opacity: 0` waiting for an animation that did not run. Animate from a visible
baseline. *Detection: `content-visible` check.*

**Motion that ignores `prefers-reduced-motion`.** *Detection: re-render under
the media query.*

## Structure and state

**A dialog that should be a page.** A three-column settings panel in a modal.
Modals are for a single focused decision.

**Undesigned states.** Loading is a spinner, empty is blank, error is red text.
These are the states users meet when something is wrong, which is when design
matters most.

**Disabled styled as merely faint.** Low-contrast enabled and disabled look
identical. Disabled needs a distinct treatment and must still be perceivable.

**`focus-visible` identical to `hover`.** Different events, different meanings.
A real accessibility failure, not a nitpick. *Detection: compare computed styles
in both states.* **P0.**

**Identical card grids.** Six cards, same shape, same weight, no hierarchy —
every item equally important means none is.

**Every state rendered the same way.** If hover, active and selected are
indistinguishable, the component is not communicating.
