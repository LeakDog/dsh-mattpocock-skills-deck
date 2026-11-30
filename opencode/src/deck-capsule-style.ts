const deckIcon = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" fill="none" stroke="black" stroke-linecap="round" stroke-linejoin="round"><rect x="2.75" y="4.75" width="9.5" height="8.5" rx="1.5"/><path d="M5 2.75h6.75a2 2 0 0 1 2 2v5.5M5.25 9l1.5 1.5 2.75-3"/></svg>`
const capsuleText = '[data-log="status.capsule"] :is([data-fold-priority], .dsws-num, [data-log="status.capsule.chain"] > span:has(> [data-fold-priority="12"]))'

export const deckCapsuleStyle = `
[data-component="session-composer-lane"]:has(> [data-component="session-plugin-pills"] > [aria-label="MattSkillsDeck"]) {
  --deck-main-width: 112px;
  --deck-lane-padding: 10px;
  --deck-row-height: 32px;
  flex-wrap: wrap;
  justify-content: flex-start;
  gap: 12px;
  padding-block-end: var(--deck-lane-padding);

  @media (hover: none) { --deck-row-height: 44px; }

  /* Keep the center free even when activity and usage pills have different widths. */
  &::after { content: ''; order: -10; block-size: var(--deck-row-height); }
  > [data-component="session-activity-chips"] { order: -30; }
  > [data-component="session-todo-pill"] { order: -20; }
  > [data-component="session-activity-chips"], > [data-component="session-todo-pill"] {
    max-inline-size: max(0px, calc((100% - var(--deck-main-width)) / 2 - 12px));
  }
  &:has(> [data-component="session-activity-chips"] > *):has(> [data-component="session-todo-pill"] > *) {
    > [data-component="session-activity-chips"], > [data-component="session-todo-pill"] {
      max-inline-size: max(0px, calc((100% - var(--deck-main-width)) / 4 - 12px));
    }
  }
  > [data-component="session-plugin-pills"] {
    order: 0;
    max-inline-size: max(0px, calc((100% - var(--deck-main-width)) / 2 - 12px));
    margin-inline-start: auto;
  }

  &:has(> [data-deck-capsule-modules]:not([data-deck-capsule-auto-folded]) [data-log="status.capsule"]) {
    flex-wrap: nowrap;
    &::after { content: none; }
    > :is([data-component="session-activity-chips"], [data-component="session-todo-pill"], [data-component="session-plugin-pills"]) {
      flex-shrink: 0;
      max-inline-size: none;
    }
    > [data-component="session-plugin-pills"] > [aria-label="MattSkillsDeck"] { display: none; }
    > [data-component="session-plugin-pills"]:not(:has(> :not([aria-label="MattSkillsDeck"]))) { display: none; }
  }
}

[data-component="session-plugin-pills"] > [data-slot="session-plugin-pill"][data-composer-pill][aria-label="MattSkillsDeck"] {
  position: absolute;
  inset-inline-start: 50%;
  inset-block-end: var(--deck-lane-padding);
  translate: -50% 0;
  justify-content: center;
  gap: 4px;
  padding-inline: 7px;
  font-size: 12px;
  font-variant-numeric: tabular-nums;
  line-height: 1.25;
  cursor: pointer;

  > span[dir] { text-align: center; }

  > [data-composer-pill-icon] {
    background: currentColor;
    mask: url("data:image/svg+xml,${encodeURIComponent(deckIcon)}") center / contain no-repeat;

    > * { visibility: hidden; }
  }

  @media (hover: hover) {
    &:hover:not(:active, [aria-expanded="true"], [data-expanded]) {
      color: var(--v2-text-text-base);
      border-color: var(--v2-border-border-base);
    }
  }
}

[dir="rtl"] [data-slot="session-plugin-pill"][aria-label="MattSkillsDeck"] { translate: 50% 0; }

[data-deck-capsule-modules] {
  order: -10;
  flex: 1 1 0;
  box-sizing: border-box;
  min-inline-size: 0;
  pointer-events: auto;
  --dsh-composer-card-max-width: 100%;
}

[data-deck-capsule-modules][data-deck-capsule-auto-folded] {
  position: absolute;
  inset-inline: 0;
  visibility: hidden;
  pointer-events: none;
}

[data-deck-capsule-modules] .dsws-capsule[data-log="status.capsule"] {
  /* 底部胶囊与原生胶囊同排，上方仍可显示通知。 */
  order: 1;
  flex-wrap: nowrap;
  justify-content: center;
  gap: 8px;
  left: var(--deck-capsule-center-offset, 0px);
  padding: 0;
  border: none;
  border-radius: 0;
  background: transparent;
  box-shadow: none;
  pointer-events: none;
  cursor: default;

  /* Match the host's composer buttons and the typography used by opencode-dsh-usage. */
  > :is([data-log*="status.seg."], [data-log="status.refresh"], [data-log="status.capsule.fold"], .dsws-split, .dsws-capsule-chain-anchor, .dsws-capsule-chain-broken,
      :has(> [data-log*="status.seg."]), :has(> [data-log="float.skill.trigger"]), :has(> [data-log="status.logdot"])) {
    display: inline-flex;
    flex: none;
    box-sizing: border-box;
    inline-size: max-content;
    block-size: var(--deck-row-height);
    padding: 0 7px;
    border: .5px solid transparent;
    border-radius: 8px;
    background: var(--v2-background-bg-base);
    box-shadow: var(--v2-elevation-raised);
    color: var(--v2-text-text-base);
    font-size: 12px;
    font-weight: 440;
    font-variant-numeric: tabular-nums;
    letter-spacing: -.04px;
    line-height: 1.25;
    white-space: nowrap;
    align-items: center;
    justify-content: center;
    gap: 4px;
    cursor: pointer;
    pointer-events: auto;
    filter: none;
    transform: none;

    [data-color-scheme="dark"] & { background: var(--v2-background-bg-layer-01); }
    &:focus-visible, &:has(:focus-visible) { outline: 2px solid var(--v2-border-border-focus); outline-offset: 2px; }

    @media (hover: hover) {
      &:hover:not(:active) {
        background-image: linear-gradient(var(--v2-overlay-simple-overlay-hover), var(--v2-overlay-simple-overlay-hover));
        border-color: var(--v2-border-border-base);
      }
    }
    &:active { background-image: linear-gradient(var(--v2-overlay-simple-overlay-pressed), var(--v2-overlay-simple-overlay-pressed)); }
  }

  > :is(.dsws-split, :has(> [data-log*="status.seg."]), :has(> [data-log="float.skill.trigger"])) { padding-inline: 0; }
  > .dsws-split { gap: 0; }
  > :not(.dsws-split) > :is([data-log*="status.seg."], [data-log="float.skill.trigger"]), > .dsws-split > .dsws-split-part {
    align-self: stretch;
    padding-block: 0;
    border: none;
    background: transparent;
    box-shadow: none;
    filter: none;
    transform: none;
  }
  .dsws-split-part, > :not(.dsws-split) > [data-log*="status.seg."] { padding-inline: 7px; }
  > :not(.dsws-split) > [data-log="float.skill.trigger"] { padding-inline: 7px !important; }
  > [data-log="status.capsule.fold"] { padding: 0 7px !important; border-radius: 8px !important; }
  .dsws-num { min-inline-size: 0; }
}

[data-deck-capsule-modules][data-deck-capsule-short-text] ${capsuleText} {
  max-inline-size: var(--deck-capsule-text-width);
  min-inline-size: 0;
  overflow: hidden;
  text-overflow: ellipsis;
}

[data-deck-capsule-modules][data-deck-capsule-icons-only] ${capsuleText} {
  display: none !important;
}
`
