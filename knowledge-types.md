# Knowledge types: adding one, changing one

A knowledge type is a kind of card: a screen, a rule, a decision. The format has fifteen official ones
(`schema.json`, `typeRoster`; the overview is `kit/skills/intent-format/types/_overview.md`). This page says
how a new kind of knowledge gets in, and what must be true before it does.

**The rule above all the others: a new type appears only when the knowledge fits no existing one.** Every type
is one more thing a person has to learn and an agent has to choose between. Go down this page in order and stop
at the first step that works.

## 1. Does an existing type fit?

Read the overview: each type says what it is and what it is not to be confused with. The usual candidates:

| The knowledge is… | It is a… |
|---|---|
| who something is for: an audience, a segment, a persona, a customer | `role` |
| a promise, a limit, a price rule, a policy, a legal condition | `rule` |
| a choice that was made, and why: a positioning, a channel picked, a lesson that changed course | `decision` |
| a service, a tool, a data store, an environment, an outside system | `backend`, or `tech` for what it is built with |
| a remark, a finding, feedback from a person | `comment` |
| an unusual situation and how it is handled | `edge-case` |
| a path a person takes, in or outside the product | `userflow` |
| an area of the product | `feature` |

A card of an existing type is found by every tool at once: the index, the open list, the links, the check.

## 2. Does an existing type fit with one more field?

A card may carry fields of its own without any new type (`spec.md`, section 11, Custom knowledge types): `x-<name>` keys in the front
matter, written last, and `## x-<name>` sections. Tools keep them byte for byte. An audience is a `role` card with
`## x-channels`; a release environment is a `backend` card with `x-environment: staging`.

## 3. A type of your own

Only when steps 1 and 2 fail: the knowledge has its own life (its own status, its own why, cards of other
types link to it) and forcing it into another type would make that type mean two things.

- **Name** `x-<slug>`; **IDs** with a prefix `X` or `Z` plus one letter and six digits (`XA000001`), minted by
  `intent-format mint XA --root <project>`; **folder** `x-<slug>/` inside the version.
- **Write its sheet first**, one page in the shape of the official sheets (`kit/skills/intent-format/types/rule.md`
  is a short one): what it is · when to use it · the existing type it is nearest to, and the line between them ·
  its keys · its sections · the question its `## Why` answers. The sheet sits outside the version folders: at the
  project's root, or with the module that brings the type.
- **Write cards like any other**: the same front matter (`standard`, `type`, `id`, `name`, `status`), a
  `## Description`, a `## Why`.

What works today, and what does not yet (format 1.2, tried on the example project):

| | |
|---|---|
| the check accepts the card; `regen` lists it in `_ids.md`; nothing in it is rewritten | works |
| IDs are minted | works |
| `intent-format new x-<slug>` | not yet: write the file by hand, from the sheet |
| the card in `_index.md` and in a folder roster | not yet |
| its `[ask: …]` questions and its missing why in the open list and in the health numbers | not yet: they are not counted |
| a line on the card it links to ("linked from") | not yet |

So today a type of your own is kept safely but not watched: use it for knowledge that carries no open
questions, or keep the questions on a card of an official type.

## 4. Making a type official

A type of your own becomes official only when all three are true:

1. **No existing type fits**, shown with real cards: two that were forced into another type, and what went wrong.
2. **Several need it**: more than one module or more than one project, not one product's habit.
3. **It was used first** as a type of someone's own, in real work.

Then, through an issue first (`CONTRIBUTING.md`), every part of it, in this order:

1. `schema.json`: the entry in `types` (prefix, folder, purpose, when to use, not to confuse with, keys,
   sections, status vocabulary, an example card), its name in `typeRoster`, its prefix in `prefixes`, its place
   in `why` (required, optional or none) with its question, and its relations.
2. `intent-format build-kit`: the blank, the sheet and the overview are made from the schema, never by hand.
3. `spec.md`: its name in the roster (S-TYPE-1) and a rule of its own saying what the keys and sections leave
   implicit.
4. The example project gets a card of it; a test covers what is new in how it behaves.
5. `FORMAT-CHANGELOG.md`.

**The check:** `node kit/cli/test/types.mjs` (part of `npm test`) names every part that is missing, and says
when the kit is out of date with the schema.

A small version of the format only adds. A type that is added is never required: a knowledge base that does
not use it stays valid.

## 5. Changing a type

- **A new optional key or section**: add it in `schema.json`, run `build-kit`. Nothing existing breaks.
- **A new name** for a type, a key or a heading: the old spelling stays readable (`schema.json`, `renames`),
  `intent-format migrate` rewrites it, and a test holds a project in the old shape.
- **Taking something away, or making something required**: only in a version with a new first number, with a
  migration, a backup, and a way back. Never in a small version.
