import { render, screen } from '@testing-library/react';
import { messages } from '@uplink/i18n/messages';
import { expect, it } from 'vitest';
import { TranslatorProvider } from '@/lib/translator-provider';
import { ProblemList } from './problem-list';

it('keeps its place in reach of screen readers while there is no problem', () => {
  render(
    <TranslatorProvider locale="en" words={messages.en}>
      <ProblemList problems={[]} roomName={(id) => id} onAddDoor={undefined} />
    </TranslatorProvider>,
  );
  // Out of sight, not out of the accessibility tree: the first problem is then read out.
  expect(screen.getByRole('status').className).toBe('sr-only');
});
