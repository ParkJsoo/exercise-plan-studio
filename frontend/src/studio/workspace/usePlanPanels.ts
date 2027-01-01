import { useRef, useState } from 'react';
import { revealField } from '../disclosure';
import { scrollMemberField } from '../WorkMember';
import type { Entry } from '../StudioFrame';

export function usePlanPanels(entry: Entry | undefined, revision: number) {
  const [setupPanel, setSetupPanel] = useState(entry==='import'?'prepare':'member');
  const [workPanel, setWorkPanel] = useState('plan');
  const memberOrigin = useRef<{panel:string; trigger:HTMLElement|null; revision:number} | null>(null);
  function returnFromMember() {
    const origin=memberOrigin.current;
    const next=origin?.panel ?? 'plan';
    setWorkPanel(next);
    requestAnimationFrame(()=>{
      const trigger=origin?.trigger;
      const target=trigger?.getClientRects().length && !trigger.matches(':disabled')
        ? trigger : document.getElementById('work-'+next);
      target?.focus({preventScroll:true});
      target?.scrollIntoView({block:target===trigger?'nearest':'start'});
    });
  }
  function movePanel(kind: 'setup' | 'work', next: string, target?: string, trigger=document.activeElement) {
    if (kind === 'setup') setSetupPanel(next);
    else {
      if(next==='member' && workPanel!=='member') {
        const fromReview=!!target || (workPanel==='review' && !trigger?.closest('#edit-member'));
        memberOrigin.current={panel:fromReview?'review':'plan',
          trigger:trigger instanceof HTMLElement && trigger.closest('#edit-member,#work-review') ? trigger : null,
          revision};
      }
      setWorkPanel(next);
    }
    requestAnimationFrame(() => {
      const panel = document.getElementById(`${kind}-${next}`);
      const element = target ? document.querySelector<HTMLElement>(target) : panel;
      // A user may have focused a sibling of the intended field before this frame.
      const active = document.activeElement;
      if (active !== trigger && active?.matches('input,textarea,select') && panel?.contains(active)) return;
      // A keyboard user may already be choosing a reason or a result by this frame.
      if ((target === '.alternative-panel' || target === '.alternative-results') &&
          active !== trigger && element?.contains(active)) return;
      revealField(element);
      if(kind==='work' && next==='member' && panel) {
        if(target && element) scrollMemberField(element,!element.matches('select,input,textarea'));
        else {
          panel.querySelector('.member-fields')?.scrollTo(0,0);
          if(window.matchMedia('(max-width:1100px)').matches)
            document.querySelector('.work-summary')?.scrollIntoView({block:'start'});
          else panel.scrollIntoView({block:'nearest'});
        }
      } else element?.scrollIntoView({ block: element?.matches('select,input,textarea') ? 'center':'start' });
      element?.focus({ preventScroll: true });
    });
  }

  return {
    setupPanel, setSetupPanel, workPanel, setWorkPanel, movePanel, returnFromMember,
    fromReview: memberOrigin.current?.panel === 'review',
    memberChanged: memberOrigin.current?.revision !== revision,
  };
}
