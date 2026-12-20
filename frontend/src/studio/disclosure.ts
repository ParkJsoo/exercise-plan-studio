// Keep the same inputs mounted when reading a summary or following a review link.
export function revealField(field:Element|null|undefined) {
  const section=field?.closest<HTMLDetailsElement>('details.member-check');
  if(section && (!section.open || field?.id==='intake-check')) prepareRecords(section);
  for(let group=field?.closest('details');group;group=group.parentElement?.closest('details')) {
    group.open=true;
  }
}

// Summarise existing answers only on explicit entry, never while typing a date or note.
export function prepareRecords(section:HTMLDetailsElement) {
  for(const panel of section.querySelectorAll<HTMLDetailsElement>('details.record-panel')) {
    panel.open=panel.dataset.complete!=='true' || !!panel.querySelector(':invalid');
  }
}

export function onRecordHeading(event:{currentTarget:HTMLElement}) {
  const section=event.currentTarget.closest('details');
  if(section && !section.open)prepareRecords(section);
}
