import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import Tip, { InfoTip } from '../Tip.jsx';

/**
 * Review item 11 — "Help texts in Receipts show in capitals".
 *
 * A help text's hidden copy (the one screen readers read) sits next to its ⓘ
 * button, inside the field label. Labels are ALL CAPS, so the help text
 * inherited it. Both copies of a help text now carry their own normal-case
 * style, wherever the tip is placed.
 */

const TEXT = 'Show only the receipts of one trade professional.';
const label = (
  <label className="text-xs font-semibold uppercase tracking-wide">Trade pro<InfoTip text={TEXT} /></label>
);

describe('Help text inside an ALL-CAPS label', () => {
  it('the copy read by screen readers has its own normal-case style', () => {
    render(label);
    const button = screen.getByRole('button', { name: 'More information' });
    const hidden = document.getElementById(button.getAttribute('aria-describedby'));

    expect(hidden).toHaveTextContent(TEXT);
    expect(hidden).toHaveClass('sr-only', 'normal-case', 'tracking-normal', 'font-normal');
    expect(hidden.closest('label')).toHaveClass('uppercase');   // it really sits inside the capitals
  });

  it('the bubble that is shown has it too, and is drawn outside the label', async () => {
    const user = userEvent.setup();
    render(label);
    await user.tab();   // focus the ⓘ → the bubble opens at once

    const bubble = await screen.findByRole('tooltip', { hidden: true });
    expect(bubble).toHaveTextContent(TEXT);
    expect(bubble).toHaveClass('normal-case', 'tracking-normal');
    expect(bubble.closest('label')).toBeNull();
  });

  it('a tip on a button is styled the same way', () => {
    render(<div className="uppercase"><Tip text="Removes every filter."><button>Clear</button></Tip></div>);
    const hidden = document.getElementById(screen.getByRole('button', { name: 'Clear' }).getAttribute('aria-describedby'));
    expect(hidden).toHaveClass('normal-case');
  });
});
